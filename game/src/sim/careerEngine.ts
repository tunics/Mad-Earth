import { titleKey, titleForm } from './titleForms';
import { canFitEngine, defaultModel, isModel, modelLabel, MODELS } from './carCatalog';
import type {
  CarModelId,
  CarArchetypeId,
  DriverProfile,
  PostRaceSummaryRow,
  RaceConfig,
  RacerCarOverride,
  RaceState,
  SkillKey,
  TrainableSkillKey,
} from './types';
import {
  assignDriverVoiceProfile,
  CAR_ARCHETYPES,
  clamp,
  EARNED_TITLES_CATALOG,
  FIRST_NAMES,
  formatDriverNames,
  LAST_NAMES,
  PERMANENT_TRAIT_LIST,
  TEAMS,
  TRAITS,
} from './data';
import { SeededRng } from './rng';
import { getTrackById, TRACK_CATALOG } from './tracks';
import { simulateRaceHeadless } from './raceEngine';
import type { SeasonAwards, SeasonDriverRecord, SeasonRaceRecord, SeasonTeamStanding, TitleCategory } from './seasonEngine';
import {
  BALANCE_CONFIG,
  type ConsumableSpec,
  type FacilityKey,
  type RationLevelId,
  type UpgradeKey,
} from './balanceConfig';
import {
  accumulateContractProgress,
  createEmptyContractProgress,
  drawSponsorClauses,
  evaluateSponsorClause,
  evaluateSponsorContractGoal,
  getSponsorBrandById,
  getSponsorClauseById,
  getUnlockedSponsors,
  pickBestAiSponsorBrand,
  pickBestAiSponsorClause,
  type AiSponsorDecisionContext,
} from './sponsors';
import { BACKUP_ALIENS, buildInitialAliensMap, ORIGINAL_ALIENS } from './aliensData';
import { getDoctrineFacilityWeight, getEffectiveTeamDoctrine } from './aiDoctrines';
import type {
  AuctionLot,
  CareerState,
  CareerTeamState,
  FinanceLedgerEntry,
  GameOverReason,
  GarageCar,
  HumanRole,
  MarketListing,
  PostRaceRivalTaunt,
  SeasonEndSummary,
  SeasonSummaryHighlight,
  WorldHumanRecord,
} from './careerTypes';

const TITLE_CATEGORY_LABELS: Record<TitleCategory, string> = {
  legend: 'Lenda Absoluta (10× Campeão)',
  champion: 'Glória / Campeão',
  survivor: 'Sobrevivente',
  killer: 'Carnificina',
  showman: 'Espetáculo / Mídia',
  chaos: 'Caos da Pista',
  mechanic: 'Mestre da Oficina',
};

function nextRng(career: CareerState): SeededRng {
  career.rngCounter += 1;
  return new SeededRng(career.seed + career.rngCounter * 7919);
}

function cloneCareer(c: CareerState): CareerState {
  return JSON.parse(JSON.stringify(c)) as CareerState;
}

function pushLeagueNews(career: CareerState, headline: string): void {
  if (!career.leagueNews) career.leagueNews = [];
  career.leagueNews.unshift(headline);
  if (career.leagueNews.length > 45) {
    career.leagueNews.length = 45;
  }
}

// ============================================================================
// HUMAN PP, PRICING, GENERATION & AGING
// ============================================================================

export function computeHumanPP(skills: Record<SkillKey, number>, mecanica: number): number {
  const weighted =
    skills.velocidade * 0.2 +
    skills.curvas * 0.18 +
    skills.precisao * 0.15 +
    skills.estamina * 0.11 +
    skills.ataque * 0.14 +
    skills.sobrevivencia * 0.14 +
    skills.carisma * 0.05 +
    mecanica * 0.03;
  return clamp(Math.round(weighted), 1, 99);
}

/**
 * Permanent Legend Fame Floor from Championships & Earned Unique Titles!
 * - 10x Champion / Legend -> locked at 100 forever!
 * - 3x..9x Champion -> floor 80
 * - 2x Champion -> floor 65
 * - 1x Champion -> floor 50
 * - Killer / Showman title -> floor 40
 * - Survivor title -> floor 35
 * - Chaos title -> floor 30
 * - Mechanic Master title -> floor 25
 */
export function getHumanFameFloor(human: WorldHumanRecord): number {
  const floors = BALANCE_CONFIG.economy.titles.fameFloorByCategory;
  const champs = human.championshipSeasons.length;
  const cat = human.earnedTitleCategory ?? null;
  if (champs >= BALANCE_CONFIG.economy.titles.legendChampionships || cat === 'legend') {
    return floors.legend;
  }
  if (champs >= 3) return floors.champion3Plus;
  if (champs === 2) return floors.champion2;
  if (champs === 1 || cat === 'champion') return floors.champion1;
  if (cat === 'killer') return floors.killer;
  if (cat === 'showman') return floors.showman;
  if (cat === 'survivor') return floors.survivor;
  if (cat === 'chaos') return floors.chaos;
  if (cat === 'mechanic') return floors.mechanic;
  return 0;
}

export function getTitleMechanicalSummary(human: WorldHumanRecord): string | null {
  const cat = human.earnedTitleCategory ?? null;
  const floor = getHumanFameFloor(human);
  if (!human.profile.earnedTitle && floor === 0) return null;
  if (cat === 'legend' || human.championshipSeasons.length >= BALANCE_CONFIG.economy.titles.legendChampionships) {
    return '🌟 Lenda Imortal: Fama travada em 100 • +25% Audiência • +₵3.500 no passe';
  }
  if (cat === 'champion' || human.championshipSeasons.length > 0) {
    return `🏆 Campeão: Piso de Fama ${floor} • +15% Audiência • +₵1.400 no passe`;
  }
  if (cat === 'killer') {
    return `☠️ Carnificina: Piso de Fama ${floor} • +4 Ataque em pista • +₵1.000 no passe`;
  }
  if (cat === 'survivor') {
    return `🛡️ Sobrevivente: Piso de Fama ${floor} • +4 Sobrevivência • reduz trauma (Medroso)`;
  }
  if (cat === 'showman') {
    return `📺 Espetáculo: Piso de Fama ${floor} • +20% Audiência • mais Sponsor Drops`;
  }
  if (cat === 'chaos') {
    return `🔥 Caos: Piso de Fama ${floor} • +10% Audiência • +2 Sorte em pista`;
  }
  if (cat === 'mechanic') {
    return `🔧 Mestre da Oficina: Piso de Fama ${floor} • -10% custo extra de reparo pra equipe`;
  }
  return floor > 0 ? `👑 Título Único: Piso de Fama ${floor}` : null;
}

function applyTransferFameOnBuy(career: CareerState, team: CareerTeamState, human: WorldHumanRecord): void {
  const fama = human.profile.skills.fama;
  if (fama < 10) return;
  if ((human.fameHypeSeason ?? 0) === career.seasonNumber) return; // Anti-exploit: max 1 signing hype per season!
  const gain = Math.round(fama * BALANCE_CONFIG.economy.fame.teamBuyPilotFameRatio);
  if (gain <= 0) return;
  team.fame = clamp(team.fame + gain, 0, 100);
  human.fameHypeSeason = career.seasonNumber;
  if (gain >= 4) {
    pushLeagueNews(
      career,
      `📣 T${career.seasonNumber}: Contratação de ${human.profile.name} (FAM ${fama}) deu +${gain} Fama pra ${team.code}!`
    );
  }
}

function applyTransferFameOnSell(career: CareerState, team: CareerTeamState, human: WorldHumanRecord): void {
  const fama = human.profile.skills.fama;
  if (fama < 8) return;
  const loss = Math.round(fama * BALANCE_CONFIG.economy.fame.teamSellPilotFameRatio);
  if (loss <= 0) return;
  team.fame = clamp(team.fame - loss, 0, 100);
  if (loss >= 5) {
    pushLeagueNews(
      career,
      `📉 T${career.seasonNumber}: Torcida reclamou da saída de ${human.profile.name} (FAM ${fama}) — ${team.code} perdeu -${loss} Fama!`
    );
  }
}

export function calculateHumanPrice(human: WorldHumanRecord): number {
  const m = BALANCE_CONFIG.market;
  const rarityMult = m.traitRarityMultipliers[human.profile.rarity] ?? 1.0;
  // Exponential PP curve so jumping from 20 PP -> 50+ PP costs serious cash!
  const ppExcess = Math.max(0, human.pp - 15);
  const ppValue = human.pp * m.ppPriceMultiplier + ppExcess * ppExcess * m.ppExponentialFactor;
  const cat = human.earnedTitleCategory ?? null;
  const titleBonus = human.profile.earnedTitle
    ? cat
      ? BALANCE_CONFIG.economy.titles.priceBonusByCategory[cat] ?? m.titlePriceBonus
      : m.titlePriceBonus
    : 0;
  const raw =
    (m.baseHumanPrice +
      ppValue +
      human.profile.skills.fama * m.famePriceMultiplier +
      titleBonus +
      human.profile.perks.length * m.perkPriceBonus) *
    rarityMult;
  return Math.max(m.minHumanPrice, Math.round(raw / 50) * 50);
}

export function calculateHumanSellPrice(human: WorldHumanRecord, housingLevel: number): number {
  const housing = BALANCE_CONFIG.housing.find((h) => h.level === housingLevel) ?? BALANCE_CONFIG.housing[0];
  const basePrice = calculateHumanPrice(human);
  return Math.max(150, Math.round((basePrice * BALANCE_CONFIG.market.sellMultiplier * (1 + housing.resaleBonus)) / 50) * 50);
}

export function getMechanicTier(mecanicaSkill: number): 1 | 2 | 3 {
  const [, t2, t3] = BALANCE_CONFIG.mechanics.tierThresholds;
  if (mecanicaSkill >= t3) return 3;
  if (mecanicaSkill >= t2) return 2;
  return 1;
}

export function computeMalnutritionStage(cheapRationRaces: number): 0 | 1 | 2 | 3 {
  const cfg = BALANCE_CONFIG.malnutrition;
  if (cheapRationRaces >= cfg.stage3Threshold) return 3;
  if (cheapRationRaces >= cfg.stage2Threshold) return 2;
  if (cheapRationRaces >= cfg.stage1Threshold) return 1;
  return 0;
}

export function getMalnutritionMeta(stage: 0 | 1 | 2 | 3): {
  label: string;
  shortBadge: string;
  colorClass: string;
  desc: string;
} | null {
  if (stage === 1) {
    return {
      label: 'Desnutrido (Ração Lixo)',
      shortBadge: '🥫 Desnutrido',
      colorClass: 'bg-amber-950/70 border-amber-500/60 text-amber-300',
      desc: '1ª Temporada em Ração Lixo: -4 skills físicos em pista, mais cansaço e risco de Medroso.',
    };
  }
  if (stage === 2) {
    return {
      label: 'Debilitado (Desnutrição Severa)',
      shortBadge: '💀 Debilitado',
      colorClass: 'bg-orange-950/80 border-orange-500/70 text-orange-300',
      desc: '2ª Temporada em Ração Lixo: -10 skills físicos, fadiga pesada e 15% de risco de morte na virada!',
    };
  }
  if (stage === 3) {
    return {
      label: 'Inanição Crítica (Risco de Óbito!)',
      shortBadge: '⚰️ Inanição Crítica',
      colorClass: 'bg-red-950/90 border-red-500 text-red-300 animate-pulse',
      desc: '3ª Temporada em Ração Lixo: -18 skills físicos e quase certo que vai pra horizontal (85% na virada / 35% por corrida)!',
    };
  }
  return null;
}

function createWorldHuman(
  career: CareerState,
  rng: SeededRng,
  opts?: {
    tierBias?: 'vagabond' | 'cheap' | 'mid' | 'star' | 'rare' | 'mechanic';
    forcedMechanicSkill?: number;
    teamId?: string | null;
    targetCenterPP?: number;
  }
): WorldHumanRecord {
  const existingNames = new Set(
    Object.values(career.worldHumans).map((h) => `${h.profile.firstName} ${h.profile.lastName}`)
  );

  let first = '';
  let last = '';
  let full = '';
  let guard = 0;
  do {
    first = rng.pick(FIRST_NAMES);
    last = rng.pick(LAST_NAMES);
    full = `${first} ${last}`;
    guard++;
  } while (existingNames.has(full) && guard < 250);

  const rareTraits = PERMANENT_TRAIT_LIST.filter(
    (id) => TRAITS[id].rarity === 'Incomum' || TRAITS[id].rarity === 'Raro' || TRAITS[id].rarity === 'Épico'
  );
  const commonTraits = PERMANENT_TRAIT_LIST.filter((id) => TRAITS[id].rarity === 'Comum');
  const weightedTraits = PERMANENT_TRAIT_LIST.map((id) => ({
    item: id,
    weight: TRAITS[id].weight ?? 10,
  }));
  const trait =
    opts?.tierBias === 'rare' && rareTraits.length > 0
      ? rng.next() < 0.2 && commonTraits.length > 0
        ? rng.pick(commonTraits)
        : rng.pick(rareTraits)
      : opts?.tierBias === 'vagabond' && commonTraits.length > 0
        ? rng.pick(commonTraits)
        : rng.weightedPick(weightedTraits);

  const age =
    opts?.tierBias === 'rare' || opts?.tierBias === 'star'
      ? rng.int(20, 42)
      : rng.int(BALANCE_CONFIG.aging.minSpawnAge, BALANCE_CONFIG.aging.maxSpawnAge);

  // Age subtly shapes base attributes: youth = more stamina, older = more precision & mechanic intuition
  const youthBonus = age <= 26 ? 7 : age >= 48 ? -6 : 0;
  const experienceBonus = age >= 42 ? 7 : age <= 23 ? -4 : 0;

  let minS = 14;
  let maxS = 44;
  let famaMin = 0;
  let famaMax = 12;
  if (opts?.tierBias === 'rare') {
    const center = clamp(Math.round(opts.targetCenterPP ?? 28), 22, 74);
    const desired = clamp(
      center + rng.int(BALANCE_CONFIG.market.rareOffsetMinPP, BALANCE_CONFIG.market.rareOffsetMaxPP),
      34,
      88
    );
    minS = clamp(desired - 5, 28, 82);
    maxS = clamp(desired + 6, 40, 92);
    famaMin = 8;
    famaMax = 28;
  } else if (opts?.tierBias === 'vagabond') {
    minS = BALANCE_CONFIG.market.vagabondMinPP;
    maxS = BALANCE_CONFIG.market.vagabondMaxPP;
    famaMin = 0;
    famaMax = 2;
  } else if (opts?.targetCenterPP !== undefined && opts.tierBias !== 'mechanic' && opts.tierBias !== 'cheap') {
    const center = clamp(Math.round(opts.targetCenterPP), 18, 78);
    if (opts.tierBias === 'star') {
      minS = clamp(center + 2, 24, 72);
      maxS = clamp(center + 12, 36, 84);
      famaMax = 24;
    } else {
      minS = clamp(center - 8, 12, 65);
      maxS = clamp(center + 5, 26, 76);
      famaMax = 12;
    }
  } else if (opts?.tierBias === 'cheap') {
    minS = 10;
    maxS = 22;
    famaMax = 3;
  } else if (opts?.tierBias === 'star') {
    minS = 32;
    maxS = 56;
    famaMax = 24;
  } else if (opts?.tierBias === 'mechanic') {
    minS = 10;
    maxS = 24;
    famaMax = 3;
  }

  const isVagabond = opts?.tierBias === 'vagabond';
  const roll = (lo = minS, hi = maxS, extra = 0) =>
    isVagabond ? clamp(rng.int(lo, hi), 8, 22) : clamp(rng.int(lo, hi) + extra, 5, 92);

  const skills: Record<SkillKey, number> = {
    velocidade: roll(minS, maxS),
    curvas: roll(minS, maxS),
    precisao: roll(minS, maxS, experienceBonus),
    estamina: roll(minS, maxS, youthBonus),
    ataque: roll(minS, maxS),
    sobrevivencia: roll(minS, maxS, Math.round(experienceBonus * 0.5)),
    carisma: isVagabond ? rng.int(5, 20) : clamp(rng.int(6, maxS + 10), 0, 86),
    sorte: rng.int(4, 55), // Fixed at birth ("a vida é modo hard")
    fama: rng.int(famaMin, famaMax),
  };

  const mecanica =
    opts?.forcedMechanicSkill !== undefined
      ? clamp(opts.forcedMechanicSkill, 5, 95)
      : isVagabond
        ? rng.int(8, 24)
        : clamp(rng.int(12, 52) + experienceBonus, 5, 85);

  const formatted = formatDriverNames(first, last, null);
  const id = `hum_${career.nextHumanCounter++}`;
  const pp = computeHumanPP(skills, mecanica);
  const voiceProfile = assignDriverVoiceProfile(first, trait, `${id}_${last}`);

  const profile: DriverProfile = {
    id,
    firstName: first,
    lastName: last,
    ...voiceProfile,
    name: formatted.name,
    shortName: formatted.shortName,
    earnedTitle: null,
    teamId: opts?.teamId ?? 'free',
    teamCode: 'LIV',
    teamName: 'Agente Livre',
    primaryColor: '#64748b',
    accentColor: '#cbd5e1',
    archetype: 'standard',
    trait,
    temporaryTrait: null,
    temporaryTraitRaces: 0,
    rarity: TRAITS[trait].rarity ?? 'Comum',
    skills,
    perks: [],
    seasonsSurvived: trait === 'Veterano' ? rng.int(1, 2) : 0,
    tempLuckBoost: 0,
  };

  const rec: WorldHumanRecord = {
    id,
    profile,
    mecanica,
    age,
    pp,
    portraitSeed: rng.int(1000, 9999999),
    scars: 0,
    status: opts?.teamId ? 'active' : 'free_agent',
    currentTeamId: opts?.teamId ?? null,
    role: null,
    assignedCarId: null,
    roleLockedUntilNextRace: false,
    alive: true,
    bornSeason: career.seasonNumber,
    deathSeason: null,
    deathRace: null,
    deathCause: null,
    pendingXp: 0,
    activeConsumables: [],
    cheapRationRaces: 0,
    malnutritionStage: 0,
    races: 0,
    wins: 0,
    podiums: 0,
    bestPosition: null,
    kills: 0,
    famousKills: 0,
    damageDealt: 0,
    luckySaves: 0,
    nearDeaths: 0,
    evadedHazards: 0,
    driftTime: 0,
    totalAudience: 0,
    championshipSeasons: [],
    earnedTitleCategory: null,
    earnedTitleHistory: [],
    seasonsWithoutWin: 0,
    everFinishedSeasonTop5: false,
    totalShowmanCount: 0,
    rebuildsCompleted: 0,
    fameHypeSeason: 0,
    teamsRacedFor: [],
    carsDriven: [],
    exPlayerDriver: false,
    killedPlayerDrivers: [],
    seasonPoints: 0,
    seasonRaces: 0,
    seasonWins: 0,
    seasonPodiums: 0,
    seasonKills: 0,
    seasonFamousKills: 0,
    seasonAudience: 0,
    seasonNearDeaths: 0,
    seasonLuckySaves: 0,
    seasonShowmanCount: 0,
    history: [
      `T${career.seasonNumber}: Entrou no universo do Death Prix aos ${age} anos (PP ${pp}, ${trait}).`,
    ],
  };

  career.worldHumans[id] = rec;
  return rec;
}

function bindHumanToTeam(human: WorldHumanRecord, team: CareerTeamState, role: HumanRole, carId: string | null) {
  human.currentTeamId = team.teamId;
  human.status = 'active';
  human.role = role;
  human.assignedCarId = carId;
  human.profile.teamId = team.teamId;
  human.profile.teamCode = team.code;
  human.profile.teamName = team.hudName;
  human.profile.primaryColor = team.primaryColor;
  human.profile.accentColor = team.accentColor;
  if (!human.teamsRacedFor.includes(team.code)) {
    human.teamsRacedFor.push(team.code);
  }
}

// ============================================================================
// CAR STATS, UPGRADES, REPAIRS & MECHANIC RESOLUTION
// ============================================================================

export function getTeamHumans(career: CareerState, teamId: string, onlyAlive = true): WorldHumanRecord[] {
  return Object.values(career.worldHumans).filter(
    (h) => h.currentTeamId === teamId && (!onlyAlive || h.alive)
  );
}

export function getTeamHumanSlotLimit(team: CareerTeamState): number {
  const h = BALANCE_CONFIG.housing.find((x) => x.level === team.housingLevel) ?? BALANCE_CONFIG.housing[0];
  return h.humanSlots;
}

export function getTeamChiefMechanic(
  career: CareerState,
  teamId: string
): {
  human: WorldHumanRecord | null;
  dedicatedMechanics: WorldHumanRecord[];
  skill: number;
  tier: 1 | 2 | 3;
  isDualRole: boolean;
  canInstallUpgrades: boolean;
  repairDiscount: number;
  extraTradeoffBonus: number;
} {
  const living = getTeamHumans(career, teamId, true);
  const pureMechs = living.filter((h) => h.role === 'mechanic').sort((a, b) => b.mecanica - a.mecanica);
  if (pureMechs.length > 0) {
    const best = pureMechs[0];
    const extraCount = Math.max(0, pureMechs.length - 1);
    const hasMasterTitle = pureMechs.some((m) => m.earnedTitleCategory === 'mechanic');
    const repairDiscount = Math.min(
      BALANCE_CONFIG.mechanics.maxRepairDiscount + (hasMasterTitle ? 0.1 : 0),
      extraCount * BALANCE_CONFIG.mechanics.extraMechanicRepairDiscount + (hasMasterTitle ? 0.1 : 0)
    );
    const extraTradeoffBonus = extraCount * BALANCE_CONFIG.mechanics.extraMechanicTradeoffBonus;
    return {
      human: best,
      dedicatedMechanics: pureMechs,
      skill: best.mecanica,
      tier: getMechanicTier(best.mecanica),
      isDualRole: false,
      canInstallUpgrades: true,
      repairDiscount,
      extraTradeoffBonus,
    };
  }
  const dualMechs = living.filter((h) => h.role === 'driver_mechanic').sort((a, b) => b.mecanica - a.mecanica);
  if (dualMechs.length > 0) {
    const best = dualMechs[0];
    return {
      human: best,
      dedicatedMechanics: [],
      skill: best.mecanica,
      tier: 1,
      isDualRole: true,
      canInstallUpgrades: false, // Emergency dual-role can repair, NOT install upgrades!
      repairDiscount: 0,
      extraTradeoffBonus: 0,
    };
  }
  return {
    human: null,
    dedicatedMechanics: [],
    skill: 0,
    tier: 1,
    isDualRole: false,
    canInstallUpgrades: false,
    repairDiscount: 0,
    extraTradeoffBonus: 0,
  };
}

export function computeCarOverride(
  car: GarageCar,
  mechanicSkill: number,
  team: CareerTeamState,
  human: WorldHumanRecord,
  extraTradeoffBonus = 0
): { override: RacerCarOverride; effectiveMaxHp: number; ammoRestockCost: number } {
  const base = CAR_ARCHETYPES[car.archetype];
  const reduction = Math.min(
    0.75,
    (clamp(mechanicSkill, 0, 100) / 100) * BALANCE_CONFIG.mechanics.maxTradeoffReduction + extraTradeoffBonus
  );
  const penaltyFactor = 1 - reduction;

  let maxHpBonus = 0;
  let defenseBonus = 0;
  let bulletsBonus = 0;
  let minesBonus = 0;
  let missilesBonus = 0;
  let topSpeedKmhDelta = 0;
  let accelDelta = 0;
  let gripDelta = 0;
  let styleBonus =
    BALANCE_CONFIG.facilities.aesthetics.carStyleBonus[team.facilities?.aesthetics ?? 0] +
    (team.facilities?.marketing ?? 0) * 0.04;
  let staminaDrainMultiplier = BALANCE_CONFIG.rations[team.rationLevel].staminaDrainMultiplier;
  if (human.malnutritionStage === 1) {
    staminaDrainMultiplier *= BALANCE_CONFIG.malnutrition.stage1StaminaMult;
  } else if (human.malnutritionStage === 2) {
    staminaDrainMultiplier *= BALANCE_CONFIG.malnutrition.stage2StaminaMult;
  } else if (human.malnutritionStage >= 3) {
    staminaDrainMultiplier *= BALANCE_CONFIG.malnutrition.stage3StaminaMult;
  }
  let ammoRestockExtra = 0;

  for (const key of Object.keys(car.upgrades) as UpgradeKey[]) {
    const lvl = car.upgrades[key] ?? 0;
    if (lvl <= 0) continue;
    const spec = BALANCE_CONFIG.upgrades[key];
    if (spec.bulletsPerLevel) bulletsBonus += spec.bulletsPerLevel * lvl;
    if (spec.maxHpPerLevel) maxHpBonus += spec.maxHpPerLevel * lvl;
    if (spec.defensePerLevel) defenseBonus += spec.defensePerLevel * lvl;
    if (spec.stylePerLevel) styleBonus += spec.stylePerLevel * lvl;
    if (spec.topSpeedKmhPerLevel) topSpeedKmhDelta += spec.topSpeedKmhPerLevel * lvl;
    if (spec.accelPerLevel) accelDelta += spec.accelPerLevel * lvl;
    if (spec.gripPerLevel) gripDelta += spec.gripPerLevel * lvl;
    if (spec.minesPerLevel) minesBonus += spec.minesPerLevel * lvl;
    if (spec.missilesAtMax && lvl >= spec.maxLevel) missilesBonus += spec.missilesAtMax;
    if (spec.staminaDrainFactorPerLevel) staminaDrainMultiplier *= Math.max(0.55, 1 - spec.staminaDrainFactorPerLevel * lvl);

    // Trade-offs reduced by chief mechanic skill!
    if (spec.speedPenaltyPerLevel) topSpeedKmhDelta -= spec.speedPenaltyPerLevel * lvl * penaltyFactor;
    if (spec.accelPenaltyPerLevel) accelDelta -= spec.accelPenaltyPerLevel * lvl * penaltyFactor;
    if (spec.gripPenaltyPerLevel) gripDelta -= spec.gripPenaltyPerLevel * lvl * penaltyFactor;
    if (spec.defensePenaltyPerLevel) defenseBonus -= spec.defensePenaltyPerLevel * lvl * penaltyFactor;
    if (spec.ammoRestockExtraPerLevel) ammoRestockExtra += spec.ammoRestockExtraPerLevel * lvl;
  }

  // Apply single-use pre-race consumables & Title 2.0 audience bonuses on this human!
  let audienceMultiplier = 1;
  const tCat = human.earnedTitleCategory ?? null;
  if (tCat === 'legend' || human.championshipSeasons.length >= BALANCE_CONFIG.economy.titles.legendChampionships) {
    audienceMultiplier *= 1.25;
  } else if (tCat === 'showman') {
    audienceMultiplier *= 1.2;
    styleBonus += 0.1;
  } else if (tCat === 'champion' || human.championshipSeasons.length > 0) {
    audienceMultiplier *= 1.15;
  } else if (tCat === 'chaos') {
    audienceMultiplier *= 1.1;
  }
  for (const cid of human.activeConsumables) {
    const cSpec = BALANCE_CONFIG.consumables.find((c) => c.id === cid);
    if (!cSpec) continue;
    if (cSpec.audienceMultiplier) audienceMultiplier *= cSpec.audienceMultiplier;
    if (cSpec.staminaBoost) staminaDrainMultiplier *= 0.88;
  }

  const effectiveMaxHp = Math.max(40, Math.round(base.maxHp + maxHpBonus));
  const clampedStartHp = clamp(Math.round(car.currentHp), 1, effectiveMaxHp);

  return {
    effectiveMaxHp,
    ammoRestockCost: BALANCE_CONFIG.economy.ammoRestockBasePerCar + ammoRestockExtra,
    override: {
      startingHp: clampedStartHp,
      maxHpBonus,
      defenseBonus,
      bulletsBonus,
      minesBonus,
      missilesBonus,
      topSpeedKmhDelta,
      accelDelta,
      gripDelta,
      styleBonus,
      staminaDrainMultiplier,
      audienceMultiplier,
    },
  };
}

export function getCarMaxRepairableHp(car: GarageCar, isDualRoleMechanic: boolean): number {
  const structuralCap = Math.max(10, Math.round(car.maxHp * car.hpCapRatio));
  if (!isDualRoleMechanic) return structuralCap;
  return Math.max(10, Math.round(structuralCap * BALANCE_CONFIG.cars.dualRoleRepairEfficiency));
}

export function getCarRepairCost(
  car: GarageCar,
  isDualRoleMechanic: boolean,
  repairDiscount = 0,
  desiredTargetHp?: number
): { targetHp: number; maxTargetHp: number; cost: number } {
  const maxTargetHp = getCarMaxRepairableHp(car, isDualRoleMechanic);
  const discountMult = Math.max(0.4, 1 - repairDiscount);
  if (car.needsRebuild) {
    const basePrice = BALANCE_CONFIG.cars.basePrices[car.archetype];
    const cost = Math.round(basePrice * BALANCE_CONFIG.cars.rebuildCostRatio * discountMult);
    return { targetHp: maxTargetHp, maxTargetHp, cost };
  }
  const targetHp =
    desiredTargetHp !== undefined
      ? clamp(Math.round(desiredTargetHp), car.currentHp, maxTargetHp)
      : maxTargetHp;
  const missing = Math.max(0, targetHp - car.currentHp);
  return {
    targetHp,
    maxTargetHp,
    cost: Math.round(missing * BALANCE_CONFIG.cars.repairCostPerHp * discountMult),
  };
}

function createGarageCar(career: CareerState, teamId: string, archetype: CarArchetypeId, selected?: CarModelId): GarageCar {
  const spec = CAR_ARCHETYPES[archetype];
  const id = `car_${career.nextCarCounter++}`;
  const modelId = selected ?? defaultModel(archetype, teamId, id);
  return {
    id,
    teamId,
    archetype,
    modelId,
    label: modelLabel(modelId, id),
    currentHp: spec.maxHp,
    maxHp: spec.maxHp,
    explosionsThisSeason: 0,
    hpCapRatio: 1.0,
    needsRebuild: false,
    upgrades: {
      bullets: 0,
      armor: 0,
      style: 0,
      engine: 0,
      chassis: 0,
      ordnance: 0,
      ergonomics: 0,
    },
  };
}

// ============================================================================
// SCHEDULE, MARKET POOL & TURN-BASED TOP-3 AUCTION
// ============================================================================

function buildSeasonSchedule(career: CareerState): SeasonRaceRecord[] {
  const races: SeasonRaceRecord[] = [];
  for (let i = 0; i < career.totalRacesPerSeason; i++) {
    const trackMeta = TRACK_CATALOG[i % TRACK_CATALOG.length];
    const trackDef = getTrackById(trackMeta.id);
    races.push({
      raceNumber: i + 1,
      trackId: trackDef.id,
      trackName: trackDef.name,
      profileTag: trackDef.profileTag,
      laps: career.lapsPerRace,
      raceSeed: career.seed + career.seasonNumber * 100000 + (i + 1) * 7919,
      status: 'pending',
    });
  }
  return races;
}

function openMarketAndAuction(
  career: CareerState,
  deathsOrOpeningCount: number
): { totalSpawned: number; avgActiveGridPP: number; rareHuman: WorldHumanRecord | null } {
  const rng = nextRng(career);
  const isOpening = career.phase === 'opening_setup';

  // Include existing living free agents (including ex-drivers sold or released!)
  const existingFree = Object.values(career.worldHumans).filter(
    (h) => h.alive && h.status === 'free_agent' && h.currentTeamId === null
  );

  // Compute average PP of ALL active team drivers across the league
  const activeDrivers = Object.values(career.worldHumans).filter(
    (h) => h.alive && h.currentTeamId !== null && (h.role === 'driver' || h.role === 'driver_mechanic')
  );
  const avgActiveGridPP =
    activeDrivers.length > 0
      ? Math.round(activeDrivers.reduce((acc, h) => acc + h.pp, 0) / activeDrivers.length)
      : 26;

  // Exact death replacement in Offseason (min 4 so market always has Rare + Mid + Vagabonds)
  const totalToSpawn = isOpening
    ? Math.max(BALANCE_CONFIG.market.openingPoolMin, deathsOrOpeningCount)
    : Math.max(BALANCE_CONFIG.market.minOffseasonNewHumans, deathsOrOpeningCount);

  const generated: WorldHumanRecord[] = [];

  // 1. ALWAYS spawn 1 Rare Phenomenon calibrated above active grid average PP!
  const rareHuman = createWorldHuman(career, rng, {
    tierBias: 'rare',
    targetCenterPP: avgActiveGridPP,
  });
  rareHuman.history.push(
    `✨ T${career.seasonNumber}: Destaque Raro da safra (PP ${rareHuman.pp}, média do grid: ${avgActiveGridPP})!`
  );
  generated.push(rareHuman);

  // 2. Guaranteed Cheap Vagabonds (~40%, min 2 in Offseason, 5 in Opening) as a crisis survival lifeline!
  const remaining = Math.max(0, totalToSpawn - 1);
  const vagabondCount = isOpening
    ? Math.min(remaining, 5)
    : Math.min(remaining, Math.max(2, Math.round(remaining * 0.42)));
  const midCount = Math.max(0, remaining - vagabondCount);

  for (let i = 0; i < midCount; i++) {
    generated.push(
      createWorldHuman(career, rng, {
        tierBias: 'mid',
        targetCenterPP: isOpening ? 27 : avgActiveGridPP,
      })
    );
  }
  for (let i = 0; i < vagabondCount; i++) {
    generated.push(createWorldHuman(career, rng, { tierBias: 'vagabond' }));
  }

  const pool = [...existingFree, ...generated];
  pool.sort((a, b) => calculateHumanPrice(b) - calculateHumanPrice(a));

  const listings: MarketListing[] = pool.map((h) => ({
    humanId: h.id,
    basePrice: calculateHumanPrice(h),
    isAuction: h.id === rareHuman.id,
    sold: false,
    boughtByTeamId: null,
  }));

  career.marketListings = listings;

  const rarePrice = calculateHumanPrice(rareHuman);
  const startBid = Math.max(400, Math.round((rarePrice * 0.75) / 50) * 50);
  const firstLot: AuctionLot = {
    humanId: rareHuman.id,
    sellerTeamId: null,
    sellerLabel: 'Safra Galáctica (Fenômeno Raro)',
    isRareFenomeno: true,
    startingBid: startBid,
  };

  career.auction = {
    stage: 'rare_rookie',
    activeLot: firstLot,
    aiOfferQueue: [],
    playerAuctionedHumanIds: [],
    currentBid: startBid,
    highestBidderTeamId: null,
    passedTeamIds: [],
    playerPassed: false,
    lotFinished: false,
    lotResult: 'pending',
    lastWinnerName: null,
    round: 1,
    log: [
      `✨ FASE 1 — FENÔMENO RARO DA SAFRA: ${rareHuman.profile.name} (PP ${rareHuman.pp} • ${rareHuman.profile.trait} [${rareHuman.profile.rarity}] • média do grid ${avgActiveGridPP}) — lance inicial ₵${startBid}!`,
    ],
    finished: false,
  };

  return { totalSpawned: generated.length, avgActiveGridPP, rareHuman };
}

function releaseAiHumanToMarket(career: CareerState, team: CareerTeamState, human: WorldHumanRecord): void {
  const payout = calculateHumanSellPrice(human, team.housingLevel);
  team.cash += payout;
  applyTransferFameOnSell(career, team, human);
  human.currentTeamId = null;
  human.status = 'free_agent';
  human.role = null;
  human.assignedCarId = null;
  human.profile.teamId = 'free';
  human.profile.teamCode = 'LIV';
  human.profile.teamName = 'Agente Livre';
  human.history.push(`T${career.seasonNumber}: Dispensado/vendido pela ${team.code} por ₵${payout}.`);

  const existing = career.marketListings.find((l) => l.humanId === human.id);
  if (!existing) {
    career.marketListings.push({
      humanId: human.id,
      basePrice: calculateHumanPrice(human),
      isAuction: false,
      sold: false,
      boughtByTeamId: null,
    });
  } else {
    existing.sold = false;
    existing.isAuction = false;
    existing.boughtByTeamId = null;
    existing.basePrice = calculateHumanPrice(human);
  }
}

/**
 * Smart AI Roster Optimizer:
 * - Always keeps the best specialist Mechanic on the bench (`role = 'mechanic'`) so Tier 2/3 upgrades stay unlocked!
 * - Always puts the highest-PP living humans into ready cars as pure `'driver'`.
 * - Uses surplus roster slots as a 2nd Mechanic (if high mecanica) or trained Reserve.
 * - Falls back to emergency `'driver_mechanic'` ONLY if a ready car still has no pure driver!
 */
function optimizeAiRoster(career: CareerState, team: CareerTeamState, allowEmergencyDualRole = true): void {
  const living = getTeamHumans(career, team.teamId, true);
  if (living.length === 0) return;

  const readyCars = team.cars.filter((c) => !c.needsRebuild);
  // Reset temporary assignments cleanly
  for (const h of living) {
    h.assignedCarId = null;
    h.role = 'reserve';
  }

  // 1. Reserve 1 dedicated Chief Mechanic on the bench whenever we have more humans than ready cars!
  let chiefMech: WorldHumanRecord | null = null;
  if (living.length > readyCars.length) {
    // Prefer a true specialist (high mecanica relative to driving PP, e.g. Maria Mendes PP 18 / MEC 62!)
    const sortedForMech = [...living].sort(
      (a, b) => b.mecanica - b.pp * 0.45 - (a.mecanica - a.pp * 0.45) || b.mecanica - a.mecanica
    );
    chiefMech = sortedForMech[0];
    chiefMech.role = 'mechanic';
    chiefMech.assignedCarId = null;
  }

  // 2. Assign highest-PP remaining humans into ready cars as pure drivers!
  const driverCandidates = living
    .filter((h) => h.id !== chiefMech?.id)
    .sort((a, b) => b.pp - a.pp || b.profile.skills.fama - a.profile.skills.fama);

  for (let i = 0; i < readyCars.length; i++) {
    const car = readyCars[i];
    const driver = driverCandidates[i];
    if (driver) {
      driver.role = 'driver';
      driver.assignedCarId = car.id;
      driver.profile.archetype = car.archetype;
    } else if (allowEmergencyDualRole && chiefMech && !chiefMech.assignedCarId) {
      chiefMech.role = 'driver_mechanic';
      chiefMech.assignedCarId = car.id;
      chiefMech.profile.archetype = car.archetype;
    }
  }

  // 3. Extra unassigned humans: 2nd dedicated mechanic if high mecanica & rich, else Reserve (trained by Training HQ!)
  const spares = living.filter((h) => h.id !== chiefMech?.id && !h.assignedCarId);
  for (const sp of spares) {
    if (team.cash >= 5000 && sp.mecanica >= 34 && sp.mecanica >= sp.pp) {
      sp.role = 'mechanic';
    } else {
      sp.role = 'reserve';
    }
  }
}

function deterministicInterestRoll(seed: number, season: number, teamId: string, humanId: string): number {
  let h = (seed ^ (season * 2654435761)) >>> 0;
  for (let i = 0; i < teamId.length; i++) h = Math.imul(h ^ teamId.charCodeAt(i), 16777619) >>> 0;
  for (let i = 0; i < humanId.length; i++) h = Math.imul(h ^ humanId.charCodeAt(i), 16777619) >>> 0;
  return ((h >>> 0) % 1000) / 1000;
}

/**
 * STRICT REAL AI INTEREST FILTER:
 * - Never bids on own human.
 * - Never bids blindly just to outbid the player!
 * - Only interested if:
 *   (a) team needs an empty seat / has emergency driver_mechanic AND exposed human beats its best free reserve by +4 PP (or has no reserve), OR
 *   (b) exposed human is strictly better than BOTH weakest starter (+6 PP) AND best reserve (+4 PP)!
 * - Respects housing cap & cash safety reserve!
 */
export function getAiMaxBidForHuman(
  career: CareerState,
  team: CareerTeamState,
  human: WorldHumanRecord,
  sellerTeamId: string | null = null
): number {
  if (team.teamId === sellerTeamId) return 0;
  if (!human.alive) return 0;

  const doctrine = getEffectiveTeamDoctrine(career, team);
  const living = getTeamHumans(career, team.teamId, true);
  const pureDrivers = living.filter((h) => h.role === 'driver');
  const reserves = living.filter((h) => h.role === 'reserve');
  const hasEmergencyDual = living.some((h) => h.role === 'driver_mechanic');

  const needsEmptySeat = pureDrivers.length < team.carSlots || hasEmergencyDual;
  const weakestStarterPP = pureDrivers.length > 0 ? Math.min(...pureDrivers.map((d) => d.pp)) : 0;
  const bestReservePP = reserves.length > 0 ? Math.max(...reserves.map((r) => r.pp)) : 0;

  if (human.malnutritionStage >= 2 && !(needsEmptySeat && team.cash < 1800)) return 0;

  // STRICT INTEREST CHECK (modulated by each team's pilotChurnMinDeltaPP doctrine!)
  const minUpgradeDelta = doctrine.pilotChurnMinDeltaPP;
  if (!needsEmptySeat) {
    if (human.pp < weakestStarterPP + minUpgradeDelta) return 0;
    if (bestReservePP > 0 && human.pp < bestReservePP + 4) return 0;
  } else if (bestReservePP > 0 && human.pp < bestReservePP + 4) {
    // Already has an equal/better Reserve on the bench who can step into the car for FREE!
    return 0;
  }

  // Housing slot check: if full, only bid if we have a weaker reserve we can replace OR can afford housing upgrade
  const slotCap = getTeamHumanSlotLimit(team);
  if (living.length >= slotCap) {
    const hasWeakerReserve = reserves.some((r) => r.pp + 4 <= human.pp);
    const nextH = BALANCE_CONFIG.housing.find((h) => h.level === team.housingLevel + 1);
    const canUpgradeHousing = Boolean(
      nextH && team.housingLevel < doctrine.maxHousingTarget && team.cash >= nextH.upgradeCost + doctrine.cashFloor
    );
    if (!hasWeakerReserve && !canUpgradeHousing) return 0;
  }

  // Respect this team's doctrinal cash floor + cars needed!
  const carsNeeded = Math.max(0, team.carSlots - team.cars.length);
  const carReserve = carsNeeded * BALANCE_CONFIG.cars.basePrices.standard;
  const effectiveFloor = needsEmptySeat ? Math.min(doctrine.cashFloor, 1200) : doctrine.cashFloor;
  const spendable = Math.max(0, team.cash - carReserve - effectiveFloor);
  if (spendable < BALANCE_CONFIG.market.minHumanPrice) return 0;

  // Organic deterministic personality variance so not every rival wants every driver!
  const roll = deterministicInterestRoll(career.seed, career.seasonNumber, team.teamId, human.id);
  if (!needsEmptySeat && roll < (doctrine.auctionAggression < 0.95 ? 0.35 : 0.18)) {
    return 0;
  }

  const maxByCash = Math.floor(spendable * BALANCE_CONFIG.ai.bidMaxCashFraction);
  const marketVal = calculateHumanPrice(human);
  const alien = career.aliens[team.ownerAlienId];
  let affinity = doctrine.auctionAggression * (needsEmptySeat ? 1.05 : 0.96) + (roll - 0.5) * 0.2;
  if (alien?.personality === 'media' && (human.profile.skills.carisma >= 50 || human.profile.skills.fama >= 25)) {
    affinity += 0.16;
  } else if (alien?.personality === 'warlord' && (human.profile.trait === 'Psicopata' || human.profile.skills.ataque >= 50)) {
    affinity += 0.15;
  } else if (alien?.personality === 'gambler' && (human.profile.trait === 'Sortudo' || human.profile.trait === 'Oportunista')) {
    affinity += 0.18;
  }
  if (human.pp >= Math.max(weakestStarterPP, bestReservePP) + 14) {
    affinity += 0.14;
  }
  if (human.malnutritionStage === 1) {
    affinity *= 0.85;
  }

  const ceiling = Math.min(maxByCash, Math.round((marketVal * affinity) / 50) * 50);
  return ceiling >= BALANCE_CONFIG.market.minHumanPrice ? ceiling : 0;
}

function buildAiSellerQueue(career: CareerState): AuctionLot[] {
  const rng = nextRng(career);
  const lots: AuctionLot[] = [];
  const rivals = rng.shuffle(career.teams.filter((t) => !t.isPlayer));

  for (const team of rivals) {
    if (lots.length >= 2) break;
    const doctrine = getEffectiveTeamDoctrine(career, team);
    const living = getTeamHumans(career, team.teamId, true);
    if (living.length < 2) continue;

    const reserves = living.filter((h) => h.role === 'reserve').sort((a, b) => b.pp - a.pp);
    const drivers = living.filter((h) => h.role === 'driver').sort((a, b) => a.pp - b.pp);
    const slotCap = getTeamHumanSlotLimit(team);

    let candidate: WorldHumanRecord | null = null;
    let reason = '';

    // Loyal teams (e.g., 7TH, KFK) ONLY sell in severe cash crisis; high-churn teams (ORN/NKD) actively trade!
    if (team.cash < Math.max(2000, doctrine.crisisFloor * 1.6)) {
      candidate = reserves[0] ?? (drivers.length >= 2 ? drivers[0] : null);
      reason = 'precisando de caixa';
    } else if (doctrine.sellsSurplusDrivers && reserves.length > 0 && (living.length >= slotCap || reserves[0].pp >= 22)) {
      candidate = reserves[0];
      reason = 'desovando reserva';
    } else if (doctrine.pilotChurnMinDeltaPP <= 5 && drivers.length >= 2 && team.cash >= doctrine.cashFloor) {
      candidate = drivers[0]; // High-churn magnates like ORN/NKD put their weaker starter on the block!
      reason = 'renovando elenco';
    }

    if (candidate) {
      const mPrice = calculateHumanPrice(candidate);
      const startBid = Math.max(350, Math.round((mPrice * 0.8) / 50) * 50);
      lots.push({
        humanId: candidate.id,
        sellerTeamId: team.teamId,
        sellerLabel: `${team.hudName} (${team.code}) — ${reason}`,
        isRareFenomeno: false,
        startingBid: startBid,
      });
    }
  }
  return lots;
}

function settleActiveLotInternal(career: CareerState): void {
  const auc = career.auction;
  if (!auc || !auc.activeLot || auc.lotFinished) return;

  const lot = auc.activeLot;
  const human = career.worldHumans[lot.humanId];
  const listing = career.marketListings.find((l) => l.humanId === lot.humanId);
  const seller = lot.sellerTeamId ? career.teams.find((t) => t.teamId === lot.sellerTeamId) ?? null : null;

  if (auc.highestBidderTeamId && human) {
    const winner = career.teams.find((t) => t.teamId === auc.highestBidderTeamId);
    if (winner) {
      winner.cash -= auc.currentBid;
      if (seller) {
        // Seller gets 100% of winning auction bid (NO -30% direct sale penalty!) + Fame impact!
        seller.cash += auc.currentBid;
        applyTransferFameOnSell(career, seller, human);
        human.assignedCarId = null;
        human.role = null;
      }

      const openCar = winner.cars.find(
        (c) => !c.needsRebuild && !getTeamHumans(career, winner.teamId, true).some((h) => h.assignedCarId === c.id)
      );
      bindHumanToTeam(human, winner, openCar ? 'driver' : 'reserve', openCar?.id ?? null);
      if (openCar) human.profile.archetype = openCar.archetype;
      applyTransferFameOnBuy(career, winner, human);

      human.history.push(
        seller
          ? `T${career.seasonNumber}: Comprado no Leilão pela ${winner.code} (ex-${seller.code}) por ₵${auc.currentBid}.`
          : `T${career.seasonNumber}: Arrematado no Leilão pela ${winner.code} por ₵${auc.currentBid}.`
      );

      if (winner.isPlayer) {
        human.exPlayerDriver = true;
      } else if (winner.cars.length > 0) {
        optimizeAiRoster(career, winner, true);
        const cap = getTeamHumanSlotLimit(winner);
        const livingAfter = getTeamHumans(career, winner.teamId, true);
        if (livingAfter.length > cap) {
          const nextH = BALANCE_CONFIG.housing.find((h) => h.level === winner.housingLevel + 1);
          if (nextH && winner.cash >= nextH.upgradeCost + 4500) {
            winner.cash -= nextH.upgradeCost;
            winner.housingLevel = nextH.level;
          } else {
            const expendable = livingAfter
              .filter((h) => h.id !== human.id && h.role === 'reserve')
              .sort((a, b) => a.pp - b.pp)[0];
            if (expendable) releaseAiHumanToMarket(career, winner, expendable);
          }
        }
      }

      if (listing) {
        listing.sold = true;
        listing.isAuction = false;
        listing.boughtByTeamId = winner.teamId;
      }

      auc.lotFinished = true;
      auc.lotResult = 'sold';
      auc.lastWinnerName = `${winner.hudName} (${winner.code})`;
      auc.log.push(
        seller
          ? `✅ VENDIDO! ${winner.code} arrematou ${human.profile.name} da ${seller.code} por ₵${auc.currentBid} (100% líquido)!`
          : `✅ MARTELO BATIDO! ${winner.hudName} (${winner.code}) levou ${human.profile.name} por ₵${auc.currentBid}!`
      );
      pushLeagueNews(
        career,
        `🔨 T${career.seasonNumber}: ${winner.code} arrematou ${human.profile.name} (PP ${human.pp}) no Leilão por ₵${auc.currentBid}!`
      );
      return;
    }
  }

  // FAILED AUCTION (Nobody bid before hammer!)
  auc.lotFinished = true;
  auc.lotResult = 'failed';
  auc.lastWinnerName = null;
  if (human) {
    if (seller) {
      auc.log.push(
        seller.isPlayer
          ? `📉 LEILÃO FRACASSADO! Nenhuma equipe quis pagar ₵${lot.startingBid} por ${human.profile.name} — ele voltou pro seu elenco (ainda pode vender no Mercado Direto com -30%).`
          : `📉 LEILÃO FRACASSADO! Ninguém deu lance por ${human.profile.name} — permaneceu na ${seller.code}.`
      );
    } else {
      if (listing) listing.isAuction = false;
      auc.log.push(
        `📉 LEILÃO FRACASSADO! Nenhuma equipe teve interesse em ${human.profile.name} por ₵${lot.startingBid} — ele foi disponibilizado no Mercado Direto!`
      );
    }
  }
}

/**
 * Single organic AI bidding tick (called by live 25s auction timer every ~1.35s).
 * Returns whether an AI placed a bid and whether all rivals have now passed!
 */
export function tickAiAuctionBid(
  career: CareerState
): { career: CareerState; didBid: boolean; allAiPassed: boolean } {
  const next = cloneCareer(career);
  const auc = next.auction;
  if (!auc || auc.finished || !auc.activeLot || auc.lotFinished) {
    return { career: next, didBid: false, allAiPassed: true };
  }

  const rng = nextRng(next);
  const lot = auc.activeLot;
  const human = next.worldHumans[lot.humanId];
  if (!human) return { career: next, didBid: false, allAiPassed: true };

  const rivals = next.teams.filter(
    (t) =>
      !t.isPlayer &&
      t.teamId !== lot.sellerTeamId &&
      !auc.passedTeamIds.includes(t.teamId) &&
      t.teamId !== auc.highestBidderTeamId
  );

  const nextMin = auc.highestBidderTeamId
    ? auc.currentBid + BALANCE_CONFIG.market.auctionMinIncrement
    : auc.currentBid;

  let didBid = false;
  for (const rival of rng.shuffle([...rivals])) {
    const maxBid = getAiMaxBidForHuman(next, rival, human, lot.sellerTeamId);
    if (maxBid >= nextMin) {
      auc.currentBid = nextMin;
      auc.highestBidderTeamId = rival.teamId;
      auc.round += 1;
      auc.log.push(
        `📢 ${rival.code} (${next.aliens[rival.ownerAlienId]?.name ?? rival.hudName}) cobriu para ₵${nextMin}!`
      );
      didBid = true;
      break; // Only 1 AI bids per timer tick so player can read & react!
    } else {
      auc.passedTeamIds.push(rival.teamId);
    }
  }

  const remainingActiveRivals = next.teams.filter(
    (t) =>
      !t.isPlayer &&
      t.teamId !== lot.sellerTeamId &&
      !auc.passedTeamIds.includes(t.teamId) &&
      t.teamId !== auc.highestBidderTeamId
  );
  const allAiPassed = !didBid && remainingActiveRivals.length === 0;
  return { career: next, didBid, allAiPassed };
}

export function closeCurrentAuctionLot(career: CareerState): CareerState {
  const next = cloneCareer(career);
  settleActiveLotInternal(next);
  return next;
}

export function fastForwardCurrentAuctionLot(career: CareerState): CareerState {
  let next = cloneCareer(career);
  const auc = next.auction;
  if (!auc || auc.finished || !auc.activeLot || auc.lotFinished) return next;
  const player = getPlayerTeam(next);
  if (auc.activeLot.sellerTeamId !== player.teamId && !auc.playerPassed) {
    auc.playerPassed = true;
    auc.log.push('⏭ Você acelerou/passou este lote. Verificando interesse final dos rivais...');
  }

  let guard = 0;
  while (next.auction && !next.auction.lotFinished && guard < 25) {
    const res = tickAiAuctionBid(next);
    next = res.career;
    if (!res.didBid) break;
    guard++;
  }
  settleActiveLotInternal(next);
  return next;
}

export function startPlayerHumanAuction(
  career: CareerState,
  humanId: string,
  askMultiplier: 0.8 | 1.0 | 1.2 = 1.0
): CareerState {
  const next = cloneCareer(career);
  const auc = next.auction;
  const player = getPlayerTeam(next);
  if (!auc || auc.finished || auc.stage !== 'player_offer') return next;
  if (auc.activeLot && !auc.lotFinished) return next;
  if (auc.playerAuctionedHumanIds.includes(humanId)) return next;

  const human = next.worldHumans[humanId];
  if (!human || !human.alive || human.currentTeamId !== player.teamId) return next;

  const marketVal = calculateHumanPrice(human);
  const startBid = Math.max(300, Math.round((marketVal * askMultiplier) / 50) * 50);

  auc.playerAuctionedHumanIds.push(humanId);
  auc.activeLot = {
    humanId,
    sellerTeamId: player.teamId,
    sellerLabel: `Sua Oferta (${player.code})`,
    isRareFenomeno: false,
    startingBid: startBid,
  };
  auc.currentBid = startBid;
  auc.highestBidderTeamId = null;
  auc.passedTeamIds = [];
  auc.playerPassed = true; // Player is the seller, cannot bid on own lot
  auc.lotFinished = false;
  auc.lotResult = 'pending';
  auc.lastWinnerName = null;
  auc.round = 1;
  auc.log.push(
    `🏷️ FASE 2 — VOCÊ OFERTOU ${human.profile.name} (PP ${human.pp}) no Leilão com lance inicial ₵${startBid}!`
  );
  return next;
}

export function advanceAuctionStage(career: CareerState): CareerState {
  let next = cloneCareer(career);
  const auc = next.auction;
  if (!auc || auc.finished) return next;

  // If a lot is still open, fast-forward and settle it cleanly first
  if (auc.activeLot && !auc.lotFinished) {
    next = fastForwardCurrentAuctionLot(next);
  }
  const a = next.auction!;

  if (a.stage === 'rare_rookie') {
    if (next.phase === 'opening_setup') {
      a.stage = 'done';
      a.activeLot = null;
      a.finished = true;
      a.log.push('🏁 Leilão de Abertura encerrado! Mercado Direto aberto para montar seu elenco.');
      return next;
    }
    a.stage = 'player_offer';
    a.activeLot = null;
    a.lotFinished = false;
    a.lotResult = 'pending';
    a.passedTeamIds = [];
    a.playerPassed = false;
    a.log.push(
      '💼 FASE 2 — SUAS OFERTAS: Quer fazer caixa sem perder -30%? Coloque algum humano seu no martelo (ou avance para as ofertas das empresas rivais).'
    );
    return next;
  }

  if (a.stage === 'player_offer') {
    const queue = buildAiSellerQueue(next);
    a.stage = 'ai_offers';
    a.aiOfferQueue = queue;
    if (queue.length === 0) {
      a.stage = 'done';
      a.activeLot = null;
      a.finished = true;
      a.log.push('🏁 Nenhuma empresa rival colocou humanos à venda neste ano. Leilão encerrado!');
      return next;
    }
    const first = queue.shift()!;
    const h = next.worldHumans[first.humanId];
    a.activeLot = first;
    a.currentBid = first.startingBid;
    a.highestBidderTeamId = null;
    a.passedTeamIds = [];
    a.playerPassed = false;
    a.lotFinished = false;
    a.lotResult = 'pending';
    a.lastWinnerName = null;
    a.round = 1;
    a.log.push(
      `🏢 FASE 3 — OFERTA RIVAL (${first.sellerLabel}): ${h?.profile.name ?? 'Humano'} (PP ${h?.pp ?? '?'}) no martelo por ₵${first.startingBid}!`
    );
    return next;
  }

  if (a.stage === 'ai_offers') {
    if (a.aiOfferQueue.length > 0) {
      const nxtLot = a.aiOfferQueue.shift()!;
      const h = next.worldHumans[nxtLot.humanId];
      a.activeLot = nxtLot;
      a.currentBid = nxtLot.startingBid;
      a.highestBidderTeamId = null;
      a.passedTeamIds = [];
      a.playerPassed = false;
      a.lotFinished = false;
      a.lotResult = 'pending';
      a.lastWinnerName = null;
      a.round = 1;
      a.log.push(
        `🏢 PRÓXIMA OFERTA RIVAL (${nxtLot.sellerLabel}): ${h?.profile.name ?? 'Humano'} (PP ${h?.pp ?? '?'}) — lance inicial ₵${nxtLot.startingBid}!`
      );
      return next;
    }
    a.stage = 'done';
    a.activeLot = null;
    a.finished = true;
    a.log.push('🏁 Todas as 3 Fases do Leilão foram concluídas! Restante disponível no Mercado Direto.');
    return next;
  }

  a.stage = 'done';
  a.finished = true;
  return next;
}

// ============================================================================
// CREATE NEW CAREER & OPENING / OFFSEASON PLAYER ACTIONS
// ============================================================================

export interface CreateCareerOptions {
  playerTeamId: string;
  seed?: number;
  lapsPerRace?: number;
  customDentName?: string;
  customDentCode?: string;
  customDentPrimary?: string;
  customDentAccent?: string;
}

export function createCareer(options: CreateCareerOptions): CareerState {
  const seed = options.seed ?? Math.floor(10000 + Math.random() * 89000);
  const aliens = buildInitialAliensMap();

  const teams: CareerTeamState[] = TEAMS.map((def) => {
    const isPlayer = def.id === options.playerTeamId;
    const isDentCustom = isPlayer && def.level === 10;
    const name = isDentCustom && options.customDentName?.trim() ? options.customDentName.trim() : def.name;
    const code =
      isDentCustom && options.customDentCode?.trim()
        ? options.customDentCode.trim().toUpperCase().slice(0, 3)
        : def.code;
    const primaryColor = isDentCustom && options.customDentPrimary ? options.customDentPrimary : def.primaryColor;
    const accentColor = isDentCustom && options.customDentAccent ? options.customDentAccent : def.accentColor;

    const origAlien = ORIGINAL_ALIENS[def.id];
    return {
      teamId: def.id,
      level: def.level,
      name,
      hudName: name,
      code,
      primaryColor,
      accentColor,
      vibe: def.vibe,
      isPlayer,
      customizable: def.level === 10,
      ownerAlienId: origAlien.id,
      parentTeamId: null,
      cash: BALANCE_CONFIG.startingCashByLevel[def.level] ?? 2500,
      fame: BALANCE_CONFIG.startingFameByLevel[def.level] ?? 10,
      carSlots: BALANCE_CONFIG.startingSlotsByLevel[def.level] ?? 1,
      housingLevel: def.level <= 2 ? 2 : 1,
      rationLevel: 'standard',
      facilities: { training: 0, marketing: 0, aesthetics: 0, giftshop: 0 },
      sponsor: null,
      cars: [],
      seasonPoints: 0,
      seasonWins: 0,
      seasonPodiums: 0,
      seasonKills: 0,
      seasonAudience: 0,
      seasonDriversLost: 0,
      allTimeRaces: 0,
      allTimeWins: 0,
      allTimeChampionships: 0,
      allTimeTeamTitles: 0,
      allTimeDriversLost: 0,
      ownerHistory: [`T1: Fundada sob comando de ${origAlien.name}`],
    };
  });

  const career: CareerState = {
    saveVersion: 1,
    seed,
    rngCounter: 0,
    seasonNumber: 1,
    lapsPerRace: options.lapsPerRace ?? BALANCE_CONFIG.defaultLapsPerRace,
    totalRacesPerSeason: BALANCE_CONFIG.defaultRacesPerSeason,
    phase: 'opening_setup',
    hqUnlocked: false,
    playerTeamId: options.playerTeamId,
    teams,
    worldHumans: {},
    aliens,
    usedBackupAlienIds: [],
    currentRaceIndex: 0,
    seasonCompleted: false,
    seasonEndReason: null,
    races: [],
    lastSeasonAwards: null,
    usedTitles: [],
    pendingTitleChoices: [],
    marketListings: [],
    auction: null,
    franchiseAuction: null,
    pendingBet: null,
    lastPostRaceReport: null,
    lastOffseasonLog: null,
    lastSeasonSummary: null,
    gameOverReason: null,
    leagueNews: ['📺 Temporada 1 prestes a começar! O Leilão do Fenômeno Raro está aberto.'],
    financeHistory: [],
    nextHumanCounter: 1,
    nextCarCounter: 1,
  };

  career.races = buildSeasonSchedule(career);
  openMarketAndAuction(career, BALANCE_CONFIG.market.openingPoolMin);
  return career;
}

export function getPlayerTeam(career: CareerState): CareerTeamState {
  return career.teams.find((t) => t.teamId === career.playerTeamId) ?? career.teams[0];
}

export function placePlayerAuctionBid(career: CareerState, increment: number): CareerState {
  const next = cloneCareer(career);
  const auc = next.auction;
  if (!auc || auc.finished || !auc.activeLot || auc.lotFinished || auc.playerPassed) return next;
  const player = getPlayerTeam(next);
  if (auc.activeLot.sellerTeamId === player.teamId) return next;
  if (auc.highestBidderTeamId === player.teamId) return next;
  if (getTeamHumans(next, player.teamId, true).length >= getTeamHumanSlotLimit(player)) return next;

  const bidAmount = auc.highestBidderTeamId ? auc.currentBid + increment : auc.currentBid;
  if (player.cash < bidAmount) return next;

  auc.currentBid = bidAmount;
  auc.highestBidderTeamId = player.teamId;
  auc.round += 1;
  auc.log.push(`🙋 VOCÊ (${player.code}) deu lance de ₵${bidAmount}!`);
  return next;
}

export function passPlayerAuctionLot(career: CareerState): CareerState {
  return fastForwardCurrentAuctionLot(career);
}

export function skipEntireAuction(career: CareerState): CareerState {
  let next = cloneCareer(career);
  let guard = 0;
  while (next.auction && !next.auction.finished && guard < 12) {
    if (next.auction.activeLot && !next.auction.lotFinished) {
      next = fastForwardCurrentAuctionLot(next);
    }
    next = advanceAuctionStage(next);
    guard++;
  }
  return next;
}

export function buyMarketHuman(career: CareerState, humanId: string): CareerState {
  const next = cloneCareer(career);
  const player = getPlayerTeam(next);
  if (getTeamHumans(next, player.teamId, true).length >= getTeamHumanSlotLimit(player)) return next;
  const listing = next.marketListings.find((l) => l.humanId === humanId && !l.sold && !l.isAuction);
  const human = next.worldHumans[humanId];
  if (!listing || !human || !human.alive) return next;
  if (player.cash < listing.basePrice) return next;

  player.cash -= listing.basePrice;
  listing.sold = true;
  listing.boughtByTeamId = player.teamId;

  // Auto-assign to an empty car if available, otherwise reserve
  const openCar = player.cars.find(
    (c) => !c.needsRebuild && !getTeamHumans(next, player.teamId, true).some((h) => h.assignedCarId === c.id)
  );
  bindHumanToTeam(human, player, openCar ? 'driver' : 'reserve', openCar?.id ?? null);
  human.exPlayerDriver = true;
  applyTransferFameOnBuy(next, player, human);
  human.history.push(`T${next.seasonNumber}: Contratado pela ${player.code} por ₵${listing.basePrice}.`);
  return next;
}

export function sellTeamHuman(career: CareerState, humanId: string): CareerState {
  const next = cloneCareer(career);
  const player = getPlayerTeam(next);
  const human = next.worldHumans[humanId];
  if (!human || !human.alive || human.currentTeamId !== player.teamId) return next;

  const payout = calculateHumanSellPrice(human, player.housingLevel);
  player.cash += payout;
  applyTransferFameOnSell(next, player, human);
  human.currentTeamId = null;
  human.status = 'free_agent';
  human.role = null;
  human.assignedCarId = null;
  human.exPlayerDriver = true;
  human.profile.teamId = 'free';
  human.profile.teamCode = 'LIV';
  human.profile.teamName = 'Agente Livre';
  human.history.push(`T${next.seasonNumber}: Vendido pela ${player.code} por ₵${payout} (-30% taxa de mercado).`);

  // Also list them in the active market if market is open (resetting sold=false if bought earlier this window!)
  if (next.phase === 'opening_setup' || next.phase === 'offseason') {
    const existing = next.marketListings.find((l) => l.humanId === humanId);
    if (!existing) {
      next.marketListings.push({
        humanId,
        basePrice: calculateHumanPrice(human),
        isAuction: false,
        sold: false,
        boughtByTeamId: null,
      });
    } else {
      existing.sold = false;
      existing.isAuction = false;
      existing.boughtByTeamId = null;
      existing.basePrice = calculateHumanPrice(human);
    }
  }
  return next;
}

export function chooseLegacyModel(career: CareerState, carId: string, modelId: CarModelId): CareerState {
  const next = cloneCareer(career);
  const car = getPlayerTeam(next).cars.find(c => c.id === carId);
  if (!car?.legacyModelChoice || car.archetype !== 'showcar' || !isModel(modelId)
    || MODELS[modelId].archetype !== car.archetype || !canFitEngine(modelId, car.upgrades.engine, car.engineOverrides)) return career;
  car.modelId = modelId;
  car.label = modelLabel(modelId, car.id);
  delete car.legacyModelChoice;
  return next;
}

export function buyGarageCar(career: CareerState, modelId: CarModelId): CareerState {
  if (!isModel(modelId)) return career;
  const { archetype } = MODELS[modelId];
  const next = cloneCareer(career);
  const player = getPlayerTeam(next);
  if (player.cars.length >= player.carSlots) return next;
  const price = BALANCE_CONFIG.cars.basePrices[archetype];
  if (player.cash < price) return next;

  player.cash -= price;
  const car = createGarageCar(next, player.teamId, archetype, modelId);
  player.cars.push(car);
  recordPlayerFinanceEntry(next, {
    season: next.seasonNumber,
    raceNumber: next.phase === 'pre_race' ? (next.races[next.currentRaceIndex]?.raceNumber ?? null) : null,
    label: `🏎️ Compra de Carro: ${car.label}`,
    category: 'purchase',
    income: 0,
    expense: price,
    net: -price,
  });

  // Starter Mechanic comes FREE ONLY ONCE with the team's very first car EVER (parity with AI!)
  const teamHumans = getTeamHumans(next, player.teamId, true);
  const hasMech = teamHumans.some((h) => h.role === 'mechanic' || h.role === 'driver_mechanic');
  if (
    !player.receivedStarterMechanic &&
    player.cars.length === 1 &&
    !hasMech &&
    teamHumans.length < getTeamHumanSlotLimit(player)
  ) {
    const rng = nextRng(next);
    const mech = createWorldHuman(next, rng, {
      tierBias: 'mechanic',
      forcedMechanicSkill: BALANCE_CONFIG.starterMechanicSkillByLevel[player.level] ?? 18,
      teamId: player.teamId,
    });
    bindHumanToTeam(mech, player, 'mechanic', null);
    mech.exPlayerDriver = true;
    player.receivedStarterMechanic = true;
    mech.history.push(`T${next.seasonNumber}: Veio como mecânico inicial junto com o 1º carro da ${player.code}.`);
  }

  // If there is an unassigned reserve human, auto-place them in this new car
  const reserve = getTeamHumans(next, player.teamId, true).find((h) => h.role === 'reserve');
  if (reserve) {
    reserve.role = 'driver';
    reserve.assignedCarId = car.id;
    reserve.profile.archetype = car.archetype;
  }

  return next;
}

export function sellGarageCar(career: CareerState, carId: string): CareerState {
  const next = cloneCareer(career);
  const player = getPlayerTeam(next);
  const idx = player.cars.findIndex((c) => c.id === carId);
  if (idx === -1) return next;

  const car = player.cars[idx];
  const refund = Math.round(BALANCE_CONFIG.cars.basePrices[car.archetype] * BALANCE_CONFIG.cars.carSellMultiplier);
  player.cash += refund;
  player.cars.splice(idx, 1);

  for (const h of getTeamHumans(next, player.teamId, true)) {
    if (h.assignedCarId === carId) {
      h.assignedCarId = null;
      h.role = h.role === 'driver_mechanic' ? 'mechanic' : 'reserve';
    }
  }
  return next;
}

export function unlockSecondCarSlot(career: CareerState): CareerState {
  const next = cloneCareer(career);
  const player = getPlayerTeam(next);
  if (player.carSlots >= 2 || player.cash < BALANCE_CONFIG.cars.secondSlotUnlockCost) return next;
  player.cash -= BALANCE_CONFIG.cars.secondSlotUnlockCost;
  player.carSlots = 2;
  return next;
}

export function assignHumanRole(
  career: CareerState,
  humanId: string,
  role: HumanRole,
  carId: string | null = null
): CareerState {
  const next = cloneCareer(career);
  const player = getPlayerTeam(next);
  const human = next.worldHumans[humanId];
  if (!human || !human.alive || human.currentTeamId !== player.teamId) return next;

  const isInSeason = next.phase === 'pre_race';
  // Allow emergency step-in (mechanic -> driver_mechanic into an UNOCCUPIED car) even after repairing/rebuilding!
  const targetEmptyCar =
    role === 'driver_mechanic'
      ? (carId ? player.cars.find((c) => c.id === carId) : player.cars[0])
      : undefined;
  const isEmergencyStepIn =
    role === 'driver_mechanic' &&
    human.role === 'mechanic' &&
    Boolean(targetEmptyCar) &&
    !getTeamHumans(next, player.teamId, true).some((o) => o.assignedCarId === targetEmptyCar!.id);

  if (isInSeason && human.roleLockedUntilNextRace && !isEmergencyStepIn) return next;

  if (role === 'driver' || role === 'driver_mechanic') {
    const targetCar = carId ? player.cars.find((c) => c.id === carId) : player.cars[0];
    if (!targetCar) return next;

    // Cannot displace a locked driver during in-season!
    const occupant = getTeamHumans(next, player.teamId, true).find(
      (o) => o.id !== humanId && o.assignedCarId === targetCar.id
    );
    if (isInSeason && occupant?.roleLockedUntilNextRace) return next;

    if (occupant) {
      occupant.assignedCarId = null;
      occupant.role = occupant.role === 'driver_mechanic' ? 'mechanic' : 'reserve';
      if (isInSeason) occupant.roleLockedUntilNextRace = true;
    }
    human.role = role;
    human.assignedCarId = targetCar.id;
    human.profile.archetype = targetCar.archetype;
    if (isInSeason) human.roleLockedUntilNextRace = true;
  } else {
    human.role = role;
    human.assignedCarId = null;
    if (isInSeason) human.roleLockedUntilNextRace = true;
  }
  return next;
}

export function buyCarUpgrade(career: CareerState, carId: string, key: UpgradeKey): CareerState {
  const next = cloneCareer(career);
  const player = getPlayerTeam(next);
  const car = player.cars.find((c) => c.id === carId);
  if (!car) return next;

  const spec = BALANCE_CONFIG.upgrades[key];
  const currentLvl = car.upgrades[key] ?? 0;
  if (currentLvl >= spec.maxLevel) return next;
  if (key === 'engine' && !canFitEngine(car.modelId, currentLvl + 1, car.engineOverrides)) return next;
  if (next.phase === 'opening_setup' && !spec.availableAtOpening) return next;

  const mech = getTeamChiefMechanic(next, player.teamId);
  if (!mech.canInstallUpgrades) return next; // Requires a dedicated Mechanic (dual-role cannot install upgrades!)
  const reqTier = spec.tierRequiredByLevel[currentLvl] ?? 1;
  if (mech.tier < reqTier) return next;

  const cost = spec.costs[currentLvl];
  if (player.cash < cost) return next;

  player.cash -= cost;
  car.upgrades[key] = currentLvl + 1;
  recordPlayerFinanceEntry(next, {
    season: next.seasonNumber,
    raceNumber: next.phase === 'pre_race' ? (next.races[next.currentRaceIndex]?.raceNumber ?? null) : null,
    label: `⚙️ Upgrade ${spec.name} Nv ${currentLvl + 1} (${car.label})`,
    category: 'purchase',
    income: 0,
    expense: cost,
    net: -cost,
  });

  // Anti-exploit: using the workshop locks your dedicated mechanics for this stage!
  if (next.phase === 'pre_race') {
    for (const m of mech.dedicatedMechanics) {
      m.roleLockedUntilNextRace = true;
    }
  }

  // Update car maxHp immediately if armor changed
  if (spec.maxHpPerLevel) {
    car.maxHp += spec.maxHpPerLevel;
    if (!car.needsRebuild) {
      car.currentHp = Math.min(car.maxHp, car.currentHp + spec.maxHpPerLevel);
    }
  }
  return next;
}

export function repairOrRebuildCar(career: CareerState, carId: string, desiredTargetHp?: number): CareerState {
  const next = cloneCareer(career);
  const player = getPlayerTeam(next);
  const car = player.cars.find((c) => c.id === carId);
  if (!car) return next;

  const mech = getTeamChiefMechanic(next, player.teamId);
  if (!mech.human) return next; // Needs at least a dedicated or dual-role mechanic!
  const { targetHp, cost } = getCarRepairCost(car, mech.isDualRole, mech.repairDiscount, desiredTargetHp);
  if (cost <= 0 && !car.needsRebuild) return next;

  // Mid-season allows negative cash (debt); offseason requires cash >= cost
  if (next.phase === 'offseason' && player.cash < cost) return next;

  player.cash -= cost;
  const wasRebuild = car.needsRebuild;
  car.needsRebuild = false;
  car.currentHp = Math.max(car.currentHp, targetHp);
  if (cost > 0) {
    recordPlayerFinanceEntry(next, {
      season: next.seasonNumber,
      raceNumber: next.phase === 'pre_race' ? (next.races[next.currentRaceIndex]?.raceNumber ?? null) : null,
      label: wasRebuild ? `🔨 Reconstrução de Carcaça (${car.label})` : `🔧 Reparo na Oficina (${car.label})`,
      category: 'purchase',
      income: 0,
      expense: cost,
      net: -cost,
    });
  }

  // Anti-exploit: repairing locks working mechanics in their current role until after the race!
  if (next.phase === 'pre_race') {
    for (const m of mech.dedicatedMechanics) {
      m.roleLockedUntilNextRace = true;
    }
    if (mech.isDualRole && mech.human) {
      mech.human.roleLockedUntilNextRace = true;
    }
  }

  if (wasRebuild && mech.human) {
    mech.human.mecanica = clamp(mech.human.mecanica + BALANCE_CONFIG.mechanics.xpPerRebuildBonus, 0, 100);
    mech.human.rebuildsCompleted = (mech.human.rebuildsCompleted ?? 0) + 1;
    mech.human.pp = computeHumanPP(mech.human.profile.skills, mech.human.mecanica);
    if (
      mech.human.mecanica >= BALANCE_CONFIG.economy.titles.mechanicSkillMin ||
      mech.human.rebuildsCompleted >= BALANCE_CONFIG.economy.titles.mechanicRebuildsMin
    ) {
      queueCareerTitleIfEligible(
        next,
        mech.human,
        'mechanic',
        mech.human.mecanica >= BALANCE_CONFIG.economy.titles.mechanicSkillMin
          ? `Alcançou Mecânica ${mech.human.mecanica} (Mestre da Oficina!)`
          : `Reconstruiu ${mech.human.rebuildsCompleted} carros destruídos!`,
        nextRng(next)
      );
    }
  }
  return next;
}

export function getHousingDowngradeCost(housingLevel: number): number {
  if (housingLevel <= 1) return 0;
  const curTier = BALANCE_CONFIG.housing.find((h) => h.level === housingLevel);
  if (!curTier || curTier.upgradeCost <= 0) return 0;
  return Math.max(100, Math.round((curTier.upgradeCost * BALANCE_CONFIG.downgrade.demolitionFeeRatio) / 50) * 50);
}

export function downgradeTeamHousing(career: CareerState): CareerState {
  const next = cloneCareer(career);
  const player = getPlayerTeam(next);
  if (player.housingLevel <= 1) return next;
  const lowerTier = BALANCE_CONFIG.housing.find((h) => h.level === player.housingLevel - 1);
  if (!lowerTier) return next;
  const living = getTeamHumans(next, player.teamId, true).length;
  if (living > lowerTier.humanSlots) return next; // Must fit living roster inside smaller housing!
  const fee = getHousingDowngradeCost(player.housingLevel);
  if (player.cash < fee) return next; // Demolition must be paid upfront (no debt demolition!)

  player.cash -= fee;
  player.housingLevel = lowerTier.level;
  pushLeagueNews(
    next,
    `🧨 T${next.seasonNumber}: ${player.code} demoliu parte do Alojamento para ${lowerTier.name} (taxa ₵${fee}) para cortar custos fixos.`
  );
  return next;
}

export function getFacilityDowngradeCost(key: FacilityKey, currentLevel: number): number {
  if (currentLevel <= 0) return 0;
  const spec = BALANCE_CONFIG.facilities[key];
  const buildCost = (spec.costs as readonly number[])[currentLevel - 1] ?? 0;
  return Math.max(150, Math.round((buildCost * BALANCE_CONFIG.downgrade.demolitionFeeRatio) / 50) * 50);
}

export function downgradeTeamFacility(career: CareerState, key: FacilityKey): CareerState {
  const next = cloneCareer(career);
  const player = getPlayerTeam(next);
  if (!player.facilities) {
    player.facilities = { training: 0, marketing: 0, aesthetics: 0, giftshop: 0 };
  }
  const curLvl = player.facilities[key] ?? 0;
  if (curLvl <= 0) return next;
  const fee = getFacilityDowngradeCost(key, curLvl);
  if (player.cash < fee) return next; // Upfront demolition fee!

  const spec = BALANCE_CONFIG.facilities[key];
  player.cash -= fee;
  player.facilities[key] = (curLvl - 1) as 0 | 1 | 2 | 3;
  pushLeagueNews(
    next,
    `🧨 T${next.seasonNumber}: ${player.code} reduziu ${spec.name} para Nv ${curLvl - 1} (demolição ₵${fee}) para cortar manutenção.`
  );
  return next;
}

export function upgradeTeamHousing(career: CareerState): CareerState {
  const next = cloneCareer(career);
  const player = getPlayerTeam(next);
  if (player.housingLevel >= 4) return next;
  const nextTier = BALANCE_CONFIG.housing.find((h) => h.level === player.housingLevel + 1);
  if (!nextTier || player.cash < nextTier.upgradeCost) return next;
  player.cash -= nextTier.upgradeCost;
  player.housingLevel = nextTier.level;
  return next;
}

export function setTeamRationLevel(career: CareerState, level: RationLevelId): CareerState {
  const next = cloneCareer(career);
  const player = getPlayerTeam(next);
  player.rationLevel = level;
  return next;
}

export function buyHumanConsumable(
  career: CareerState,
  humanId: string,
  consumableId: ConsumableSpec['id']
): CareerState {
  const next = cloneCareer(career);
  const player = getPlayerTeam(next);
  const human = next.worldHumans[humanId];
  const spec = BALANCE_CONFIG.consumables.find((c) => c.id === consumableId);
  if (!human || !human.alive || human.currentTeamId !== player.teamId || !spec) return next;
  if (human.activeConsumables.includes(consumableId)) return next;
  if (player.cash < spec.cost) return next;

  player.cash -= spec.cost;
  human.activeConsumables.push(consumableId);
  if (spec.curesFear && human.profile.temporaryTrait === 'Medroso') {
    human.profile.temporaryTrait = null;
    human.profile.temporaryTraitRaces = 0;
  }
  if (spec.luckBoost) {
    human.profile.tempLuckBoost += spec.luckBoost;
  }
  return next;
}

export function recordPlayerFinanceEntry(
  career: CareerState,
  entry: Omit<FinanceLedgerEntry, 'id' | 'cashAfter'> & { cashAfter?: number }
): void {
  if (!career.financeHistory) career.financeHistory = [];
  const player = getPlayerTeam(career);
  career.financeHistory.unshift({
    ...entry,
    id: `fin_${career.seasonNumber}_${entry.raceNumber ?? 0}_${career.financeHistory.length}_${Math.round(Math.abs(entry.net))}`,
    cashAfter: entry.cashAfter ?? player.cash,
  });
  if (career.financeHistory.length > 32) {
    career.financeHistory.length = 32;
  }
}

export function canPlayerSignSponsorBrand(team: CareerTeamState, brandId: string): boolean {
  const brand = getSponsorBrandById(brandId);
  if (!brand || team.fame < brand.minFame || team.sponsor) return false;
  if (team.blockedSponsorBrandId === brand.id) {
    const others = getUnlockedSponsors(team.fame).filter((b) => b.id !== brand.id);
    if (others.length > 0) return false;
  }
  return true;
}

export function getEffectiveSponsorSigningBonus(team: CareerTeamState, brandId: string): {
  bonus: number;
  isRenewal: boolean;
} {
  const brand = getSponsorBrandById(brandId);
  if (!brand) return { bonus: 0, isRenewal: false };
  const isRenewal = team.renewalOfferBrandId === brand.id;
  return {
    bonus: isRenewal ? Math.round(brand.signingBonus * 1.2) : brand.signingBonus,
    isRenewal,
  };
}

export function signSponsor(career: CareerState, brandId: string): CareerState {
  const next = cloneCareer(career);
  const player = getPlayerTeam(next);
  const brand = getSponsorBrandById(brandId);
  if (!brand || !canPlayerSignSponsorBrand(player, brandId)) return next;

  const rng = nextRng(next);
  const { bonus, isRenewal } = getEffectiveSponsorSigningBonus(player, brand.id);
  player.cash += bonus;
  player.blockedSponsorBrandId = null;
  player.renewalOfferBrandId = null;
  const offered = drawSponsorClauses(brand.id, rng);
  player.sponsor = {
    brandId: brand.id,
    racesRemaining: brand.durationRaces,
    totalRaces: brand.durationRaces,
    offeredClauseIds: offered,
    selectedClauseId: offered[0] ?? null,
    progress: createEmptyContractProgress(),
  };
  recordPlayerFinanceEntry(next, {
    season: next.seasonNumber,
    raceNumber: next.phase === 'pre_race' ? (next.races[next.currentRaceIndex]?.raceNumber ?? null) : null,
    label: isRenewal
      ? `🤝 Renovação ${brand.name} (+20% Fidelidade!)`
      : `🤝 Luvas de Patrocínio: ${brand.name}`,
    category: 'sponsor',
    income: bonus,
    expense: 0,
    net: bonus,
  });
  return next;
}

export function cancelSponsor(career: CareerState): CareerState {
  const next = cloneCareer(career);
  const player = getPlayerTeam(next);
  if (!player.sponsor) return next;
  const brand = getSponsorBrandById(player.sponsor.brandId);
  const fee = brand ? brand.cancelFeePerRace * player.sponsor.racesRemaining : 0;
  player.cash -= fee;
  player.blockedSponsorBrandId = brand?.id ?? null;
  player.renewalOfferBrandId = null;
  player.sponsor = null;
  recordPlayerFinanceEntry(next, {
    season: next.seasonNumber,
    raceNumber: next.phase === 'pre_race' ? (next.races[next.currentRaceIndex]?.raceNumber ?? null) : null,
    label: `❌ Multa de Rescisão: ${brand?.name ?? 'Patrocínio'}`,
    category: 'sponsor',
    income: 0,
    expense: fee,
    net: -fee,
  });
  return next;
}

export interface CashflowForecast {
  runnableCarsCount: number;
  tvQuotaBase: number;
  giftShopIncome: number;
  satelliteConservativeIncome: number;
  totalConservativeIncome: number;
  rationsCost: number;
  ammoCost: number;
  mechanicSalaryCost: number;
  housingUpkeepCost: number;
  facilitiesUpkeepCost: number;
  totalFixedCosts: number;
  pendingGarageRepairsCost: number;
  estimatedWearRepairPerRace: number;
  estimatedAudienceTvBonus: number;
  selectedSponsorBrandName: string | null;
  selectedSponsorClauseTitle: string | null;
  selectedSponsorEstimatedReward: number;
  conservativeNetNoRepairs: number;
  conservativeNetWithWear: number;
  optimisticWithSponsorNet: number;
  status: 'green' | 'yellow' | 'red';
  runwayRacesToMafia: number | null;
}

/**
 * Computes a transparent Conservative Cashflow Forecast (fixed guaranteed income vs fixed mandatory expenses,
 * plus separate battle-wear repair reserve and optimistic sponsor upside) for the clickable Header Ledger!
 */
export function computeCashflowForecast(career: CareerState): CashflowForecast {
  const player = getPlayerTeam(career);
  const living = getTeamHumans(career, player.teamId, true);
  const mech = getTeamChiefMechanic(career, player.teamId);
  const fac = player.facilities ?? { training: 0, marketing: 0, aesthetics: 0, giftshop: 0 };

  const activeDrivers = living.filter(
    (h) =>
      (h.role === 'driver' || h.role === 'driver_mechanic') &&
      player.cars.some((c) => c.id === h.assignedCarId && !c.needsRebuild)
  );
  const runnableCarsCount = activeDrivers.length;
  const participated = runnableCarsCount > 0;

  // 1. Conservative Guaranteed Income (NO track audience or sponsor RNG counted!)
  const tvQuotaBase = participated
    ? Math.round(
        BALANCE_CONFIG.economy.tvQuotaBase +
          player.fame * BALANCE_CONFIG.economy.tvQuotaPerTeamFame
      )
    : 0;
  const giftShopIncome = Math.round(
    player.fame * BALANCE_CONFIG.facilities.giftshop.incomePerFame[fac.giftshop ?? 0]
  );

  // Conservative satellite dividend (35% of satellite's base TV quota only)
  let satelliteConservativeIncome = 0;
  for (const sat of career.teams) {
    if (sat.parentTeamId !== player.teamId) continue;
    const satDrivers = getTeamHumans(career, sat.teamId, true).filter(
      (h) =>
        (h.role === 'driver' || h.role === 'driver_mechanic') &&
        sat.cars.some((c) => c.id === h.assignedCarId && !c.needsRebuild)
    );
    if (satDrivers.length > 0) {
      const satBaseTv =
        BALANCE_CONFIG.economy.tvQuotaBase + sat.fame * BALANCE_CONFIG.economy.tvQuotaPerTeamFame;
      satelliteConservativeIncome += Math.round(satBaseTv * BALANCE_CONFIG.franchiseBuyout.dividendRate);
    }
  }

  const totalConservativeIncome = tvQuotaBase + giftShopIncome + satelliteConservativeIncome;

  // 2. Mandatory Fixed Costs per Race
  const rationsCost = living.length * BALANCE_CONFIG.rations[player.rationLevel].costPerHuman;
  const ammoCost = activeDrivers.reduce((acc, h) => {
    const car = player.cars.find((c) => c.id === h.assignedCarId) ?? player.cars[0];
    if (!car) return acc + BALANCE_CONFIG.economy.ammoRestockBasePerCar;
    const eff = computeCarOverride(car, mech.skill, player, h, mech.extraTradeoffBonus);
    return acc + eff.ammoRestockCost;
  }, 0);
  const mechanicSalaryCost =
    mech.dedicatedMechanics.length > 0
      ? mech.dedicatedMechanics.reduce(
          (acc, dm) =>
            acc +
            Math.round(
              BALANCE_CONFIG.mechanics.salaryPerRaceBase +
                dm.mecanica * BALANCE_CONFIG.mechanics.salaryPerMechanicSkill
            ),
          0
        )
      : mech.human
        ? Math.round(
            BALANCE_CONFIG.mechanics.salaryPerRaceBase +
              mech.skill * BALANCE_CONFIG.mechanics.salaryPerMechanicSkill
          )
        : 0;
  const housingUpkeepCost =
    (BALANCE_CONFIG.housing.find((h) => h.level === player.housingLevel) ?? BALANCE_CONFIG.housing[0])
      .upkeepPerRace;
  const facilitiesUpkeepCost =
    BALANCE_CONFIG.facilities.training.upkeepPerRace[fac.training ?? 0] +
    BALANCE_CONFIG.facilities.marketing.upkeepPerRace[fac.marketing ?? 0] +
    BALANCE_CONFIG.facilities.aesthetics.upkeepPerRace[fac.aesthetics ?? 0] +
    BALANCE_CONFIG.facilities.giftshop.upkeepPerRace[fac.giftshop ?? 0];

  const totalFixedCosts =
    rationsCost + ammoCost + mechanicSalaryCost + housingUpkeepCost + facilitiesUpkeepCost;

  // 3. Repair Exposure (pending right now + conservative 35% battle wear buffer per active car!)
  let pendingGarageRepairsCost = 0;
  for (const c of player.cars) {
    if (c.needsRebuild || c.currentHp < c.maxHp) {
      pendingGarageRepairsCost += getCarRepairCost(c, mech.isDualRole, mech.repairDiscount).cost;
    }
  }
  const repDiscountMult = Math.max(0.4, 1 - mech.repairDiscount);
  let estimatedWearRepairPerRace = 0;
  for (const h of activeDrivers) {
    const c = player.cars.find((car) => car.id === h.assignedCarId);
    if (!c) continue;
    const avgWearHp = Math.round(c.maxHp * 0.35);
    estimatedWearRepairPerRace += Math.round(avgWearHp * BALANCE_CONFIG.cars.repairCostPerHp * repDiscountMult);
  }

  // 4. Optimistic Upside (estimated track audience TV bonus + chosen Sponsor Clause reward)
  const avgDriverFame =
    activeDrivers.length > 0
      ? activeDrivers.reduce((s, h) => s + h.profile.skills.fama, 0) / activeDrivers.length
      : 0;
  const estAudM = participated ? Math.round((850 + avgDriverFame * 16 + player.fame * 8) * runnableCarsCount) : 0;
  const estimatedAudienceTvBonus = Math.round(estAudM * BALANCE_CONFIG.economy.tvQuotaPerAudienceM);

  const spBrand = player.sponsor ? getSponsorBrandById(player.sponsor.brandId) : undefined;
  const spClauseId = player.sponsor?.selectedClauseId ?? player.sponsor?.offeredClauseIds[0] ?? null;
  const spClause = spClauseId ? getSponsorClauseById(spClauseId) : undefined;
  const selectedSponsorEstimatedReward =
    participated && spClause ? Math.round(spClause.estimatedReward * BALANCE_CONFIG.economy.sponsorPayoutScale) : 0;

  const conservativeNetNoRepairs = totalConservativeIncome - totalFixedCosts;
  const conservativeNetWithWear = conservativeNetNoRepairs - estimatedWearRepairPerRace;
  const optimisticWithSponsorNet =
    conservativeNetNoRepairs + estimatedAudienceTvBonus + selectedSponsorEstimatedReward - estimatedWearRepairPerRace;

  const status: 'green' | 'yellow' | 'red' =
    conservativeNetWithWear >= 0
      ? 'green'
      : optimisticWithSponsorNet >= 0 || conservativeNetNoRepairs >= 0
        ? 'yellow'
        : 'red';

  const debtHeadroom = player.cash - BALANCE_CONFIG.economy.bankruptcyDebtLimit;
  const runwayRacesToMafia =
    conservativeNetWithWear < 0
      ? Math.max(0, Math.floor(debtHeadroom / Math.abs(conservativeNetWithWear)))
      : null;

  return {
    runnableCarsCount,
    tvQuotaBase,
    giftShopIncome,
    satelliteConservativeIncome,
    totalConservativeIncome,
    rationsCost,
    ammoCost,
    mechanicSalaryCost,
    housingUpkeepCost,
    facilitiesUpkeepCost,
    totalFixedCosts,
    pendingGarageRepairsCost,
    estimatedWearRepairPerRace,
    estimatedAudienceTvBonus,
    selectedSponsorBrandName: spBrand?.name ?? null,
    selectedSponsorClauseTitle: spClause?.title ?? null,
    selectedSponsorEstimatedReward,
    conservativeNetNoRepairs,
    conservativeNetWithWear,
    optimisticWithSponsorNet,
    status,
    runwayRacesToMafia,
  };
}

export function selectSponsorClause(career: CareerState, clauseId: string): CareerState {
  const next = cloneCareer(career);
  const player = getPlayerTeam(next);
  if (!player.sponsor || !player.sponsor.offeredClauseIds.includes(clauseId)) return next;
  player.sponsor.selectedClauseId = clauseId;
  return next;
}

// ============================================================================
// PHASE 3C: EXTRA HQ FACILITIES, LAP-1 BETTING & FRANCHISE BUYOUT AUCTION
// ============================================================================

export function upgradeTeamFacility(career: CareerState, key: FacilityKey): CareerState {
  const next = cloneCareer(career);
  const player = getPlayerTeam(next);
  if (!player.facilities) {
    player.facilities = { training: 0, marketing: 0, aesthetics: 0, giftshop: 0 };
  }
  const curLvl = player.facilities[key] ?? 0;
  if (curLvl >= 3) return next;
  const spec = BALANCE_CONFIG.facilities[key];
  const cost = (spec.costs as readonly number[])[curLvl] ?? 999999;
  if (player.cash < cost) return next;

  player.cash -= cost;
  player.facilities[key] = (curLvl + 1) as 0 | 1 | 2 | 3;
  recordPlayerFinanceEntry(next, {
    season: next.seasonNumber,
    raceNumber: next.phase === 'pre_race' ? (next.races[next.currentRaceIndex]?.raceNumber ?? null) : null,
    label: `🏗️ Construção Sede: ${spec.name} Nv ${curLvl + 1}`,
    category: 'purchase',
    income: 0,
    expense: cost,
    net: -cost,
  });
  pushLeagueNews(
    next,
    `🏗️ T${next.seasonNumber}: ${player.code} inaugurou ${spec.name} Nv ${curLvl + 1}!`
  );
  return next;
}

export interface BettingDriverOdds {
  racerId: string;
  racerName: string;
  teamCode: string;
  teamColor: string;
  archetype: CarArchetypeId;
  pp: number;
  winOdds: number;
  podiumOdds: number;
}

export function computeBetOddsForGrid(career: CareerState): BettingDriverOdds[] {
  const entries: Array<{
    racerId: string;
    racerName: string;
    teamCode: string;
    teamColor: string;
    archetype: CarArchetypeId;
    pp: number;
    power: number;
  }> = [];

  for (const team of career.teams) {
    for (const h of getTeamHumans(career, team.teamId, true)) {
      if (h.role !== 'driver' && h.role !== 'driver_mechanic') continue;
      const car = team.cars.find((c) => c.id === h.assignedCarId && !c.needsRebuild);
      if (!car) continue;
      const upgCount = Object.values(car.upgrades).reduce((a, b) => a + b, 0);
      const carBonus =
        car.archetype === 'interceptor' ? 7 : car.archetype === 'tank' ? 6 : car.archetype === 'showcar' ? 3 : 4;
      const hpFactor = clamp(car.currentHp / Math.max(1, car.maxHp), 0.3, 1.0);
      const power = (h.pp * 0.8 + carBonus + upgCount * 2.4) * (0.65 + hpFactor * 0.35);
      entries.push({
        racerId: h.id,
        racerName: h.profile.shortName,
        teamCode: team.code,
        teamColor: team.primaryColor,
        archetype: car.archetype,
        pp: h.pp,
        power,
      });
    }
  }

  if (entries.length === 0) return [];
  const avgPower = entries.reduce((acc, e) => acc + e.power, 0) / entries.length;
  const { minOdds, maxOdds } = BALANCE_CONFIG.betting;

  return entries
    .map((e) => {
      const diff = (avgPower - e.power) / Math.max(12, avgPower * 0.35);
      const rawWin = clamp(3.6 + diff * 2.9, minOdds, maxOdds);
      const winOdds = Number(rawWin.toFixed(1));
      const podiumOdds = Number(clamp(rawWin * 0.45, 1.3, 4.2).toFixed(1));
      return {
        racerId: e.racerId,
        racerName: e.racerName,
        teamCode: e.teamCode,
        teamColor: e.teamColor,
        archetype: e.archetype,
        pp: e.pp,
        winOdds,
        podiumOdds,
      };
    })
    .sort((a, b) => a.winOdds - b.winOdds);
}

export function placeCareerBet(
  career: CareerState,
  racerId: string,
  betKind: 'win' | 'podium',
  stake: number
): CareerState {
  const next = cloneCareer(career);
  const player = getPlayerTeam(next);
  if (stake <= 0) return next;

  // Refund any prior pending bet first
  if (next.pendingBet) {
    player.cash += next.pendingBet.stake;
    next.pendingBet = null;
  }

  if (player.cash < stake) return next;
  const gridOdds = computeBetOddsForGrid(next);
  const pick = gridOdds.find((o) => o.racerId === racerId);
  if (!pick) return next;

  player.cash -= stake;
  next.pendingBet = {
    racerId: pick.racerId,
    racerName: pick.racerName,
    teamCode: pick.teamCode,
    betKind,
    stake,
    odds: betKind === 'win' ? pick.winOdds : pick.podiumOdds,
  };
  return next;
}

export function clearCareerBet(career: CareerState): CareerState {
  const next = cloneCareer(career);
  const player = getPlayerTeam(next);
  if (next.pendingBet) {
    player.cash += next.pendingBet.stake;
    next.pendingBet = null;
  }
  return next;
}

function settleFranchiseAuction(career: CareerState): void {
  const fa = career.franchiseAuction;
  if (!fa || fa.finished) return;
  const target = career.teams.find((t) => t.teamId === fa.targetTeamId);
  if (!target) {
    fa.finished = true;
    return;
  }

  if (fa.highestBidderTeamId) {
    const buyer = career.teams.find((t) => t.teamId === fa.highestBidderTeamId);
    if (buyer) {
      buyer.cash -= fa.currentBid;
      target.parentTeamId = buyer.teamId;
      // Transfer FULL winning buyout bid straight into the acquired subsidiary's restructuring cash!
      target.cash = Math.max(target.cash, 0) + fa.currentBid;
      target.ownerHistory.push(
        `T${career.seasonNumber}: Adquirida como Equipe-Filial por ${buyer.hudName} (${buyer.code}) por ₵${fa.currentBid} (capital transferido para a filial)!`
      );
      fa.log.push(
        `🏛️ VENDIDA! ${buyer.hudName} (${buyer.code}) adquiriu ${target.hudName} (${target.code}) como FILIAL por ₵${fa.currentBid} — valor transferido pro caixa da filial (+35% dividendos e pacto de não-agressão)!`
      );
      pushLeagueNews(
        career,
        `🏛️ T${career.seasonNumber}: ${buyer.code} comprou a falida ${target.code} por ₵${fa.currentBid} (capital injetado na filial)!`
      );
      fa.finished = true;
      return;
    }
  }

  // Nobody bought the failed franchise -> 1 of the 10 Backup Aliens steps in with Tier-scaled capital!
  const rng = nextRng(career);
  const availableBackups = BACKUP_ALIENS.filter((b) => !career.usedBackupAlienIds.includes(b.id));
  const newAlien = availableBackups.length > 0 ? rng.pick(availableBackups) : rng.pick(BACKUP_ALIENS);
  if (!career.usedBackupAlienIds.includes(newAlien.id)) {
    career.usedBackupAlienIds.push(newAlien.id);
  }
  const oldAlienName = career.aliens[target.ownerAlienId]?.name ?? 'Ex-Dono';
  const tierInjection =
    BALANCE_CONFIG.ai.bankruptcyInjectionByLevel[target.level] ?? BALANCE_CONFIG.ai.bankruptcyNewOwnerCash;
  target.ownerAlienId = newAlien.id;
  target.cash = Math.max(target.cash, 0) + tierInjection;
  target.ownerHistory.push(
    `T${career.seasonNumber}: ${oldAlienName} faliu; ${newAlien.name} assumiu com aporte de ₵${tierInjection}!`
  );
  fa.log.push(
    `👽 Sem compradores! O magnata reserva ${newAlien.name} assumiu a ${target.hudName} (${target.code}) injetando ₵${tierInjection.toLocaleString('pt-BR')}!`
  );
  pushLeagueNews(
    career,
    `💼 T${career.seasonNumber}: ${newAlien.name} assumiu a falida ${target.code} injetando ₵${tierInjection.toLocaleString('pt-BR')}!`
  );
  fa.finished = true;
}

function runAiFranchiseAuctionResponse(career: CareerState): void {
  const fa = career.franchiseAuction;
  if (!fa || fa.finished) return;
  const rng = nextRng(career);
  const nextBid = fa.highestBidderTeamId
    ? fa.currentBid + BALANCE_CONFIG.franchiseBuyout.bidIncrement
    : fa.currentBid;

  // Eligible rich AI teams that don't already own a satellite and aren't the bankrupt target itself
  const eligible = career.teams.filter(
    (t) =>
      !t.isPlayer &&
      t.teamId !== fa.targetTeamId &&
      !t.parentTeamId &&
      t.teamId !== fa.highestBidderTeamId &&
      !career.teams.some((sub) => sub.parentTeamId === t.teamId) &&
      t.cash >= nextBid + 4200
  );

  let anyBid = false;
  for (const rival of rng.shuffle([...eligible])) {
    const maxWilling = Math.min(rival.cash - 3600, BALANCE_CONFIG.franchiseBuyout.baseStartingBid + 4500);
    if (maxWilling >= nextBid) {
      fa.currentBid = nextBid;
      fa.highestBidderTeamId = rival.teamId;
      fa.log.push(`📢 ${rival.code} deu lance de ₵${nextBid} pela franquia ${fa.targetTeamCode}!`);
      anyBid = true;
      break;
    }
  }

  if (!anyBid && fa.highestBidderTeamId) {
    settleFranchiseAuction(career);
  }
}

export function placeFranchiseAuctionBid(career: CareerState): CareerState {
  const next = cloneCareer(career);
  const fa = next.franchiseAuction;
  if (!fa || fa.finished || fa.playerPassed) return next;
  const player = getPlayerTeam(next);
  // Holding rule: max +1 satellite team!
  if (next.teams.some((t) => t.parentTeamId === player.teamId)) return next;
  const bidAmount = fa.highestBidderTeamId
    ? fa.currentBid + BALANCE_CONFIG.franchiseBuyout.bidIncrement
    : fa.currentBid;
  if (player.cash < bidAmount) return next;

  fa.currentBid = bidAmount;
  fa.highestBidderTeamId = player.teamId;
  fa.log.push(`🙋 VOCÊ (${player.code}) deu lance de ₵${bidAmount} para adquirir ${fa.targetTeamCode}!`);
  runAiFranchiseAuctionResponse(next);
  return next;
}

export function passFranchiseAuction(career: CareerState): CareerState {
  const next = cloneCareer(career);
  const fa = next.franchiseAuction;
  if (!fa || fa.finished) return next;
  fa.playerPassed = true;
  fa.log.push('⏭ Você passou o leilão de franquia. Verificando interesse rival...');
  let guard = 0;
  while (!fa.finished && guard < 12) {
    const prevBid = fa.currentBid;
    const prevHolder = fa.highestBidderTeamId;
    runAiFranchiseAuctionResponse(next);
    if (!fa.finished && fa.currentBid === prevBid && fa.highestBidderTeamId === prevHolder) {
      settleFranchiseAuction(next);
      break;
    }
    guard++;
  }
  return next;
}

// ============================================================================
// AI RIVAL MANAGEMENT (OPENING, BETWEEN RACES, OFFSEASON & BANKRUPTCY)
// ============================================================================

function awardMechanicRebuildXp(career: CareerState, mechHuman: WorldHumanRecord | null): void {
  if (!mechHuman || !mechHuman.alive) return;
  mechHuman.mecanica = clamp(mechHuman.mecanica + BALANCE_CONFIG.mechanics.xpPerRebuildBonus, 0, 100);
  mechHuman.rebuildsCompleted = (mechHuman.rebuildsCompleted ?? 0) + 1;
  mechHuman.pp = computeHumanPP(mechHuman.profile.skills, mechHuman.mecanica);
  if (
    mechHuman.mecanica >= BALANCE_CONFIG.economy.titles.mechanicSkillMin ||
    mechHuman.rebuildsCompleted >= BALANCE_CONFIG.economy.titles.mechanicRebuildsMin
  ) {
    queueCareerTitleIfEligible(
      career,
      mechHuman,
      'mechanic',
      mechHuman.mecanica >= BALANCE_CONFIG.economy.titles.mechanicSkillMin
        ? `Alcançou Mecânica ${mechHuman.mecanica} (Mestre da Oficina!)`
        : `Reconstruiu ${mechHuman.rebuildsCompleted} carros destruídos!`,
      nextRng(career)
    );
  }
}

/**
 * SCORE-BASED DYNAMIC AI BUDGET PLANNER (10 Unique Doctrines — Zero artificial 1 HQ / 2 upgrades cap!)
 * Runs BOTH in Offseason (full market + garage + HQ) AND between races during the season (garage + HQ only, same rules as Player!).
 * Keeps spending discretionary budget above `doctrine.cashFloor` on the highest-ROI / highest-appeal actions!
 */
function runAiBudgetPlanner(
  career: CareerState,
  team: CareerTeamState,
  mode: 'offseason' | 'mid_season'
): void {
  const doctrine = getEffectiveTeamDoctrine(career, team);
  if (!team.facilities) {
    team.facilities = { training: 0, marketing: 0, aesthetics: 0, giftshop: 0 };
  }

  const maxActions = mode === 'offseason' ? 24 : 5;
  const isOpeningSeason = career.seasonNumber === 1 && career.races.every((r) => r.status === 'pending');

  for (let step = 0; step < maxActions; step++) {
    const budget = team.cash - doctrine.cashFloor;
    if (budget < 350) break;

    const mech = getTeamChiefMechanic(career, team.teamId);
    const living = getTeamHumans(career, team.teamId, true);
    const slotCap = getTeamHumanSlotLimit(team);
    const hasReserve = living.some((h) => h.role === 'reserve');
    const mechCount = mech.dedicatedMechanics.length;

    type PlannedAction = { score: number; run: () => boolean };
    const candidates: PlannedAction[] = [];

    // 1. CAR UPGRADES (immediate track performance, mostly zero recurring upkeep!)
    if (mech.canInstallUpgrades && team.cars.length > 0) {
      for (const car of team.cars) {
        if (car.needsRebuild) continue;
        for (let idx = 0; idx < doctrine.upgradeOrder.length; idx++) {
          const uKey = doctrine.upgradeOrder[idx];
          const spec = BALANCE_CONFIG.upgrades[uKey];
          if (isOpeningSeason && !spec.availableAtOpening) continue;
          const curLvl = car.upgrades[uKey] ?? 0;
          if (curLvl >= spec.maxLevel) continue;
          if (uKey === 'engine' && !canFitEngine(car.modelId, curLvl + 1, car.engineOverrides)) continue;
          const reqTier = spec.tierRequiredByLevel[curLvl] ?? 1;
          if (mech.tier < reqTier) continue;
          const cost = spec.costs[curLvl];
          if (cost > budget) continue;

          // Higher appeal for earlier preferred upgrades and lower levels (balanced car build)
          const prefMult = 1.18 - idx * 0.05;
          const lvlMult = curLvl === 0 ? 1.12 : curLvl === 1 ? 1.0 : 0.92;
          const baseScore = 88 * prefMult * lvlMult;
          candidates.push({
            score: baseScore * doctrine.weights.carUpgrade,
            run: () => {
              team.cash -= cost;
              car.upgrades[uKey] = curLvl + 1;
              if (spec.maxHpPerLevel) {
                car.maxHp += spec.maxHpPerLevel;
                car.currentHp = Math.min(car.maxHp, car.currentHp + spec.maxHpPerLevel);
              }
              pushLeagueNews(
                career,
                `⚙️ T${career.seasonNumber}: ${team.code} instalou ${spec.name} Nv ${curLvl + 1} no ${car.label}.`
              );
              return true;
            },
          });
        }
      }
    }

    // 2. EXTRA HQ FACILITIES (real ROI awareness: Gift Shop checks Fame profitability, Marketing checks Fame < 95, Training checks Reserve/Nv3!)
    const facKeys: FacilityKey[] = ['giftshop', 'marketing', 'aesthetics', 'training'];
    for (const fKey of facKeys) {
      const curLvl = team.facilities[fKey] ?? 0;
      if (curLvl >= 3) continue;
      const spec = BALANCE_CONFIG.facilities[fKey];
      const cost = (spec.costs as readonly number[])[curLvl] ?? 999999;
      if (cost > budget) continue;

      let baseScore = 0;
      if (fKey === 'giftshop') {
        const nextInc = BALANCE_CONFIG.facilities.giftshop.incomePerFame[curLvl + 1] * team.fame;
        const curInc = BALANCE_CONFIG.facilities.giftshop.incomePerFame[curLvl] * team.fame;
        const nextUpk = BALANCE_CONFIG.facilities.giftshop.upkeepPerRace[curLvl + 1];
        const curUpk = BALANCE_CONFIG.facilities.giftshop.upkeepPerRace[curLvl];
        const netGainPerRace = nextInc - curInc - (nextUpk - curUpk);
        // Only build Gift Shop if it ACTUALLY generates net positive profit per race!
        if (netGainPerRace >= 40) {
          baseScore = 62 + Math.min(40, netGainPerRace * 0.12);
        }
      } else if (fKey === 'marketing') {
        // Huge value while climbing Fame (<85) or shielding losses; still solid at high Fame if rich
        baseScore = team.fame < 75 ? 84 : team.fame < 94 ? 68 : 42;
      } else if (fKey === 'aesthetics') {
        // Shines much brighter with 2 cars & high cash!
        baseScore = (team.cars.length >= 2 ? 72 : 52) - curLvl * 4;
      } else if (fKey === 'training') {
        // Valuable if we have a Reserve to train OR enough cash to push toward Lv 3 (+1 XP for starters!)
        if (hasReserve) {
          baseScore = 76 + (curLvl === 2 ? 12 : 0);
        } else if (budget >= cost + 5500 || curLvl === 2) {
          baseScore = 64 + (curLvl === 2 ? 18 : 0);
        } else {
          baseScore = 30;
        }
      }

      if (baseScore > 0) {
        candidates.push({
          score: baseScore * getDoctrineFacilityWeight(doctrine, fKey),
          run: () => {
            team.cash -= cost;
            team.facilities[fKey] = (curLvl + 1) as 0 | 1 | 2 | 3;
            pushLeagueNews(
              career,
              `🏛️ T${career.seasonNumber}: ${team.code} construiu ${spec.name} Nv ${curLvl + 1} na Sede!`
            );
            return true;
          },
        });
      }
    }

    // 3. UNLOCK 2ND CAR SLOT (if affordable + enough headroom to buy a 2nd car!)
    //    Also: if a 1-car contender already has >=9 car upgrades, Fame>=45 & is halfway there, save cash for 1-2 races to unlock 2nd slot!
    const firstCarUpgs = team.cars[0] ? Object.values(team.cars[0].upgrades).reduce((a, b) => a + b, 0) : 0;
    const secondSlotTotalNeed = BALANCE_CONFIG.cars.secondSlotUnlockCost + 1800;
    const savingForSecondSlot =
      team.carSlots < 2 &&
      team.fame >= 45 &&
      firstCarUpgs >= 9 &&
      budget >= 4200 &&
      budget < secondSlotTotalNeed;

    if (team.carSlots < 2 && budget >= secondSlotTotalNeed) {
      candidates.push({
        score: 145 * doctrine.weights.secondSlot,
        run: () => {
          team.cash -= BALANCE_CONFIG.cars.secondSlotUnlockCost;
          team.carSlots = 2;
          pushLeagueNews(
            career,
            `🏗️ T${career.seasonNumber}: ${team.hudName} (${team.code}) expandiu a garagem para 2 carros!`
          );
          return true;
        },
      });
    }
    if (savingForSecondSlot) {
      // Pause discretionary spending briefly so 1-car rising powers like ORN/KFK/SOP actually reach 2 cars!
      break;
    }

    // 4. BUY 2ND CAR if slot unlocked & empty (allowed anytime just like Player!)
    if (team.cars.length < team.carSlots) {
      const teamDef = TEAMS.find((t) => t.id === team.teamId);
      const prefArchs: CarArchetypeId[] = teamDef ? [...teamDef.defaultCars, 'showcar', 'tank', 'standard'] : ['standard'];
      const desired = prefArchs[team.cars.length] ?? 'standard';
      const price = BALANCE_CONFIG.cars.basePrices[desired];
      if (price <= budget) {
        candidates.push({
          score: 105 * doctrine.weights.secondSlot,
          run: () => {
            team.cash -= price;
            team.cars.push(createGarageCar(career, team.teamId, desired));
            optimizeAiRoster(career, team, false);
            return true;
          },
        });
      }
    }

    // 5. HOUSING UPGRADE (only up to doctrine's maxHousingTarget & when beds are genuinely useful!)
    if (team.housingLevel < doctrine.maxHousingTarget) {
      const nextH = BALANCE_CONFIG.housing.find((h) => h.level === team.housingLevel + 1);
      const wantsBeds =
        living.length >= slotCap ||
        (team.carSlots >= 2 && slotCap < 4) ||
        (team.housingLevel === 2 && budget >= (nextH?.upgradeCost ?? 99999) + 5500);
      if (nextH && wantsBeds && nextH.upgradeCost <= budget) {
        const baseScore = living.length >= slotCap ? 85 : 58;
        candidates.push({
          score: baseScore * doctrine.weights.housing,
          run: () => {
            team.cash -= nextH.upgradeCost;
            team.housingLevel = nextH.level;
            pushLeagueNews(
              career,
              `🏠 T${career.seasonNumber}: ${team.code} expandiu o Alojamento para ${nextH.name} (Nv ${nextH.level})!`
            );
            return true;
          },
        });
      }
    }

    // 6. OFFSEASON-ONLY MARKET ACTIONS (NO mid-season external human buying — 100% same rule as Player!)
    if (mode === 'offseason') {
      const availMarket = career.marketListings
        .filter((l) => !l.sold && !l.isAuction)
        .map((l) => ({ listing: l, human: career.worldHumans[l.humanId] }))
        .filter((x) => x.human && x.human.alive && x.listing.basePrice <= budget);

      // 6A. HUNT BETTER MECHANIC OR 2ND MECHANIC (breaks Tier 2 bottleneck & cuts repair/tradeoff penalties!)
      const wantsBetterChief = !mech.canInstallUpgrades || mech.skill < 62;
      const wantsSecondMech = mechCount === 1 && living.length < slotCap && budget >= 3500;
      if ((wantsBetterChief || wantsSecondMech) && availMarket.length > 0) {
        const bestMechCand = [...availMarket]
          .filter((x) =>
            !mech.canInstallUpgrades
              ? true
              : wantsBetterChief
                ? x.human.mecanica >= mech.skill + 12
                : x.human.mecanica >= 35
          )
          .sort((a, b) => b.human.mecanica - a.human.mecanica)[0];

        if (bestMechCand && (living.length < slotCap || !mech.canInstallUpgrades || living.some((h) => h.role === 'reserve'))) {
          const baseScore = !mech.canInstallUpgrades ? 160 : wantsBetterChief ? 78 : 54;
          candidates.push({
            score: baseScore * doctrine.weights.mechanicHunt,
            run: () => {
              if (living.length >= slotCap) {
                const weakRes = living.filter((h) => h.role === 'reserve').sort((a, b) => a.pp - b.pp)[0];
                if (!weakRes) return false;
                releaseAiHumanToMarket(career, team, weakRes);
              }
              team.cash -= bestMechCand.listing.basePrice;
              bestMechCand.listing.sold = true;
              bestMechCand.listing.boughtByTeamId = team.teamId;
              bindHumanToTeam(bestMechCand.human, team, 'mechanic', null);
              applyTransferFameOnBuy(career, team, bestMechCand.human);
              bestMechCand.human.history.push(
                `T${career.seasonNumber}: Contratado como Mecânico pela ${team.code} por ₵${bestMechCand.listing.basePrice}.`
              );
              pushLeagueNews(
                career,
                `🔧 T${career.seasonNumber}: ${team.code} contratou o mecânico ${bestMechCand.human.profile.name} (MEC ${bestMechCand.human.mecanica})!`
              );
              return true;
            },
          });
        }
      }

      // 6B. STARTER UPGRADE SWAP (respecting doctrine.pilotChurnMinDeltaPP!)
      const curDrivers = living
        .filter((h) => h.role === 'driver' && h.assignedCarId)
        .sort((a, b) => a.pp - b.pp);
      const worstDriver = curDrivers[0];
      if (worstDriver && availMarket.length > 0) {
        const bestSwap = [...availMarket]
          .filter((x) => x.human.pp >= worstDriver.pp + doctrine.pilotChurnMinDeltaPP)
          .sort((a, b) => b.human.pp - a.human.pp)[0];
        if (bestSwap) {
          const ppGain = bestSwap.human.pp - worstDriver.pp;
          const baseScore = 60 + Math.min(45, ppGain * 2.5);
          candidates.push({
            score: baseScore * doctrine.weights.pilotSwap,
            run: () => {
              const targetCarId = worstDriver.assignedCarId!;
              const targetCar = team.cars.find((c) => c.id === targetCarId);
              team.cash -= bestSwap.listing.basePrice;
              bestSwap.listing.sold = true;
              bestSwap.listing.boughtByTeamId = team.teamId;
              bindHumanToTeam(bestSwap.human, team, 'driver', targetCarId);
              if (targetCar) bestSwap.human.profile.archetype = targetCar.archetype;
              applyTransferFameOnBuy(career, team, bestSwap.human);
              bestSwap.human.history.push(
                `T${career.seasonNumber}: Contratado como reforço titular da ${team.code} por ₵${bestSwap.listing.basePrice}.`
              );
              const livingAfter = getTeamHumans(career, team.teamId, true).length;
              if (livingAfter <= slotCap) {
                worstDriver.role = 'reserve';
                worstDriver.assignedCarId = null;
              } else {
                releaseAiHumanToMarket(career, team, worstDriver);
              }
              pushLeagueNews(
                career,
                `🔥 T${career.seasonNumber}: ${team.code} melhorou o cockpit com ${bestSwap.human.profile.name} (PP ${bestSwap.human.pp}, substituindo PP ${worstDriver.pp})!`
              );
              return true;
            },
          });
        }
      }

      // 6C. HIRE RESERVE DRIVER (protects Chief Mechanic from dying in emergency!)
      if (!hasReserve && living.length < slotCap && availMarket.length > 0) {
        const reservePick = [...availMarket].sort((a, b) => b.human.pp - a.human.pp)[0];
        if (reservePick && reservePick.listing.basePrice <= budget * 0.65) {
          const baseScore = (team.facilities.training ?? 0) > 0 ? 74 : 56;
          candidates.push({
            score: baseScore * doctrine.weights.reserveHire,
            run: () => {
              team.cash -= reservePick.listing.basePrice;
              reservePick.listing.sold = true;
              reservePick.listing.boughtByTeamId = team.teamId;
              bindHumanToTeam(reservePick.human, team, 'reserve', null);
              applyTransferFameOnBuy(career, team, reservePick.human);
              reservePick.human.history.push(
                `T${career.seasonNumber}: Contratado como Reserva da ${team.code} por ₵${reservePick.listing.basePrice}.`
              );
              return true;
            },
          });
        }
      }
    }

    if (candidates.length === 0) break;
    candidates.sort((a, b) => b.score - a.score);
    const best = candidates[0];
    if (best.score < 28) break;
    const executed = best.run();
    if (!executed) break;
  }
}

function applyAiPreRaceConsumables(career: CareerState, team: CareerTeamState): void {
  if (team.isPlayer) return;
  const doctrine = getEffectiveTeamDoctrine(career, team);
  const drivers = getTeamHumans(career, team.teamId, true).filter(
    (h) => (h.role === 'driver' || h.role === 'driver_mechanic') && Boolean(h.assignedCarId)
  );
  for (const d of drivers) {
    // 1. Cure Medroso if team has comfortable cash above cashFloor
    if (d.profile.temporaryTrait === 'Medroso' && !d.activeConsumables.includes('family_visit')) {
      const fam = BALANCE_CONFIG.consumables.find((c) => c.id === 'family_visit');
      if (fam && team.cash >= doctrine.cashFloor + 1800 + fam.cost) {
        team.cash -= fam.cost;
        d.activeConsumables.push(fam.id);
        d.profile.temporaryTrait = null;
        d.profile.temporaryTraitRaces = 0;
        if (fam.luckBoost) d.profile.tempLuckBoost += fam.luckBoost;
        continue;
      }
    }
    // 2. Wealthy AI teams boost their star drivers with 1 tactical consumable per race!
    if (d.activeConsumables.length === 0 && d.pp >= 52 && team.cash >= doctrine.cashFloor + 6500) {
      const car = team.cars.find((c) => c.id === d.assignedCarId);
      const wantId =
        car?.archetype === 'showcar' || doctrine.weights.aesthetics >= 1.25
          ? 'spotlight_interview'
          : car?.archetype === 'interceptor' || team.teamId === 'nkd'
            ? 'four_leaf_clover'
            : 'alien_energy';
      const spec = BALANCE_CONFIG.consumables.find((c) => c.id === wantId);
      if (spec && team.cash >= doctrine.cashFloor + 6000 + spec.cost) {
        team.cash -= spec.cost;
        d.activeConsumables.push(spec.id);
        if (spec.luckBoost) d.profile.tempLuckBoost += spec.luckBoost;
      }
    }
  }
}

function buildAiSponsorContext(career: CareerState, team: CareerTeamState): AiSponsorDecisionContext {
  const doctrine = getEffectiveTeamDoctrine(career, team);
  const living = getTeamHumans(career, team.teamId, true);
  const activeDrivers = living.filter(
    (h) => (h.role === 'driver' || h.role === 'driver_mechanic') && team.cars.some((c) => c.id === h.assignedCarId && !c.needsRebuild)
  );
  const readyCars = team.cars.filter((c) => !c.needsRebuild);
  const avgPP =
    activeDrivers.length > 0
      ? activeDrivers.reduce((s, h) => s + h.pp, 0) / activeDrivers.length
      : 28;
  const avgAttack =
    activeDrivers.length > 0
      ? activeDrivers.reduce((s, h) => s + h.profile.skills.ataque, 0) / activeDrivers.length
      : 28;
  const hasShowcarOrAesthetics =
    readyCars.some((c) => c.archetype === 'showcar' || (c.upgrades.style ?? 0) > 0) ||
    (team.facilities?.aesthetics ?? 0) > 0;
  const hasDualRoleOrLowPP = activeDrivers.some((h) => h.role === 'driver_mechanic' || h.pp <= 25);
  const hasConsumable = activeDrivers.some((h) => h.activeConsumables.length > 0);
  const minStartingHpRatio =
    readyCars.length > 0
      ? Math.min(...readyCars.map((c) => c.currentHp / Math.max(1, c.maxHp)))
      : 1.0;

  // Risk appetite derived from Doctrine (e.g., NKD/TRW/SOP/BMD aggressive vs KFK/BLS/ORN measured)
  const riskAppetite = clamp(
    0.75 + doctrine.auctionAggression * 0.45 + (team.teamId === 'nkd' || team.teamId === 'trw' ? 0.25 : 0),
    0.75,
    1.38
  );

  return {
    teamId: team.teamId,
    teamFame: team.fame,
    teamCash: team.cash,
    cashFloor: doctrine.cashFloor,
    carCount: Math.max(readyCars.length, activeDrivers.length),
    archetypes: readyCars.map((c) => c.archetype),
    avgPP,
    avgAttack,
    hasShowcarOrAesthetics,
    hasDualRoleOrLowPP,
    rationLevel: team.rationLevel,
    hasConsumable,
    minStartingHpRatio,
    riskAppetite,
    blockedBrandId: team.blockedSponsorBrandId ?? null,
    renewalBrandId: team.renewalOfferBrandId ?? null,
  };
}

function signAiSmartSponsor(career: CareerState, team: CareerTeamState, rng: SeededRng): void {
  if (team.sponsor) return;
  const spCtx = buildAiSponsorContext(career, team);
  const chosenBrand = pickBestAiSponsorBrand(spCtx);
  if (!chosenBrand) return;
  const { bonus } = getEffectiveSponsorSigningBonus(team, chosenBrand.id);
  team.cash += bonus;
  team.blockedSponsorBrandId = null;
  team.renewalOfferBrandId = null;
  const offered = drawSponsorClauses(chosenBrand.id, rng);
  team.sponsor = {
    brandId: chosenBrand.id,
    racesRemaining: chosenBrand.durationRaces,
    totalRaces: chosenBrand.durationRaces,
    offeredClauseIds: offered,
    selectedClauseId: pickBestAiSponsorClause(offered, spCtx) ?? offered[0] ?? null,
    progress: createEmptyContractProgress(),
  };
}

function refreshAiSponsorClauseSelection(career: CareerState, team: CareerTeamState): void {
  if (team.isPlayer || !team.sponsor || team.sponsor.offeredClauseIds.length === 0) return;
  const spCtx = buildAiSponsorContext(career, team);
  team.sponsor.selectedClauseId =
    pickBestAiSponsorClause(team.sponsor.offeredClauseIds, spCtx) ?? team.sponsor.offeredClauseIds[0] ?? null;
}

function ensureAiTeamPreparedForSeason(career: CareerState, team: CareerTeamState): void {
  const rng = nextRng(career);
  const doctrine = getEffectiveTeamDoctrine(career, team);
  if (!team.facilities) {
    team.facilities = { training: 0, marketing: 0, aesthetics: 0, giftshop: 0 };
  }

  // 0. Pull any emergency `driver_mechanic` back onto the Mechanic bench BEFORE shopping
  for (const h of getTeamHumans(career, team.teamId, true)) {
    if (h.role === 'driver_mechanic') {
      h.role = 'mechanic';
      h.assignedCarId = null;
    }
  }

  // 1. Offseason fresh chassis repair / rebuild ONLY if team has a mechanic (Rule Parity + +3 MEC XP!)
  const mechPre = getTeamChiefMechanic(career, team.teamId);
  const repDiscountMult = Math.max(0.4, 1 - mechPre.repairDiscount);
  for (const car of team.cars) {
    car.explosionsThisSeason = 0;
    car.hpCapRatio = 1.0;
    if (car.needsRebuild && mechPre.human) {
      const rebuildCost = Math.round(
        BALANCE_CONFIG.cars.basePrices[car.archetype] * BALANCE_CONFIG.cars.rebuildCostRatio * repDiscountMult
      );
      if (team.cash >= rebuildCost) {
        team.cash -= rebuildCost;
        car.needsRebuild = false;
        car.currentHp = car.maxHp;
        awardMechanicRebuildXp(career, mechPre.human);
      }
    } else if (!car.needsRebuild && car.currentHp < car.maxHp && mechPre.human) {
      const repCost = Math.round((car.maxHp - car.currentHp) * BALANCE_CONFIG.cars.repairCostPerHp * repDiscountMult);
      if (team.cash >= repCost) {
        team.cash -= repCost;
        car.currentHp = car.maxHp;
      }
    }
  }

  // Remove cars still needing rebuild if team couldn't afford them / lacked mechanic, unassigning any surviving ejected drivers
  const removedCarIds = new Set(team.cars.filter((c) => c.needsRebuild).map((c) => c.id));
  team.cars = team.cars.filter((c) => !c.needsRebuild);
  if (removedCarIds.size > 0) {
    for (const h of getTeamHumans(career, team.teamId, true)) {
      if (h.assignedCarId && removedCarIds.has(h.assignedCarId)) {
        h.assignedCarId = null;
        if (h.role === 'driver') h.role = 'reserve';
        else if (h.role === 'driver_mechanic') h.role = 'mechanic';
      }
    }
  }

  // 2. Ensure sponsor is signed early (smart doctrine/profile pick + loyalty/cooldown!) so signing bonus helps offseason budget!
  if (!team.sponsor) {
    signAiSmartSponsor(career, team, rng);
  }

  // 3. MANDATORY SURVIVAL: Buy cars to fill slots if possible (at least 1 car!)
  const teamDef = TEAMS.find((t) => t.id === team.teamId);
  const prefArchs: CarArchetypeId[] = teamDef ? [...teamDef.defaultCars, 'showcar', 'tank', 'standard'] : ['standard'];
  while (team.cars.length < team.carSlots) {
    const desired = prefArchs[team.cars.length] ?? 'standard';
    const desiredPrice = BALANCE_CONFIG.cars.basePrices[desired];
    const chosen: CarArchetypeId =
      team.cash >= desiredPrice + BALANCE_CONFIG.market.minHumanPrice
        ? desired
        : team.cash >= BALANCE_CONFIG.cars.basePrices.standard + BALANCE_CONFIG.market.minHumanPrice
          ? 'standard'
          : desired;
    const price = BALANCE_CONFIG.cars.basePrices[chosen];
    if (team.cash < price) break;
    team.cash -= price;
    team.cars.push(createGarageCar(career, team.teamId, chosen));
  }

  // 4. MECHANIC RULE PARITY: Free starter mechanic ONLY ONCE with the team's 1st car EVER!
  //    If lost later in career, AI must BUY a human from the real Market (just like Player!).
  const livingCheck = getTeamHumans(career, team.teamId, true);
  if (
    !team.receivedStarterMechanic &&
    team.cars.length > 0 &&
    !livingCheck.some((h) => h.role === 'mechanic' || h.role === 'driver_mechanic')
  ) {
    const mech = createWorldHuman(career, rng, {
      tierBias: 'mechanic',
      forcedMechanicSkill: BALANCE_CONFIG.starterMechanicSkillByLevel[team.level] ?? 22,
      teamId: team.teamId,
    });
    bindHumanToTeam(mech, team, 'mechanic', null);
    team.receivedStarterMechanic = true;
  }

  // Pre-optimize so any existing strong reserves fill open cars BEFORE shopping
  optimizeAiRoster(career, team, false);

  // 5. MANDATORY SURVIVAL: Hire drivers for ALL empty car seats!
  for (const car of team.cars) {
    const alreadyDriven = getTeamHumans(career, team.teamId, true).some((h) => h.assignedCarId === car.id);
    if (alreadyDriven) continue;

    const livingCount = getTeamHumans(career, team.teamId, true).length;
    const slotCap = getTeamHumanSlotLimit(team);
    if (livingCount >= slotCap) {
      const weakRes = getTeamHumans(career, team.teamId, true)
        .filter((h) => h.role === 'reserve')
        .sort((a, b) => a.pp - b.pp)[0];
      if (weakRes) releaseAiHumanToMarket(career, team, weakRes);
    }

    const avail = career.marketListings
      .filter((l) => !l.sold && !l.isAuction)
      .map((l) => ({ listing: l, human: career.worldHumans[l.humanId] }))
      .filter((x) => x.human && x.human.alive && x.listing.basePrice <= team.cash)
      .sort((a, b) => b.human.pp - a.human.pp);

    if (avail.length > 0) {
      const pick =
        avail.find((x) => team.cash - x.listing.basePrice >= doctrine.cashFloor) ??
        avail.find((x) => team.cash - x.listing.basePrice >= doctrine.crisisFloor) ??
        avail[avail.length - 1]; // If tight, grab a cheap vagabond to survive!
      team.cash -= pick.listing.basePrice;
      pick.listing.sold = true;
      pick.listing.boughtByTeamId = team.teamId;
      bindHumanToTeam(pick.human, team, 'driver', car.id);
      pick.human.profile.archetype = car.archetype;
      applyTransferFameOnBuy(career, team, pick.human);
      pick.human.history.push(
        `T${career.seasonNumber}: Contratado pela ${team.code} por ₵${pick.listing.basePrice}.`
      );
      pushLeagueNews(
        career,
        `✍️ T${career.seasonNumber}: ${team.code} contratou ${pick.human.profile.name} (PP ${pick.human.pp}) por ₵${pick.listing.basePrice}.`
      );
    }
  }

  // 5B. If AI lost its mechanic in a prior season and has NO mechanic yet, buy cheapest/best-MEC human from market if affordable!
  const livingNowMechCheck = getTeamHumans(career, team.teamId, true);
  if (
    team.cars.length > 0 &&
    !livingNowMechCheck.some((h) => h.role === 'mechanic' || h.role === 'driver_mechanic') &&
    livingNowMechCheck.length < getTeamHumanSlotLimit(team)
  ) {
    const mechAvail = career.marketListings
      .filter((l) => !l.sold && !l.isAuction)
      .map((l) => ({ listing: l, human: career.worldHumans[l.humanId] }))
      .filter((x) => x.human && x.human.alive && x.listing.basePrice <= team.cash)
      .sort((a, b) => b.human.mecanica - a.human.mecanica);
    const pick =
      mechAvail.find((x) => team.cash - x.listing.basePrice >= doctrine.crisisFloor) ??
      mechAvail[mechAvail.length - 1];
    if (pick) {
      team.cash -= pick.listing.basePrice;
      pick.listing.sold = true;
      pick.listing.boughtByTeamId = team.teamId;
      bindHumanToTeam(pick.human, team, 'mechanic', null);
      applyTransferFameOnBuy(career, team, pick.human);
      pick.human.history.push(
        `T${career.seasonNumber}: Contratado como novo Mecânico pela ${team.code} por ₵${pick.listing.basePrice}.`
      );
    }
  }

  // 6. RUN FULL SCORE-BASED DOCTRINAL BUDGET PLANNER (spends surplus above cashFloor cleanly!)
  runAiBudgetPlanner(career, team, 'offseason');

  // 7. Final roster optimization (allowing emergency driver_mechanic ONLY if a seat is still genuinely empty!)
  optimizeAiRoster(career, team, true);
  applyAiPreRaceConsumables(career, team);

  // 8. Doctrinal Rations + Crisis Downsizing
  const teamLivingAfterOpt = getTeamHumans(career, team.teamId, true);
  const maxMalnutrition = teamLivingAfterOpt.reduce((m, h) => Math.max(m, h.malnutritionStage ?? 0), 0);
  if (team.cash >= doctrine.preferPremiumCash) {
    team.rationLevel = 'premium';
  } else if (team.cash < doctrine.crisisFloor && maxMalnutrition < 2) {
    team.rationLevel = 'cheap';
  } else if (team.cash < -1000) {
    team.rationLevel = 'cheap';
  } else {
    team.rationLevel = 'standard';
  }

  // AI Crisis Downsizing: if tight on cash & paying heavy facility upkeep, demolish 1 facility (20% upfront fee)
  if (team.cash < doctrine.crisisFloor) {
    const facDemoOrder: FacilityKey[] = ['training', 'aesthetics', 'marketing', 'giftshop'];
    for (const fKey of facDemoOrder) {
      const curLvl = team.facilities[fKey] ?? 0;
      if (curLvl <= 0) continue;
      const fee = getFacilityDowngradeCost(fKey, curLvl);
      if (team.cash >= fee + 250) {
        team.cash -= fee;
        team.facilities[fKey] = (curLvl - 1) as 0 | 1 | 2 | 3;
        pushLeagueNews(
          career,
          `🧨 T${career.seasonNumber}: ${team.code} em crise demoliu ${BALANCE_CONFIG.facilities[fKey].name} para Nv ${curLvl - 1}!`
        );
        break;
      }
    }
  }

  // 9. Re-pick best Roguelike Sponsor Clause AFTER final lineup, rations & consumables are locked!
  refreshAiSponsorClauseSelection(career, team);
}

function handleAiBankruptcyIfNeeded(career: CareerState, team: CareerTeamState, logs: string[]): void {
  const usableCars = team.cars.filter((c) => !c.needsRebuild);
  const assignedDrivers = getTeamHumans(career, team.teamId, true).filter(
    (h) => (h.role === 'driver' || h.role === 'driver_mechanic') && h.assignedCarId
  );
  const deeplyInDebt = team.cash <= BALANCE_CONFIG.economy.aiBankruptcyDebtLimit;
  if (usableCars.length > 0 && assignedDrivers.length > 0 && !deeplyInDebt) return;

  // Bankrupt rival -> Oust old owner, appoint 1 of the 10 Backup Aliens with Tier-scaled capital!
  const rng = nextRng(career);
  const availableBackups = BACKUP_ALIENS.filter((b) => !career.usedBackupAlienIds.includes(b.id));
  const newAlien = availableBackups.length > 0 ? rng.pick(availableBackups) : rng.pick(BACKUP_ALIENS);
  if (!career.usedBackupAlienIds.includes(newAlien.id)) {
    career.usedBackupAlienIds.push(newAlien.id);
  }
  const oldAlienName = career.aliens[team.ownerAlienId]?.name ?? 'Ex-Dono';
  const tierInjection =
    BALANCE_CONFIG.ai.bankruptcyInjectionByLevel[team.level] ?? BALANCE_CONFIG.ai.bankruptcyNewOwnerCash;
  team.ownerAlienId = newAlien.id;
  team.cash = Math.max(team.cash, 0) + tierInjection;
  const reasonTag = deeplyInDebt ? 'foi levado pelos agiotas por dívida' : 'faliu';
  team.ownerHistory.push(
    `T${career.seasonNumber}: ${oldAlienName} ${reasonTag}; ${newAlien.name} assumiu com aporte de ₵${tierInjection}!`
  );
  logs.push(
    `💼 FALÊNCIA RIVAL: ${oldAlienName} ${reasonTag} na ${team.hudName} (${team.code}) — ${newAlien.name} assumiu injetando ₵${tierInjection}!`
  );
  pushLeagueNews(
    career,
    `💼 T${career.seasonNumber}: ${oldAlienName} ${reasonTag} na ${team.code} — novo magnata ${newAlien.name} injetou ₵${tierInjection}!`
  );

  // Emergency garage + vagabond driver so the classic franchise stays alive
  if (team.cars.length === 0) {
    team.cash -= BALANCE_CONFIG.cars.basePrices.standard;
    team.cars.push(createGarageCar(career, team.teamId, 'standard'));
  } else {
    team.cars[0].needsRebuild = false;
    team.cars[0].hpCapRatio = 1.0;
    team.cars[0].currentHp = team.cars[0].maxHp;
  }
  if (assignedDrivers.length === 0) {
    const emergency = createWorldHuman(career, rng, { tierBias: 'vagabond', teamId: team.teamId });
    bindHumanToTeam(emergency, team, 'driver', team.cars[0].id);
    emergency.profile.archetype = team.cars[0].archetype;
    emergency.history.push(
      `T${career.seasonNumber}: Contratado na emergência pelo novo dono ${newAlien.name} (${team.code}).`
    );
  }
}

export function canPlayerStartSeason(career: CareerState): { ok: boolean; reason: string | null } {
  const player = getPlayerTeam(career);
  if (career.auction && !career.auction.finished) {
    return { ok: false, reason: 'Finalize ou pule as fases do Leilão antes de iniciar.' };
  }
  if (player.cash <= BALANCE_CONFIG.economy.bankruptcyDebtLimit) {
    return {
      ok: false,
      reason: `DÍVIDA CRÍTICA COM A MÁFIA (≤ -₵${Math.abs(BALANCE_CONFIG.economy.bankruptcyDebtLimit).toLocaleString('pt-BR')})! Venda pilotos/carros para ficar acima desse limite ou Don Kragg-404 virá te buscar!`,
    };
  }
  const usableCars = player.cars.filter((c) => !c.needsRebuild);
  if (usableCars.length === 0) {
    return { ok: false, reason: 'Você precisa de pelo menos 1 carro pronto na garagem.' };
  }
  const readyDrivers = getTeamHumans(career, player.teamId, true).filter(
    (h) => (h.role === 'driver' || h.role === 'driver_mechanic') && usableCars.some((c) => c.id === h.assignedCarId)
  );
  if (readyDrivers.length === 0) {
    return { ok: false, reason: 'Aloque pelo menos 1 humano vivo (piloto ou mecânico) em um carro pronto.' };
  }
  return { ok: true, reason: null };
}

export function getPlayerIrreversibleGameOverReason(career: CareerState): GameOverReason | null {
  const player = getPlayerTeam(career);
  const living = getTeamHumans(career, player.teamId, true);
  const usableCars = player.cars.filter((c) => !c.needsRebuild);

  // Estimate max liquid cash if player liquidated ALL cars & humans
  const sellableCarsCash = player.cars.reduce(
    (acc, c) => acc + Math.round(BALANCE_CONFIG.cars.basePrices[c.archetype] * BALANCE_CONFIG.cars.carSellMultiplier),
    0
  );
  const sellableHumansCash = living.reduce((acc, h) => acc + calculateHumanSellPrice(h, player.housingLevel), 0);
  const maxCash = player.cash + sellableCarsCash + sellableHumansCash;

  // 1. Alien Mafia Loan Shark Foreclosure!
  // If even liquidating surplus assets cannot lift debt above -₵10.000 (while keeping at least 1 car + 1 human)
  const cheapestMarketHuman = Math.min(
    BALANCE_CONFIG.market.minHumanPrice,
    ...career.marketListings.filter((l) => !l.sold).map((l) => l.basePrice)
  );
  const needHumanCost = living.length > 0 ? 0 : cheapestMarketHuman;
  const cheapestCarNeed =
    usableCars.length > 0
      ? 0
      : player.cars.length > 0
        ? Math.min(
            ...player.cars.map((c) =>
              Math.round(BALANCE_CONFIG.cars.basePrices[c.archetype] * BALANCE_CONFIG.cars.rebuildCostRatio)
            )
          )
        : BALANCE_CONFIG.cars.basePrices.standard;

  if (player.cash <= BALANCE_CONFIG.economy.bankruptcyDebtLimit) {
    // Check if player could survive above debt limit even selling everything except 1 cheap human + 1 standard car
    const minKeepAssetValue =
      (living.length > 0 ? Math.min(...living.map((h) => calculateHumanSellPrice(h, player.housingLevel))) : 0) +
      (player.cars.length > 0
        ? Math.min(...player.cars.map((c) => Math.round(BALANCE_CONFIG.cars.basePrices[c.archetype] * BALANCE_CONFIG.cars.carSellMultiplier)))
        : 0);
    if (maxCash - minKeepAssetValue <= BALANCE_CONFIG.economy.bankruptcyDebtLimit) {
      return 'mafia_debt';
    }
  }

  if (living.length > 0 && usableCars.length > 0) return null;
  if (maxCash < needHumanCost + cheapestCarNeed) {
    return player.cash <= BALANCE_CONFIG.economy.mafiaDangerThreshold ? 'mafia_debt' : 'no_assets';
  }
  return null;
}

export function checkPlayerIrreversibleGameOver(career: CareerState): boolean {
  return getPlayerIrreversibleGameOverReason(career) !== null;
}

export function surrenderToMafiaDebt(career: CareerState): CareerState {
  const next = cloneCareer(career);
  next.phase = 'game_over';
  next.gameOverReason = 'mafia_debt';
  return next;
}

export function finalizeSetupAndStartSeason(career: CareerState): CareerState {
  const next = cloneCareer(career);

  // Auto-finish auction if somehow still open
  if (next.auction && !next.auction.finished) {
    const skipped = skipEntireAuction(next);
    Object.assign(next, skipped);
  }
  if (next.franchiseAuction && !next.franchiseAuction.finished) {
    const settled = passFranchiseAuction(next);
    Object.assign(next, settled);
  }

  // Check if player is totally bankrupt or caught by Mafia Loan Sharks
  const check = canPlayerStartSeason(next);
  if (!check.ok) {
    const goReason = getPlayerIrreversibleGameOverReason(next);
    if (goReason) {
      next.phase = 'game_over';
      next.gameOverReason = goReason;
      return next;
    }
    return next;
  }

  // Let all 9 AI teams finish shopping from the same scarce market pool!
  const bankruptcyLogs: string[] = [];
  for (const team of next.teams) {
    if (team.isPlayer) continue;
    ensureAiTeamPreparedForSeason(next, team);
    handleAiBankruptcyIfNeeded(next, team, bankruptcyLogs);
  }
  if (next.lastOffseasonLog && bankruptcyLogs.length > 0) {
    next.lastOffseasonLog.bankruptcies.push(...bankruptcyLogs);
  }

  // Reset season counters for fresh season
  for (const t of next.teams) {
    t.seasonPoints = 0;
    t.seasonWins = 0;
    t.seasonPodiums = 0;
    t.seasonKills = 0;
    t.seasonAudience = 0;
    t.seasonDriversLost = 0;
  }
  for (const h of Object.values(next.worldHumans)) {
    h.roleLockedUntilNextRace = false;
    h.seasonPoints = 0;
    h.seasonRaces = 0;
    h.seasonWins = 0;
    h.seasonPodiums = 0;
    h.seasonKills = 0;
    h.seasonFamousKills = 0;
    h.seasonAudience = 0;
    h.seasonNearDeaths = 0;
    h.seasonLuckySaves = 0;
    h.seasonShowmanCount = 0;
  }

  next.currentRaceIndex = 0;
  next.seasonCompleted = false;
  next.seasonEndReason = null;
  next.races = buildSeasonSchedule(next);
  next.marketListings = [];
  next.auction = null;
  next.franchiseAuction = null;
  next.lastPostRaceReport = null;

  // Draw 3 Roguelike clauses for Stage 1 if player has a sponsor
  const player = getPlayerTeam(next);
  if (player.sponsor && player.sponsor.offeredClauseIds.length === 0) {
    const rng = nextRng(next);
    const offered = drawSponsorClauses(player.sponsor.brandId, rng);
    player.sponsor.offeredClauseIds = offered;
    player.sponsor.selectedClauseId = offered[0] ?? null;
  }

  next.phase = 'pre_race';
  return next;
}

// ============================================================================
// BUILDING RACE CONFIG & APPLYING RACE RESULTS
// ============================================================================

export function buildCareerRaceConfig(career: CareerState): RaceConfig | null {
  if (career.seasonCompleted || career.currentRaceIndex >= career.races.length) return null;
  const raceMeta = career.races[career.currentRaceIndex];

  const drivers: DriverProfile[] = [];
  const carOverrides: Record<string, RacerCarOverride> = {};

  for (const team of career.teams) {
    const mech = getTeamChiefMechanic(career, team.teamId);
    const teamHumans = getTeamHumans(career, team.teamId, true);

    for (const h of teamHumans) {
      if (h.role !== 'driver' && h.role !== 'driver_mechanic') continue;
      const car = team.cars.find((c) => c.id === h.assignedCarId && !c.needsRebuild);
      if (!car) continue;

      const malPen =
        h.malnutritionStage >= 3
          ? BALANCE_CONFIG.malnutrition.stage3SkillPenalty
          : h.malnutritionStage === 2
            ? BALANCE_CONFIG.malnutrition.stage2SkillPenalty
            : h.malnutritionStage === 1
              ? BALANCE_CONFIG.malnutrition.stage1SkillPenalty
              : 0;
      const raceSkills = { ...h.profile.skills };
      // Title 2.0 on-track mechanical bonuses!
      const titleCat = h.earnedTitleCategory ?? null;
      if (titleCat === 'killer') {
        raceSkills.ataque = clamp(raceSkills.ataque + 4, 0, 100);
      } else if (titleCat === 'survivor') {
        raceSkills.sobrevivencia = clamp(raceSkills.sobrevivencia + 4, 0, 100);
      } else if (titleCat === 'chaos') {
        raceSkills.sorte = clamp(raceSkills.sorte + 2, 0, 100);
      }
      if (malPen > 0) {
        raceSkills.velocidade = clamp(raceSkills.velocidade - malPen, 3, 100);
        raceSkills.curvas = clamp(raceSkills.curvas - malPen, 3, 100);
        raceSkills.precisao = clamp(raceSkills.precisao - malPen, 3, 100);
        raceSkills.estamina = clamp(raceSkills.estamina - malPen, 3, 100);
        if (h.malnutritionStage >= 2) {
          raceSkills.sobrevivencia = clamp(raceSkills.sobrevivencia - malPen, 3, 100);
        }
      }

      const profile: DriverProfile = {
        ...h.profile,
        teamId: team.teamId,
        teamCode: team.code,
        teamName: team.hudName,
        primaryColor: team.primaryColor,
        accentColor: team.accentColor,
        archetype: car.archetype,
        carModelId: car.modelId,
        engineOverrides: car.engineOverrides,
        carUpgrades: { ...car.upgrades },
        skills: raceSkills,
        perks: [...h.profile.perks],
      };

      const { override } = computeCarOverride(car, mech.skill, team, h, mech.extraTradeoffBonus);
      drivers.push(profile);
      carOverrides[h.id] = override;
    }
  }

  if (drivers.length < 2) return null;

  const alliedTeamPairs: Array<[string, string]> = [];
  for (const team of career.teams) {
    if (team.parentTeamId) {
      alliedTeamPairs.push([team.parentTeamId, team.teamId]);
    }
  }

  return {
    seed: raceMeta.raceSeed,
    gridSize: drivers.length,
    totalLaps: raceMeta.laps,
    trackId: raceMeta.trackId,
    customDrivers: drivers,
    carOverrides,
    alliedTeamPairs,
  };
}

function getTitlePrestigeRank(cat: TitleCategory | null | undefined): number {
  if (cat === 'legend') return 3;
  if (cat === 'champion') return 2;
  if (cat) return 1;
  return 0;
}

function queueCareerTitleIfEligible(
  career: CareerState,
  human: WorldHumanRecord,
  category: TitleCategory,
  reason: string,
  rng: SeededRng
): void {
  if (!human.alive) return;
  const curRank = getTitlePrestigeRank(human.earnedTitleCategory ?? (human.profile.earnedTitle ? 'survivor' : null));
  const newRank = getTitlePrestigeRank(category);
  // Allow first-ever title OR promotion to a higher prestige tier (Champion or 10x Legend!)
  const isPromotion = Boolean(human.profile.earnedTitle);
  if (isPromotion && newRank <= curRank) return;

  const existingPending = career.pendingTitleChoices.find((p) => p.driverId === human.id);
  if (existingPending) {
    if (getTitlePrestigeRank(existingPending.category) >= newRank) return;
    career.pendingTitleChoices = career.pendingTitleChoices.filter((p) => p.driverId !== human.id);
  }

  const available = EARNED_TITLES_CATALOG[category].filter((t) => !career.usedTitles.includes(t));
  if (available.length === 0) return;

  const options = rng.shuffle([...available]).slice(0, Math.min(5, available.length));
  career.pendingTitleChoices.push({
    driverId: human.id,
    driverName: human.profile.name,
    teamCode: human.profile.teamCode,
    primaryColor: human.profile.primaryColor,
    category,
    categoryLabel: TITLE_CATEGORY_LABELS[category],
    reason,
    options,
    isPromotion,
    existingTitle: human.profile.earnedTitle,
  });
}

export function assignCareerEarnedTitle(career: CareerState, humanId: string, rawTitle: string): CareerState {
  const next = cloneCareer(career);
  const human = next.worldHumans[humanId];
  if (!human) return next;
  const pending = next.pendingTitleChoices.find((p) => p.driverId === humanId);
  const category: TitleCategory = pending?.category ?? human.earnedTitleCategory ?? 'champion';

  // Special sentinel: keep beloved existing nickname on promotion while still granting Crown + Fame Floor!
  if (rawTitle === '__KEEP_EXISTING__' && human.profile.earnedTitle) {
    human.earnedTitleCategory = category;
    const floor = getHumanFameFloor(human);
    human.profile.skills.fama = Math.max(human.profile.skills.fama, floor);
    human.history.push(
      `👑 T${next.seasonNumber}: Recebeu status de ${TITLE_CATEGORY_LABELS[category]} (mantendo apelido "${human.profile.earnedTitle}", Piso de Fama ${floor})!`
    );
    next.pendingTitleChoices = next.pendingTitleChoices.filter((p) => p.driverId !== humanId);
    return next;
  }

  const cleaned = titleKey(rawTitle.trim().replace(/^["']+|["']+$/g, '').slice(0, 26));
  if (!cleaned) return next;
  const lowerUsed = new Set(next.usedTitles.map((t) => t.toLowerCase()));
  if (lowerUsed.has(cleaned.toLowerCase())) return next;

  if (human.profile.earnedTitle && titleKey(human.profile.earnedTitle) !== cleaned) {
    if (!human.earnedTitleHistory) human.earnedTitleHistory = [];
    human.earnedTitleHistory.push(human.profile.earnedTitle);
  }

  const display=titleForm(cleaned,human.profile);
  const formatted = formatDriverNames(human.profile.firstName, human.profile.lastName, display);
  human.profile.earnedTitle = display;
  human.earnedTitleCategory = category;
  human.profile.name = formatted.name;
  human.profile.shortName = formatted.shortName;
  const floor = getHumanFameFloor(human);
  human.profile.skills.fama = Math.max(human.profile.skills.fama, floor);
  human.history.push(
    `👑 T${next.seasonNumber}: Conquistou o Título Único "${display}" [${TITLE_CATEGORY_LABELS[category]} • Piso de Fama ${floor}]!`
  );
  next.usedTitles.push(cleaned);

  next.pendingTitleChoices = next.pendingTitleChoices
    .filter((p) => p.driverId !== humanId)
    .map((p) => {
      if (!p.options.includes(cleaned)) return p;
      const remaining = p.options.filter((opt) => opt !== cleaned);
      const fallback = EARNED_TITLES_CATALOG[p.category].find(
        (cand) => !next.usedTitles.includes(cand) && !remaining.includes(cand)
      );
      return { ...p, options: fallback ? [...remaining, fallback] : remaining };
    })
    .filter((p) => p.options.length > 0);

  return next;
}

export function autoAssignCareerTitles(career: CareerState, onlyNonPlayer = false): CareerState {
  let current = career;
  const rng = new SeededRng(career.seed + career.seasonNumber * 1009 + career.currentRaceIndex * 97);
  for (const pending of [...current.pendingTitleChoices]) {
    const human = current.worldHumans[pending.driverId];
    if (onlyNonPlayer && human && human.currentTeamId === current.playerTeamId) continue;
    const avail = pending.options.filter((opt) => !current.usedTitles.includes(opt));
    if (avail.length > 0) {
      current = assignCareerEarnedTitle(current, pending.driverId, rng.pick(avail));
    }
  }
  return current;
}

export function allocateHumanXp(career: CareerState, humanId: string, skill: TrainableSkillKey): CareerState {
  const next = cloneCareer(career);
  const human = next.worldHumans[humanId];
  if (!human || !human.alive || human.pendingXp <= 0) return next;
  if (human.profile.skills[skill] >= 100) return next;

  human.profile.skills[skill] = clamp(human.profile.skills[skill] + 1, 0, 100);
  human.pendingXp -= 1;
  human.pp = computeHumanPP(human.profile.skills, human.mecanica);
  return next;
}

function autoSpendAiXp(human: WorldHumanRecord, points: number, row: PostRaceSummaryRow, rng: SeededRng): void {
  if (points <= 0) return;
  const priorities: TrainableSkillKey[] = [];
  if (row.position === 1) priorities.push('velocidade', 'curvas', 'precisao');
  if (row.kills > 0) priorities.push('ataque', 'carisma');
  if (row.hp <= 15 || row.luckySaves > 0) priorities.push('sobrevivencia', 'carisma');
  if (priorities.length === 0) {
    priorities.push('velocidade', 'curvas', 'precisao', 'estamina', 'ataque', 'sobrevivencia', 'carisma');
  }
  for (let i = 0; i < points; i++) {
    const sk = rng.pick(priorities);
    human.profile.skills[sk] = clamp(human.profile.skills[sk] + 1, 0, 100);
  }
  human.pp = computeHumanPP(human.profile.skills, human.mecanica);
}

export function applyCareerRaceResult(career: CareerState, raceState: RaceState): CareerState {
  const next = cloneCareer(career);
  const raceIndex = next.currentRaceIndex;
  const raceMeta = next.races[raceIndex];
  if (!raceMeta || raceMeta.status === 'completed') return next;

  const rng = nextRng(next);
  const rows = raceState.summary ?? [];
  const player = getPlayerTeam(next);

  // Snapshot pre-race context needed for sponsor clause & legendary low-HP checks
  const preRaceHpRatioByDriver: Record<string, number> = {};
  const startingBulletsByDriver: Record<string, number> = {};
  const teamUsedConsumable = new Set<string>();
  const teamHasStyle = new Set<string>();
  const teamHasDualOrLowPP = new Set<string>();

  for (const t of next.teams) {
    const mech = getTeamChiefMechanic(next, t.teamId);
    for (const h of getTeamHumans(next, t.teamId, true)) {
      if (h.activeConsumables.length > 0) teamUsedConsumable.add(t.teamId);
      const car = t.cars.find((c) => c.id === h.assignedCarId);
      if (car) {
        if (h.role === 'driver_mechanic' || h.pp <= 25) teamHasDualOrLowPP.add(t.teamId);
        preRaceHpRatioByDriver[h.id] = car.currentHp / Math.max(1, car.maxHp);
        const eff = computeCarOverride(car, mech.skill, t, h);
        startingBulletsByDriver[h.id] =
          CAR_ARCHETYPES[car.archetype].bullets + (eff.override.bulletsBonus ?? 0);
        if (car.archetype === 'showcar' || (car.upgrades.style ?? 0) > 0) {
          teamHasStyle.add(t.teamId);
        }
      }
    }
  }

  let totalDeaths = 0;
  let totalSurvivors = 0;
  const fallenPlayerHumanIds: string[] = [];
  const miraculousSurvivals: Array<{
    humanId: string;
    driverName: string;
    message: string;
    cause: string;
  }> = [];
  const legendaryLowHpTriggers: string[] = [];
  const rivalTeamsThatKilledPlayer = new Set<string>();
  const rivalTeamsKilledByPlayer = new Set<string>();

  // 1. Update every racing human & their car
  for (const row of rows) {
    const human = next.worldHumans[row.racerId];
    const team = next.teams.find((t) => t.teamId === row.teamId);
    if (!human || !team) continue;

    const car = team.cars.find((c) => c.id === human.assignedCarId);
    if (car && !human.carsDriven.includes(MODELS[car.modelId].name)) {
      human.carsDriven.push(MODELS[car.modelId].name);
    }

    human.races += 1;
    human.seasonRaces += 1;
    human.kills += row.kills;
    human.seasonKills += row.kills;
    human.famousKills += row.famousKills;
    human.seasonFamousKills += row.famousKills;
    human.damageDealt += row.damageDealt;
    human.luckySaves += row.luckySaves;
    human.seasonLuckySaves += row.luckySaves;
    human.evadedHazards += row.evadedHazards;
    human.driftTime += row.driftTime;
    human.totalAudience += row.audience;
    human.seasonAudience += row.audience;
    human.seasonPoints += row.championshipPoints;

    if (row.position === 1 && row.alive) {
      human.wins += 1;
      human.seasonWins += 1;
      team.seasonWins += 1;
      team.allTimeWins += 1;
    }
    if (row.position <= 3 && row.alive) {
      human.podiums += 1;
      human.seasonPodiums += 1;
      team.seasonPodiums += 1;
    }
    if (row.alive && (human.bestPosition === null || row.position < human.bestPosition)) {
      human.bestPosition = row.position;
    }

    // Organic Fame growth (rarer curve: reaching 100 is now a genuine legend feat!)
    const fCfg = BALANCE_CONFIG.economy.fame;
    const fameGain =
      Math.floor(row.audience / fCfg.driverAudienceDivisor) +
      row.kills * fCfg.driverKillGain +
      row.famousKills * fCfg.driverFamousKillBonus +
      (row.position === 1 && row.alive ? fCfg.driverWinGain : 0);
    human.profile.skills.fama = Math.max(
      getHumanFameFloor(human),
      clamp(human.profile.skills.fama + fameGain, 0, 100)
    );

    // Clear consumed single-race consumables & temporary luck boost
    human.activeConsumables = [];
    human.profile.tempLuckBoost = 0;

    // Team season totals
    team.seasonPoints += row.championshipPoints;
    team.seasonKills += row.kills;
    team.seasonAudience += row.audience;

    if (row.alive) {
      totalSurvivors += 1;
      if (row.hp <= 15) {
        human.nearDeaths += 1;
        human.seasonNearDeaths += 1;
        human.scars += 1; // Permanent scar/bandage on SVG portrait!
      }

      // Persist car HP!
      if (car) {
        car.currentHp = clamp(Math.round(row.hp), 1, car.maxHp);
      }

      // XP allocation: MANUAL for player, AUTO for AI
      if (team.isPlayer) {
        human.pendingXp += row.evolutionPoints;
      } else {
        autoSpendAiXp(human, row.evolutionPoints, row, rng);
      }

      // Permanent survival perks
      for (const perk of row.newPerks) {
        if (!human.profile.perks.includes(perk)) {
          human.profile.perks.push(perk);
          if (perk === 'A Sorte Estava do Meu Lado') {
            human.profile.skills.sorte = clamp(human.profile.skills.sorte + 3, 0, 100);
            human.profile.skills.sobrevivencia = clamp(human.profile.skills.sobrevivencia + 4, 0, 100);
            human.profile.skills.carisma = clamp(human.profile.skills.carisma + 4, 0, 100);
          } else if (perk === 'Instinto Selvagem') {
            human.profile.skills.sobrevivencia = clamp(human.profile.skills.sobrevivencia + 5, 0, 100);
            human.profile.skills.precisao = clamp(human.profile.skills.precisao + 4, 0, 100);
            human.profile.skills.fama = clamp(human.profile.skills.fama + 5, 0, 100);
          }
          human.history.push(`★ T${next.seasonNumber} E${raceMeta.raceNumber}: Desbloqueou perk "${perk}"`);
        }
      }

      // Temporary Trait (2 races max; reduced by team Housing!)
      if (human.profile.temporaryTraitRaces > 0) {
        human.profile.temporaryTraitRaces -= 1;
        if (human.profile.temporaryTraitRaces === 0) human.profile.temporaryTrait = null;
      }
      if (row.nextTemporaryTrait) {
        const housing = BALANCE_CONFIG.housing.find((h) => h.level === team.housingLevel) ?? BALANCE_CONFIG.housing[0];
        const survivorBonusBlock = human.earnedTitleCategory === 'survivor' ? 0.25 : 0;
        const blockFear =
          row.nextTemporaryTrait === 'Medroso' && rng.next() < Math.min(0.85, housing.fearReduction + survivorBonusBlock);
        if (!blockFear) {
          human.profile.temporaryTrait = row.nextTemporaryTrait;
          human.profile.temporaryTraitRaces = 2;
          if (row.nextTemporaryTrait === 'Showman') {
            human.seasonShowmanCount += 1;
            human.totalShowmanCount = (human.totalShowmanCount ?? 0) + 1;
          }
        }
      }

      human.pp = computeHumanPP(human.profile.skills, human.mecanica);
      human.history.push(
        `T${next.seasonNumber} E${raceMeta.raceNumber} (${raceMeta.trackName}): ${row.position}º • ${row.hp}/${row.maxHp} HP • ${row.kills}K • +${row.championshipPoints}pts`
      );

      // RARE TITLES 2.0 CHECKS! (Champion ONLY awarded on actual Season Championship!)
      const tCfg = BALANCE_CONFIG.economy.titles;
      const startHpRatio = preRaceHpRatioByDriver[human.id] ?? 1.0;
      if (startHpRatio <= BALANCE_CONFIG.cars.legendaryLowHpStartThreshold) {
        legendaryLowHpTriggers.push(human.profile.name);
        queueCareerTitleIfEligible(
          next,
          human,
          'survivor',
          `Largou numa carcaça (${Math.round(startHpRatio * 100)}% HP) e sobreviveu!`,
          rng
        );
      } else if (!human.profile.earnedTitle) {
        if (
          row.kills >= tCfg.killerSingleRaceTriple ||
          human.kills >= tCfg.killerCareerKills ||
          human.famousKills >= tCfg.killerFamousKills
        ) {
          const reason =
            row.kills >= tCfg.killerSingleRaceTriple
              ? `Triple Kill (${row.kills} abates numa única corrida!)`
              : human.famousKills >= tCfg.killerFamousKills
                ? `${human.famousKills} eliminações de pilotos famosos!`
                : `${human.kills} eliminações na carreira!`;
          queueCareerTitleIfEligible(next, human, 'killer', reason, rng);
        } else if (human.nearDeaths >= tCfg.survivorNearDeathsMin) {
          queueCareerTitleIfEligible(
            next,
            human,
            'survivor',
            `Escapou da morte ${human.nearDeaths} vezes com ≤15 HP!`,
            rng
          );
        } else if (
          (human.totalShowmanCount ?? 0) >= tCfg.showmanCountMin ||
          human.totalAudience >= tCfg.showmanAudienceMin
        ) {
          queueCareerTitleIfEligible(
            next,
            human,
            'showman',
            (human.totalShowmanCount ?? 0) >= tCfg.showmanCountMin
              ? `Espetáculo puro (${human.totalShowmanCount}× Showman na carreira!)`
              : `${(human.totalAudience / 1000).toFixed(1)}B de audiência acumulada!`,
            rng
          );
        } else if (
          human.luckySaves >= tCfg.chaosLuckySavesMin ||
          (human.nearDeaths >= tCfg.chaosNearDeathsMin && row.hadHitTaken >= 10 && row.hp <= 15)
        ) {
          queueCareerTitleIfEligible(
            next,
            human,
            'chaos',
            human.luckySaves >= tCfg.chaosLuckySavesMin
              ? `${human.luckySaves} salvamentos milagrosos da morte!`
              : `Sobreviveu ${human.nearDeaths}× debaixo de fogo intenso!`,
            rng
          );
        }
      }
    } else if (row.ejectedAlive) {
      // MIRACULOUS EXPLOSION EJECTION! Car STILL explodes & requires rebuild, BUT the pilot walks away ALIVE!
      totalSurvivors += 1;
      human.nearDeaths += 1;
      human.seasonNearDeaths += 1;
      human.scars += 1;

      if (team.isPlayer) {
        human.pendingXp += row.evolutionPoints;
      } else {
        autoSpendAiXp(human, row.evolutionPoints, row, rng);
      }

      for (const perk of row.newPerks) {
        if (!human.profile.perks.includes(perk)) {
          human.profile.perks.push(perk);
          if (perk === 'A Sorte Estava do Meu Lado') {
            human.profile.skills.sorte = clamp(human.profile.skills.sorte + 3, 0, 100);
            human.profile.skills.sobrevivencia = clamp(human.profile.skills.sobrevivencia + 4, 0, 100);
            human.profile.skills.carisma = clamp(human.profile.skills.carisma + 4, 0, 100);
          }
          human.history.push(`★ T${next.seasonNumber} E${raceMeta.raceNumber}: Desbloqueou perk "${perk}"`);
        }
      }

      if (human.profile.temporaryTraitRaces > 0) {
        human.profile.temporaryTraitRaces -= 1;
        if (human.profile.temporaryTraitRaces === 0) human.profile.temporaryTrait = null;
      }
      if (row.nextTemporaryTrait) {
        const housing = BALANCE_CONFIG.housing.find((h) => h.level === team.housingLevel) ?? BALANCE_CONFIG.housing[0];
        const survivorBonusBlock = human.earnedTitleCategory === 'survivor' ? 0.25 : 0;
        const blockFear =
          row.nextTemporaryTrait === 'Medroso' &&
          rng.next() < Math.min(0.85, housing.fearReduction + survivorBonusBlock);
        if (!blockFear) {
          human.profile.temporaryTrait = row.nextTemporaryTrait;
          human.profile.temporaryTraitRaces = 2;
        }
      }

      human.pp = computeHumanPP(human.profile.skills, human.mecanica);
      const ejectMsg =
        row.ejectionMessage ??
        `${human.profile.name} saiu andando dos destroços em chamas por pura sorte!`;
      human.history.push(
        `🍀 T${next.seasonNumber} E${raceMeta.raceNumber} (${raceMeta.trackName}): Carro explodiu na V${row.deathLap ?? '?'} (${row.deathCause}), mas SOBREVIVEU por ejeção milagrosa!`
      );

      // Car STILL exploded -> structural degradation cap + needs rebuild!
      if (car) {
        car.currentHp = 0;
        car.explosionsThisSeason += 1;
        const capIdx = Math.min(car.explosionsThisSeason, BALANCE_CONFIG.cars.explosionRecoveryCaps.length - 1);
        car.hpCapRatio = BALANCE_CONFIG.cars.explosionRecoveryCaps[capIdx];
        car.needsRebuild = true;
      }

      if (team.isPlayer) {
        miraculousSurvivals.push({
          humanId: human.id,
          driverName: human.profile.name,
          message: ejectMsg,
          cause: row.deathCause ?? 'Explosão na pista',
        });
      }
      pushLeagueNews(next, `🍀 MILAGRE T${next.seasonNumber} E${raceMeta.raceNumber}: ${ejectMsg}`);

      // Check Chaos title eligibility for surviving an explosion!
      const tCfg = BALANCE_CONFIG.economy.titles;
      if (
        !human.profile.earnedTitle &&
        (human.luckySaves >= tCfg.chaosLuckySavesMin || human.nearDeaths >= tCfg.chaosNearDeathsMin)
      ) {
        queueCareerTitleIfEligible(
          next,
          human,
          'chaos',
          human.luckySaves >= tCfg.chaosLuckySavesMin
            ? `${human.luckySaves} salvamentos milagrosos (ejetou vivo de explosão!)`
            : `Sobreviveu ${human.nearDeaths}× à morte certa (incluindo explosão de carro!)`,
          rng
        );
      }
    } else {
      // HUMAN DIED ON TRACK!
      totalDeaths += 1;
      human.alive = false;
      human.status = 'dead';
      human.role = null;
      human.assignedCarId = null;
      human.deathSeason = next.seasonNumber;
      human.deathRace = raceMeta.raceNumber;
      human.deathCause = row.deathCause;
      human.history.push(
        `☠ T${next.seasonNumber} E${raceMeta.raceNumber} (${raceMeta.trackName}): Eliminado na V${row.deathLap ?? '?'} (${row.deathCause})`
      );

      team.seasonDriversLost += 1;
      team.allTimeDriversLost += 1;
      if (team.isPlayer) {
        fallenPlayerHumanIds.push(human.id);
      }

      // Track killer rivalries!
      if (row.deathCause) {
        for (const candidate of rows) {
          if (candidate.racerId === row.racerId) continue;
          const killerHuman = next.worldHumans[candidate.racerId];
          if (!killerHuman) continue;
          if (row.deathCause.includes(killerHuman.profile.shortName) || row.deathCause.includes(killerHuman.profile.firstName)) {
            if (team.isPlayer && candidate.teamId !== player.teamId) {
              rivalTeamsThatKilledPlayer.add(candidate.teamId);
              if (!killerHuman.killedPlayerDrivers.includes(human.profile.name)) {
                killerHuman.killedPlayerDrivers.push(human.profile.name);
              }
            } else if (!team.isPlayer && candidate.teamId === player.teamId) {
              rivalTeamsKilledByPlayer.add(team.teamId);
            }
            break;
          }
        }
      }

      // Car exploded -> Permanent structural degradation cap for the rest of this season!
      if (car) {
        car.currentHp = 0;
        car.explosionsThisSeason += 1;
        const capIdx = Math.min(car.explosionsThisSeason, BALANCE_CONFIG.cars.explosionRecoveryCaps.length - 1);
        car.hpCapRatio = BALANCE_CONFIG.cars.explosionRecoveryCaps[capIdx];
        car.needsRebuild = true;
      }
    }
  }

  // Unlock role swaps for all living humans after every completed stage!
  for (const h of Object.values(next.worldHumans)) {
    h.roleLockedUntilNextRace = false;
  }

  // 2. Finance, Mechanic Auto-XP, Facilities (Training/Marketing/GiftShop), Satellite Dividends, Bets & Sponsor Evaluation
  let playerReport: CareerState['lastPostRaceReport'] = null;
  const dividendsByParentTeamId: Record<string, number> = {};
  const trainableKeys: TrainableSkillKey[] = [
    'velocidade',
    'curvas',
    'precisao',
    'estamina',
    'ataque',
    'sobrevivencia',
    'carisma',
  ];

  // Saved snapshot of player's Pass 2A figures so Pass 2B can merge satellite dividends & bets regardless of team order
  let playerDraft: {
    tvQuotaIncome: number;
    giftShopIncome: number;
    sponsorBrandName: string | null;
    sponsorClauseTitle: string | null;
    sponsorClauseSucceeded: boolean;
    sponsorBonusIncome: number;
    sponsorDetail: string;
    contractCompletionBonus: number;
    contractOutcome: 'completed' | 'failed' | null;
    contractOutcomeMessage: string | null;
    rationsCost: number;
    ammoCost: number;
    mechanicSalaryCost: number;
    housingUpkeepCost: number;
    facilitiesUpkeepCost: number;
    baseNetDelta: number;
    teamRows: PostRaceSummaryRow[];
    teamFameDelta: number;
    teamFameNote: string;
  } | null = null;

  for (const team of next.teams) {
    const teamRows = rows.filter((r) => r.teamId === team.teamId);
    const participated = teamRows.length > 0;
    const livingTeamHumans = getTeamHumans(next, team.teamId, true);
    const mech = getTeamChiefMechanic(next, team.teamId);
    const fac = team.facilities ?? { training: 0, marketing: 0, aesthetics: 0, giftshop: 0 };

    // Progressive 3-Season Cheap Ration Malnutrition Tracker (for EVERY living human in the team!)
    const malCfg = BALANCE_CONFIG.malnutrition;
    for (const lh of livingTeamHumans) {
      const prevStage = lh.malnutritionStage ?? 0;
      if (team.rationLevel === 'cheap') {
        lh.cheapRationRaces = (lh.cheapRationRaces ?? 0) + malCfg.cheapRaceGain;
      } else if (team.rationLevel === 'standard') {
        lh.cheapRationRaces = Math.max(0, (lh.cheapRationRaces ?? 0) - malCfg.standardRaceRecovery);
      } else {
        lh.cheapRationRaces = Math.max(0, (lh.cheapRationRaces ?? 0) - malCfg.premiumRaceRecovery);
      }
      const nextStage = computeMalnutritionStage(lh.cheapRationRaces);
      lh.malnutritionStage = nextStage;

      if (nextStage > prevStage) {
        if (nextStage === 1) {
          lh.history.push(`🥫 T${next.seasonNumber} E${raceMeta.raceNumber}: Ficou DESNUTRIDO comendo Ração Industrial (Lixo)!`);
          if (!lh.profile.temporaryTrait && rng.next() < 0.4) {
            lh.profile.temporaryTrait = 'Medroso';
            lh.profile.temporaryTraitRaces = 2;
          }
          if (team.isPlayer) {
            pushLeagueNews(next, `🥫 T${next.seasonNumber}: ${lh.profile.name} (${team.code}) ficou DESNUTRIDO pela Ração Industrial!`);
          }
        } else if (nextStage === 2) {
          lh.history.push(`💀 T${next.seasonNumber} E${raceMeta.raceNumber}: Estado DEBILITADO após 2 temporadas de Ração Industrial!`);
          if (team.isPlayer) {
            pushLeagueNews(next, `💀 T${next.seasonNumber}: ${lh.profile.name} (${team.code}) está DEBILITADO por desnutrição severa!`);
          }
        } else if (nextStage === 3) {
          lh.history.push(`⚰️ T${next.seasonNumber} E${raceMeta.raceNumber}: INANIÇÃO CRÍTICA! Risco iminente de ir pra horizontal!`);
          pushLeagueNews(next, `⚰️ T${next.seasonNumber}: ${lh.profile.name} (${team.code}) entrou em INANIÇÃO CRÍTICA!`);
        }
      } else if (nextStage < prevStage && nextStage === 0) {
        lh.history.push(`🥗 T${next.seasonNumber} E${raceMeta.raceNumber}: Recuperou-se da desnutrição!`);
      }

      // Stage 3 on cheap rations mid-season -> 35% chance per race to collapse right after the race!
      if (nextStage >= 3 && team.rationLevel === 'cheap' && rng.next() < malCfg.stage3RaceCollapseChance) {
        lh.alive = false;
        lh.status = 'dead';
        lh.role = null;
        lh.assignedCarId = null;
        lh.deathSeason = next.seasonNumber;
        lh.deathRace = raceMeta.raceNumber;
        lh.deathCause = 'Foi pra horizontal de inanição (3 temporadas de Ração Industrial)';
        lh.history.push(`⚰️ T${next.seasonNumber} E${raceMeta.raceNumber}: Foi pra horizontal de inanição por Ração Industrial!`);
        team.seasonDriversLost += 1;
        team.allTimeDriversLost += 1;
        if (team.isPlayer) {
          fallenPlayerHumanIds.push(lh.id);
        }
        pushLeagueNews(
          next,
          `⚰️ T${next.seasonNumber} E${raceMeta.raceNumber}: ${lh.profile.name} (${team.code}) caiu duro na garagem de inanição (Ração Lixo)!`
        );
      }
    }

    // Mechanic auto-XP: ALL dedicated mechanics evolve! Dual-role gets +1. Also check Mechanic Master Title!
    if (participated) {
      if (mech.dedicatedMechanics.length > 0) {
        for (const dm of mech.dedicatedMechanics) {
          dm.mecanica = clamp(dm.mecanica + BALANCE_CONFIG.mechanics.xpPerRaceWorked, 0, 100);
          dm.pp = computeHumanPP(dm.profile.skills, dm.mecanica);
          if (dm.mecanica >= BALANCE_CONFIG.economy.titles.mechanicSkillMin) {
            queueCareerTitleIfEligible(next, dm, 'mechanic', `Alcançou Mecânica ${dm.mecanica} (Mestre da Oficina!)`, rng);
          }
        }
      } else if (mech.isDualRole && mech.human && mech.human.alive) {
        mech.human.mecanica = clamp(mech.human.mecanica + 1, 0, 100);
        mech.human.pp = computeHumanPP(mech.human.profile.skills, mech.human.mecanica);
      }

      // Phase 3C — Training Facility auto-trains Reserves (+1/+2/+3 skill/race) + Lv3 gives +1 XP to starters!
      const trainLvl = fac.training ?? 0;
      if (trainLvl > 0) {
        const gain = BALANCE_CONFIG.facilities.training.reserveSkillGain[trainLvl];
        for (const res of livingTeamHumans.filter((h) => h.role === 'reserve')) {
          for (let g = 0; g < gain; g++) {
            const sk = rng.pick(trainableKeys);
            res.profile.skills[sk] = clamp(res.profile.skills[sk] + 1, 0, 100);
          }
          res.pp = computeHumanPP(res.profile.skills, res.mecanica);
          res.history.push(`🏋️ T${next.seasonNumber} E${raceMeta.raceNumber}: Treino na Sede (+${gain} pts, PP ${res.pp})`);
        }
        if (trainLvl >= 3) {
          for (const row of teamRows) {
            if (!row.alive) continue;
            const st = next.worldHumans[row.racerId];
            if (!st) continue;
            if (team.isPlayer) {
              st.pendingXp += 1;
            } else {
              autoSpendAiXp(st, 1, row, rng);
            }
          }
        }
      }
    }

    if (participated) {
      team.allTimeRaces += 1;
    }

    const teamAud = teamRows.reduce((a, r) => a + r.audience, 0);
    const teamKills = teamRows.reduce((a, r) => a + r.kills, 0);
    const teamWon = teamRows.some((r) => r.alive && r.position === 1);
    const teamLivingRows = teamRows.filter((r) => r.alive);
    const bestTeamPos = teamLivingRows.length > 0 ? Math.min(...teamLivingRows.map((r) => r.position)) : 99;
    const teamExplosions = teamRows.filter((r) => !r.alive).length;

    // DYNAMIC TEAM FAME (Wins/Podium/Kills/Audience UP; Outside Top 5 & Exploded Cars DOWN; Shielded by Marketing HQ!)
    let teamFameDelta = 0;
    const fameNotes: string[] = [];
    if (participated) {
      const fCfg = BALANCE_CONFIG.economy.fame;
      const mktLvl = fac.marketing ?? 0;
      const rawFameUp =
        Math.floor(teamAud / BALANCE_CONFIG.economy.teamFameGainFromAudienceDivisor) +
        teamKills * BALANCE_CONFIG.economy.teamFameGainPerKill +
        (teamWon
          ? BALANCE_CONFIG.economy.teamFameGainPerWin
          : bestTeamPos <= 3
            ? BALANCE_CONFIG.economy.teamFameGainPerPodium
            : bestTeamPos <= 5 && team.fame < 60
              ? 1
              : 0);
      const mktMult = BALANCE_CONFIG.facilities.marketing.fameGainMultiplier[mktLvl];
      const fameUp = Math.round(rawFameUp * mktMult);

      let perfLoss = 0;
      if (bestTeamPos > 8) {
        perfLoss = fCfg.teamOutsideTop8Loss;
      } else if (bestTeamPos > 6) {
        perfLoss = fCfg.teamOutsideTop5Loss;
      }
      const shield = fCfg.marketingShieldPerLevel[mktLvl] ?? 0;
      const netPerfLoss = Math.max(0, perfLoss - shield);
      const explosionLoss = teamExplosions * fCfg.teamCarExplodedLoss;

      const prevFame = team.fame;
      team.fame = clamp(team.fame + fameUp - netPerfLoss - explosionLoss, 0, 100);
      teamFameDelta = team.fame - prevFame;

      if (fameUp > 0) fameNotes.push(`+${fameUp} pista/mídia`);
      if (netPerfLoss > 0) fameNotes.push(`-${netPerfLoss} fora Top 6`);
      else if (perfLoss > 0 && shield > 0) fameNotes.push(`🛡️ Marketing blindou queda`);
      if (explosionLoss > 0) fameNotes.push(`-${explosionLoss} explosão`);
    } else {
      // Skipped race completely (no car on grid) -> loses fame unless shielded!
      const shield = BALANCE_CONFIG.economy.fame.marketingShieldPerLevel[fac.marketing ?? 0] ?? 0;
      const skipLoss = Math.max(1, 3 - shield);
      const prevFame = team.fame;
      team.fame = clamp(team.fame - skipLoss, 0, 100);
      teamFameDelta = team.fame - prevFame;
      fameNotes.push(`-${skipLoss} ausente do grid`);
    }
    const teamFameNote = fameNotes.join(' • ') || 'Estável';

    // TV Quota Income (0 if team had NO drivers in the race!)
    const tvQuotaIncome = participated
      ? Math.round(
          BALANCE_CONFIG.economy.tvQuotaBase +
            team.fame * BALANCE_CONFIG.economy.tvQuotaPerTeamFame +
            teamAud * BALANCE_CONFIG.economy.tvQuotaPerAudienceM
        )
      : 0;

    // Gift Shop Passive Merch Income (driven by Team Fame!)
    const giftShopIncome = Math.round(
      team.fame * BALANCE_CONFIG.facilities.giftshop.incomePerFame[fac.giftshop ?? 0]
    );

    // Evaluate Roguelike Sponsor Clause + Contract Deliverable Tracking (Renewal vs. Mandatory Cooldown!)
    let sponsorBonusIncome = 0;
    let sponsorBrandName: string | null = null;
    let sponsorClauseTitle: string | null = null;
    let sponsorClauseSucceeded = false;
    let sponsorDetail = 'Sem patrocinador ativo.';
    let contractCompletionBonus = 0;
    let contractOutcome: 'completed' | 'failed' | null = null;
    let contractOutcomeMessage: string | null = null;

    if (team.sponsor && participated) {
      const brand = getSponsorBrandById(team.sponsor.brandId);
      sponsorBrandName = brand?.name ?? null;
      const clauseId = team.sponsor.selectedClauseId ?? team.sponsor.offeredClauseIds[0] ?? null;
      const clause = clauseId ? getSponsorClauseById(clauseId) : undefined;
      sponsorClauseTitle = clause?.title ?? null;

      if (clause) {
        const minStartRatio = Math.min(
          1,
          ...teamRows.map((r) => preRaceHpRatioByDriver[r.racerId] ?? 1)
        );
        const evalRes = evaluateSponsorClause(clause.id, {
          teamRows,
          allRows: rows,
          totalRaceDeaths: totalDeaths,
          teamAudience: teamAud,
          tvQuotaIncome,
          rationLevel: team.rationLevel,
          usedConsumable: teamUsedConsumable.has(team.teamId),
          minStartingHpRatio: minStartRatio,
          hasStyleUpgradeOrShowcar: teamHasStyle.has(team.teamId) || (fac.aesthetics ?? 0) > 0,
          hasDualRoleOrLowPP: teamHasDualOrLowPP.has(team.teamId),
          startingBulletsPerDriver: startingBulletsByDriver,
          rng,
        });
        sponsorBonusIncome = Math.round(evalRes.payout * BALANCE_CONFIG.economy.sponsorPayoutScale);
        sponsorClauseSucceeded = evalRes.succeeded;
        sponsorDetail = evalRes.detail;
      }

      team.sponsor.progress = accumulateContractProgress(team.sponsor.progress, {
        teamRows,
        totalRaceDeaths: totalDeaths,
        teamAudience: teamAud,
        rationLevel: team.rationLevel,
        clauseSucceeded: sponsorClauseSucceeded,
      });

      team.sponsor.racesRemaining -= 1;
      if (team.sponsor.racesRemaining <= 0) {
        if (brand) {
          const goalRes = evaluateSponsorContractGoal(brand.id, team.sponsor.progress);
          if (goalRes.met) {
            contractCompletionBonus = brand.contractCompletionBonus;
            team.renewalOfferBrandId = brand.id;
            if (team.blockedSponsorBrandId === brand.id) team.blockedSponsorBrandId = null;
            contractOutcome = 'completed';
            contractOutcomeMessage = `✅ CONTRATO ENTREGUE (${brand.name}): Meta "${brand.contractGoalTitle}" cumprida (${goalRes.currentLabel})! +₵${contractCompletionBonus.toLocaleString('pt-BR')} de bônus final + oferta de Renovação com +20% nas luvas!`;
            if (team.isPlayer) {
              pushLeagueNews(
                next,
                `🤝 T${next.seasonNumber} E${raceMeta.raceNumber}: ${team.code} cumpriu o contrato com ${brand.name} (+₵${contractCompletionBonus}) e ganhou oferta de renovação!`
              );
            }
          } else {
            team.blockedSponsorBrandId = brand.id;
            team.renewalOfferBrandId = null;
            contractOutcome = 'failed';
            contractOutcomeMessage = `❌ CONTRATO ROMPIDO (${brand.name}): Meta "${brand.contractGoalTitle}" fracassou (${goalRes.currentLabel})! A marca bloqueou sua equipe no próximo ciclo — você é obrigado a fechar com outro patrocinador!`;
            if (team.isPlayer) {
              pushLeagueNews(
                next,
                `🚫 T${next.seasonNumber} E${raceMeta.raceNumber}: ${brand.name} rompeu com ${team.code} por não entregar a meta do contrato!`
              );
            }
          }
        }
        team.sponsor = null;
      } else {
        const nextOffered = drawSponsorClauses(team.sponsor.brandId, rng);
        team.sponsor.offeredClauseIds = nextOffered;
        team.sponsor.selectedClauseId = team.isPlayer
          ? (nextOffered[0] ?? null)
          : pickBestAiSponsorClause(nextOffered, buildAiSponsorContext(next, team)) ?? nextOffered[0] ?? null;
      }
    } else if (!participated) {
      sponsorDetail = 'Sem humanos na pista — sem pagamento de patrocínio ou Cota de TV.';
    }

    // Satellite holding dividend accrual (35% of gross TV+Sponsor paid to Parent Holding; 20% royalty deducted from satellite)
    let satelliteRoyaltyCost = 0;
    if (team.parentTeamId && participated) {
      const grossRev = Math.max(0, tvQuotaIncome + sponsorBonusIncome);
      const parentDiv = Math.round(grossRev * BALANCE_CONFIG.franchiseBuyout.dividendRate);
      satelliteRoyaltyCost = Math.round(grossRev * 0.2);
      dividendsByParentTeamId[team.parentTeamId] =
        (dividendsByParentTeamId[team.parentTeamId] ?? 0) + parentDiv;
    }

    // Fixed Costs (rations + ammo restock + mechanic salary + housing upkeep + extra facilities upkeep)
    const rationsCost =
      livingTeamHumans.length * BALANCE_CONFIG.rations[team.rationLevel].costPerHuman;
    const ammoCost = participated
      ? teamRows.reduce((acc, r) => {
          const h = next.worldHumans[r.racerId];
          const car = team.cars.find((c) => c.id === h?.assignedCarId) ?? team.cars[0];
          if (!car) return acc + BALANCE_CONFIG.economy.ammoRestockBasePerCar;
          const eff = computeCarOverride(car, mech.skill, team, h ?? livingTeamHumans[0], mech.extraTradeoffBonus);
          return acc + eff.ammoRestockCost;
        }, 0)
      : 0;
    const mechanicSalaryCost =
      mech.dedicatedMechanics.length > 0
        ? mech.dedicatedMechanics.reduce(
            (acc, dm) =>
              acc +
              Math.round(
                BALANCE_CONFIG.mechanics.salaryPerRaceBase +
                  dm.mecanica * BALANCE_CONFIG.mechanics.salaryPerMechanicSkill
              ),
            0
          )
        : mech.human
          ? Math.round(
              BALANCE_CONFIG.mechanics.salaryPerRaceBase +
                mech.skill * BALANCE_CONFIG.mechanics.salaryPerMechanicSkill
            )
          : 0;
    const housingUpkeepCost =
      (BALANCE_CONFIG.housing.find((h) => h.level === team.housingLevel) ?? BALANCE_CONFIG.housing[0])
        .upkeepPerRace;
    const facilitiesUpkeepCost =
      BALANCE_CONFIG.facilities.training.upkeepPerRace[fac.training ?? 0] +
      BALANCE_CONFIG.facilities.marketing.upkeepPerRace[fac.marketing ?? 0] +
      BALANCE_CONFIG.facilities.aesthetics.upkeepPerRace[fac.aesthetics ?? 0] +
      BALANCE_CONFIG.facilities.giftshop.upkeepPerRace[fac.giftshop ?? 0];

    const totalCost =
      rationsCost +
      ammoCost +
      mechanicSalaryCost +
      housingUpkeepCost +
      facilitiesUpkeepCost +
      satelliteRoyaltyCost;
    const netDelta = tvQuotaIncome + giftShopIncome + sponsorBonusIncome + contractCompletionBonus - totalCost;
    team.cash += netDelta;

    if (team.isPlayer) {
      playerDraft = {
        tvQuotaIncome,
        giftShopIncome,
        sponsorBrandName,
        sponsorClauseTitle,
        sponsorClauseSucceeded,
        sponsorBonusIncome,
        sponsorDetail,
        contractCompletionBonus,
        contractOutcome,
        contractOutcomeMessage,
        rationsCost,
        ammoCost,
        mechanicSalaryCost,
        housingUpkeepCost,
        facilitiesUpkeepCost,
        baseNetDelta: netDelta,
        teamRows,
        teamFameDelta,
        teamFameNote,
      };
    } else {
      // Smart AI between-race maintenance (100% Rule Parity: requires living mechanic to rebuild/repair, awards +3 MEC XP!)
      for (const car of team.cars) {
        if (car.needsRebuild) {
          if (!mech.human) continue; // Rule Parity: lost mechanic -> cannot rebuild until next season unless reserve is assigned!
          // Check FIRST if an ejected survivor is ALREADY seated in this car!
          const seatedDriver = getTeamHumans(next, team.teamId, true).find((h) => h.assignedCarId === car.id);
          if (seatedDriver) {
            const { targetHp, cost } = getCarRepairCost(car, seatedDriver.role === 'driver_mechanic', mech.repairDiscount);
            if (team.cash >= cost) {
              team.cash -= cost;
              car.needsRebuild = false;
              car.currentHp = targetHp;
              awardMechanicRebuildXp(next, mech.human);
              pushLeagueNews(
                next,
                `🍀🔧 T${next.seasonNumber} E${raceMeta.raceNumber}: ${team.code} reconstruiu a carcaça pro sobrevivente ${seatedDriver.profile.name} voltar à pista!`
              );
            }
            continue;
          }
          const unassigned = getTeamHumans(next, team.teamId, true).filter((h) => !h.assignedCarId);
          // ALWAYS pick a trained Reserve first (sorted by PP desc), then a 2nd mechanic, only LAST the Chief Mechanic!
          const bestReserve = unassigned
            .filter((h) => h.role === 'reserve')
            .sort((a, b) => b.pp - a.pp)[0];
          const spareMech = unassigned
            .filter((h) => h.role === 'mechanic')
            .sort((a, b) => a.mecanica - b.mecanica)[0];
          const spare = bestReserve ?? spareMech;

          const willBeDual = Boolean(spare && spare.role === 'mechanic' && mech.dedicatedMechanics.length <= 1);
          const { targetHp, cost } = getCarRepairCost(car, willBeDual, mech.repairDiscount);
          if (spare && team.cash >= cost) {
            team.cash -= cost;
            car.needsRebuild = false;
            car.currentHp = targetHp;
            awardMechanicRebuildXp(next, mech.human);
            const wasMech = spare.role === 'mechanic';
            spare.role = willBeDual ? 'driver_mechanic' : 'driver';
            spare.assignedCarId = car.id;
            spare.profile.archetype = car.archetype;
            if (wasMech) {
              pushLeagueNews(
                next,
                `🚨 T${next.seasonNumber} E${raceMeta.raceNumber}: ${team.code} reconstruiu a sucata e botou o mecânico ${spare.profile.name} pra correr!`
              );
            } else {
              pushLeagueNews(
                next,
                `🏎️ T${next.seasonNumber} E${raceMeta.raceNumber}: ${team.code} reconstruiu o carro e promoveu o reserva ${spare.profile.name} (PP ${spare.pp})!`
              );
            }
          }
        } else if (mech.human) {
          const triggerRatio = team.cash >= 5000 ? 0.92 : BALANCE_CONFIG.ai.repairTriggerRatio;
          if (car.currentHp < car.maxHp * triggerRatio) {
            const { targetHp, cost } = getCarRepairCost(car, mech.isDualRole, mech.repairDiscount);
            if (team.cash >= cost + 300 && targetHp > car.currentHp) {
              team.cash -= cost;
              car.currentHp = targetHp;
            }
          }
        }
      }
      // If AI lost its mechanic mid-season but has a living Reserve on the bench, move Reserve to Mechanic bench (same rule as Player!)
      const livingAiNow = getTeamHumans(next, team.teamId, true);
      if (!livingAiNow.some((h) => h.role === 'mechanic' || h.role === 'driver_mechanic')) {
        const spareRes = livingAiNow
          .filter((h) => h.role === 'reserve')
          .sort((a, b) => b.mecanica - a.mecanica)[0];
        if (spareRes) {
          spareRes.role = 'mechanic';
          spareRes.assignedCarId = null;
        }
      }
      if (!team.sponsor && getTeamHumans(next, team.teamId, true).some((h) => h.assignedCarId)) {
        signAiSmartSponsor(next, team, rng);
      }
      // AI MID-SEASON INVESTING! Just like Player, rich AI buys car upgrades & HQ structures between races above cashFloor!
      runAiBudgetPlanner(next, team, 'mid_season');
      applyAiPreRaceConsumables(next, team);
      // Re-select highest-EV Roguelike clause AFTER mid-season repairs/upgrades/consumables!
      refreshAiSponsorClauseSelection(next, team);
    }
  }

  // Pass 2B: Distribute Satellite Holding Dividends, Settle Lap-1 Bet & Finalize Player Report!
  for (const team of next.teams) {
    const div = dividendsByParentTeamId[team.teamId] ?? 0;
    if (div > 0) {
      team.cash += div;
    }
  }

  const satelliteDividendIncome = dividendsByParentTeamId[player.teamId] ?? 0;
  let betStake = 0;
  let betPayout = 0;
  let betSummary: string | null = null;
  if (next.pendingBet) {
    const bet = next.pendingBet;
    betStake = bet.stake;
    const betRow = rows.find((r) => r.racerId === bet.racerId);
    const won =
      bet.betKind === 'win'
        ? Boolean(betRow && betRow.alive && betRow.position === 1)
        : Boolean(betRow && betRow.alive && betRow.position <= 3);
    if (won) {
      betPayout = Math.round(bet.stake * bet.odds);
      player.cash += betPayout;
      betSummary = `🎉 APOSTA GANHA! ${bet.racerName} (${bet.teamCode}) fechou em ${betRow?.position}º (${bet.betKind === 'win' ? 'Vitória' : 'Pódio'} ${bet.odds}x) → +₵${betPayout}!`;
    } else {
      betSummary = `💸 Aposta perdida: ${bet.racerName} (${bet.teamCode}) ${betRow ? (betRow.alive ? `terminou em ${betRow.position}º` : 'morreu na pista') : 'não completou'} (perdeu ₵${bet.stake}).`;
    }
    next.pendingBet = null;
  }

  if (playerDraft) {
    // Build contextual Rival Alien Taunts!
    const taunts: PostRaceRivalTaunt[] = [];
    for (const rTeamId of rivalTeamsThatKilledPlayer) {
      const rt = next.teams.find((x) => x.teamId === rTeamId);
      const alien = rt ? next.aliens[rt.ownerAlienId] : null;
      if (rt && alien) {
        taunts.push({
          alienId: alien.id,
          alienName: alien.name,
          teamCode: rt.code,
          teamName: rt.hudName,
          primaryColor: rt.primaryColor,
          accentColor: rt.accentColor,
          mood: 'mocking',
          message: rng.pick(alien.tauntsKillPlayer),
        });
      }
    }
    for (const rTeamId of rivalTeamsKilledByPlayer) {
      const rt = next.teams.find((x) => x.teamId === rTeamId);
      const alien = rt ? next.aliens[rt.ownerAlienId] : null;
      if (rt && alien) {
        taunts.push({
          alienId: alien.id,
          alienName: alien.name,
          teamCode: rt.code,
          teamName: rt.hudName,
          primaryColor: rt.primaryColor,
          accentColor: rt.accentColor,
          mood: 'furious',
          message: rng.pick(alien.tauntsLostDriver),
        });
      }
    }
    const winnerRow = rows.find((r) => r.alive);
    if (winnerRow && winnerRow.teamId !== player.teamId && taunts.length < 2) {
      const wt = next.teams.find((x) => x.teamId === winnerRow.teamId);
      const alien = wt ? next.aliens[wt.ownerAlienId] : null;
      if (wt && alien && !taunts.some((t) => t.teamCode === wt.code)) {
        taunts.push({
          alienId: alien.id,
          alienName: alien.name,
          teamCode: wt.code,
          teamName: wt.hudName,
          primaryColor: wt.primaryColor,
          accentColor: wt.accentColor,
          mood: 'smug',
          message: rng.pick(alien.tauntsWin),
        });
      }
    }

    playerReport = {
      raceNumber: raceMeta.raceNumber,
      trackName: raceMeta.trackName,
      tvQuotaIncome: playerDraft.tvQuotaIncome,
      giftShopIncome: playerDraft.giftShopIncome,
      satelliteDividendIncome,
      betStake,
      betPayout,
      betSummary,
      sponsorBrandName: playerDraft.sponsorBrandName,
      sponsorClauseTitle: playerDraft.sponsorClauseTitle,
      sponsorClauseSucceeded: playerDraft.sponsorClauseSucceeded,
      sponsorBonusIncome: playerDraft.sponsorBonusIncome,
      sponsorDetail: playerDraft.sponsorDetail,
      contractCompletionBonus: playerDraft.contractCompletionBonus,
      contractOutcome: playerDraft.contractOutcome,
      contractOutcomeMessage: playerDraft.contractOutcomeMessage,
      rationsCost: playerDraft.rationsCost,
      ammoCost: playerDraft.ammoCost,
      mechanicSalaryCost: playerDraft.mechanicSalaryCost,
      housingUpkeepCost: playerDraft.housingUpkeepCost,
      facilitiesUpkeepCost: playerDraft.facilitiesUpkeepCost,
      netDelta: playerDraft.baseNetDelta + satelliteDividendIncome + betPayout - betStake,
      cashAfter: player.cash,
      playerDriverRows: playerDraft.teamRows,
      fallenPlayerHumanIds,
      miraculousSurvivals,
      taunts: taunts.slice(0, 2),
      legendaryLowHpTriggers,
      teamFameDelta: playerDraft.teamFameDelta,
      teamFameNote: playerDraft.teamFameNote,
    };

    const totalStageIncome =
      playerDraft.tvQuotaIncome +
      playerDraft.giftShopIncome +
      playerDraft.sponsorBonusIncome +
      playerDraft.contractCompletionBonus +
      satelliteDividendIncome +
      betPayout;
    const totalStageExpense =
      playerDraft.rationsCost +
      playerDraft.ammoCost +
      playerDraft.mechanicSalaryCost +
      playerDraft.housingUpkeepCost +
      playerDraft.facilitiesUpkeepCost +
      betStake;
    recordPlayerFinanceEntry(next, {
      season: next.seasonNumber,
      raceNumber: raceMeta.raceNumber,
      label: `🏁 T${next.seasonNumber} E${raceMeta.raceNumber} • ${raceMeta.trackName}`,
      category: 'race',
      income: totalStageIncome,
      expense: totalStageExpense,
      net: playerReport.netDelta,
      cashAfter: player.cash,
    });
  }

  // 3. Update Race Record & Season Completion
  const winnerRow = rows.find((r) => r.alive) ?? rows[0];
  raceMeta.status = 'completed';
  raceMeta.startedGridSize = rows.length;
  raceMeta.winnerName = winnerRow?.driverName ?? '-';
  raceMeta.winnerTeamCode = winnerRow?.teamCode ?? '-';
  raceMeta.deaths = totalDeaths;
  raceMeta.survivors = totalSurvivors;
  raceMeta.totalAudience = raceState.totalAudience;
  raceMeta.dropsSpawned = raceState.dropsSpawned;
  raceMeta.summaryRows = rows;

  next.hqUnlocked = true; // Headquarters unlocks right after Race 1!
  next.currentRaceIndex = Math.min(next.totalRacesPerSeason, raceIndex + 1);
  next.lastPostRaceReport = playerReport;

  // Check if at least 2 cars remain runnable across the entire league for the next stage
  const isLastRace = raceIndex >= next.totalRacesPerSeason - 1;
  const runnableCount = countLeagueRunnableDrivers(next);
  if (isLastRace || runnableCount <= 1) {
    next.seasonCompleted = true;
    next.seasonEndReason = runnableCount === 0 ? 'extinction' : isLastRace ? 'completed' : 'last_survivor';
    for (let i = raceIndex + 1; i < next.races.length; i++) {
      if (next.races[i].status === 'pending') next.races[i].status = 'cancelled';
    }
  }

  next.phase = 'post_race';
  // Assign AI earned titles AFTER raceMeta is fully persisted on next.races[raceIndex]!
  return autoAssignCareerTitles(next, true);
}

function countLeagueRunnableDrivers(career: CareerState): number {
  let count = 0;
  for (const team of career.teams) {
    const living = getTeamHumans(career, team.teamId, true);
    const hasRunnable = living.some(
      (h) =>
        (h.role === 'driver' || h.role === 'driver_mechanic') &&
        team.cars.some((c) => c.id === h.assignedCarId && !c.needsRebuild)
    );
    if (hasRunnable) {
      count += living.filter(
        (h) =>
          (h.role === 'driver' || h.role === 'driver_mechanic') &&
          team.cars.some((c) => c.id === h.assignedCarId && !c.needsRebuild)
      ).length;
    } else if (team.isPlayer && living.length > 0 && team.cars.length > 0) {
      // Player might still put their mechanic/reserve in a rebuilt car before next stage!
      count += 1;
    }
  }
  return count;
}

export function simulateNextCareerRaceHeadless(career: CareerState): CareerState {
  const cfg = buildCareerRaceConfig(career);
  if (!cfg) {
    // No 2+ runnable cars left -> finish season cleanly
    const next = cloneCareer(career);
    next.seasonCompleted = true;
    next.seasonEndReason = 'last_survivor';
    return enterOffseason(next);
  }
  const raceState = simulateRaceHeadless(cfg);
  return applyCareerRaceResult(career, raceState);
}

// ============================================================================
// STANDINGS, OFFSEASON, AGING & GAME OVER
// ============================================================================

export function sortCareerHumansBySeason(humans: WorldHumanRecord[]): WorldHumanRecord[] {
  return [...humans].sort((a, b) => {
    if (b.seasonPoints !== a.seasonPoints) return b.seasonPoints - a.seasonPoints;
    if (b.seasonKills !== a.seasonKills) return b.seasonKills - a.seasonKills;
    if (b.seasonAudience !== a.seasonAudience) return b.seasonAudience - a.seasonAudience;
    if (b.seasonWins !== a.seasonWins) return b.seasonWins - a.seasonWins;
    return b.seasonPodiums - a.seasonPodiums;
  });
}

export function sortCareerTeamsBySeason(teams: CareerTeamState[]): CareerTeamState[] {
  return [...teams].sort((a, b) => {
    if (b.seasonPoints !== a.seasonPoints) return b.seasonPoints - a.seasonPoints;
    if (b.seasonKills !== a.seasonKills) return b.seasonKills - a.seasonKills;
    if (b.seasonAudience !== a.seasonAudience) return b.seasonAudience - a.seasonAudience;
    return b.seasonWins - a.seasonWins;
  });
}

function buildAwardsFromCareer(career: CareerState): SeasonAwards {
  const seasonParticipants = Object.values(career.worldHumans).filter(
    (h) => h.seasonRaces > 0 || h.deathSeason === career.seasonNumber
  );
  const toDriverRec = (h: WorldHumanRecord): SeasonDriverRecord => ({
    profile: h.profile,
    originalStarter: h.bornSeason === career.seasonNumber,
    alive: h.alive,
    joinedRace: 1,
    deathRace: h.deathRace,
    deathCause: h.deathCause,
    races: h.seasonRaces,
    wins: h.seasonWins,
    podiums: h.seasonPodiums,
    kills: h.seasonKills,
    famousKills: h.seasonFamousKills,
    damageDealt: h.damageDealt,
    luckySaves: h.seasonLuckySaves,
    nearDeaths: h.seasonNearDeaths,
    evadedHazards: h.evadedHazards,
    driftTime: h.driftTime,
    missilesUsed: 0,
    minesUsed: 0,
    bulletsUsed: 0,
    dropsReceived: 0,
    championshipPoints: h.seasonPoints,
    totalAudience: h.seasonAudience,
    evolutionPointsTotal: 0,
    showmanCount: h.seasonShowmanCount,
    history: h.history,
  });

  const living = seasonParticipants.filter((h) => h.alive);
  const dead = seasonParticipants.filter((h) => !h.alive && h.deathSeason === career.seasonNumber);
  const sortedLiving = sortCareerHumansBySeason(living);
  const sortedTeams = sortCareerTeamsBySeason(career.teams);

  const sportSorted = [...seasonParticipants].sort(
    (a, b) => b.seasonWins - a.seasonWins || b.seasonPodiums - a.seasonPodiums || b.seasonKills - a.seasonKills
  );
  const audSorted = [...seasonParticipants].sort((a, b) => b.seasonAudience - a.seasonAudience);
  const killSorted = [...seasonParticipants].sort(
    (a, b) => b.seasonKills - a.seasonKills || b.seasonFamousKills - a.seasonFamousKills
  );

  const topT = sortedTeams[0];
  const teamStanding: SeasonTeamStanding | null = topT
    ? {
        teamId: topT.teamId,
        level: topT.level,
        name: topT.name,
        hudName: topT.hudName,
        code: topT.code,
        primaryColor: topT.primaryColor,
        accentColor: topT.accentColor,
        carSlots: topT.carSlots,
        points: topT.seasonPoints,
        wins: topT.seasonWins,
        podiums: topT.seasonPodiums,
        kills: topT.seasonKills,
        audience: topT.seasonAudience,
        teamFame: topT.fame,
        driversLost: topT.seasonDriversLost,
      }
    : null;

  const total = seasonParticipants.length;
  const racesCompleted = career.races.filter((r) => r.status === 'completed').length;

  return {
    championshipChampion: sortedLiving[0] ? toDriverRec(sortedLiving[0]) : null,
    teamChampion: teamStanding,
    sportChampion: sportSorted[0] ? toDriverRec(sportSorted[0]) : null,
    audienceChampion: audSorted[0] ? toDriverRec(audSorted[0]) : null,
    topKiller: killSorted[0] ? toDriverRec(killSorted[0]) : null,
    racesCompleted,
    totalHumans: total,
    survivors: living.length,
    deaths: dead.length,
    survivalRate: total ? (living.length / total) * 100 : 100,
    mortalityRate: total ? (dead.length / total) * 100 : 0,
    originalStarters: total,
    originalSurvivors: living.length,
  };
}

export function proceedFromPostRace(career: CareerState): CareerState {
  const next = cloneCareer(career);
  if (next.seasonCompleted) {
    return enterOffseason(next);
  }
  next.phase = 'pre_race';
  return next;
}

export function enterOffseason(career: CareerState): CareerState {
  const next = cloneCareer(career);
  const rng = nextRng(next);
  const awards = buildAwardsFromCareer(next);
  next.lastSeasonAwards = awards;

  // 1. Season Driver Champion Bonus + Champion/Legend Title + FULL Constructor Standings Prize Pool (1st -> 10th)!
  const rankedTeamsAtEnd = sortCareerTeamsBySeason(next.teams);
  let playerConstructorRank = 10;
  let playerConstructorPrize = 0;

  for (let idx = 0; idx < rankedTeamsAtEnd.length; idx++) {
    const t = rankedTeamsAtEnd[idx];
    const prize = BALANCE_CONFIG.economy.constructorStandingsPrizes[idx] ?? 0;
    if (prize > 0) {
      t.cash += prize;
    }
    if (idx === 0) {
      t.allTimeTeamTitles += 1;
    }
    if (t.isPlayer) {
      playerConstructorRank = idx + 1;
      playerConstructorPrize = prize;
      if (prize > 0) {
        recordPlayerFinanceEntry(next, {
          season: next.seasonNumber,
          raceNumber: null,
          label: `🏆 Prêmio Construtores T${next.seasonNumber} (${idx + 1}º lugar)`,
          category: 'prize',
          income: prize,
          expense: 0,
          net: prize,
          cashAfter: t.cash,
        });
      }
    }
  }

  if (awards.championshipChampion) {
    const champHuman = next.worldHumans[awards.championshipChampion.profile.id];
    if (champHuman) {
      champHuman.championshipSeasons.push(next.seasonNumber);
      champHuman.seasonsWithoutWin = 0;
      champHuman.totalAudience += 250;
      const totalChamps = champHuman.championshipSeasons.length;
      champHuman.history.push(
        `🏆 T${next.seasonNumber}: CAMPEÃO OFICIAL DO MAD EARTH GRAND PRIX (${totalChamps}º título)!`
      );
      if (totalChamps >= BALANCE_CONFIG.economy.titles.legendChampionships) {
        champHuman.profile.skills.fama = 100;
        queueCareerTitleIfEligible(
          next,
          champHuman,
          'legend',
          `DECA-CAMPEÃO (${totalChamps}× Campeão)! Fama cravada em 100 para sempre!`,
          rng
        );
      } else {
        const floor = getHumanFameFloor(champHuman);
        champHuman.profile.skills.fama = Math.max(champHuman.profile.skills.fama, floor);
        queueCareerTitleIfEligible(
          next,
          champHuman,
          'champion',
          `Campeão da Temporada ${next.seasonNumber} (${totalChamps}×)!`,
          rng
        );
      }
      const champTeam = next.teams.find((t) => t.teamId === champHuman.currentTeamId);
      if (champTeam) {
        champTeam.cash += BALANCE_CONFIG.economy.seasonChampionPrizeCash;
        champTeam.allTimeChampionships += 1;
      }
    }
  }

  // Mark Top-5 championship drivers BEFORE aging so 3-Season Underdog Survivor title works accurately!
  const seasonParticipantsPre = Object.values(next.worldHumans).filter(
    (h) => h.seasonRaces > 0 || h.deathSeason === next.seasonNumber
  );
  const rankedDriversPre = sortCareerHumansBySeason(seasonParticipantsPre);
  for (let i = 0; i < Math.min(5, rankedDriversPre.length); i++) {
    rankedDriversPre[i].everFinishedSeasonTop5 = true;
  }

  // 2. Aging (+1 year for EVERY living human!), Dry-Spell Fame Decay, Underdog Survivor Title, Natural Old-Age & Malnutrition!
  const oldAgeDeaths: string[] = [];
  const malnutritionDeaths: string[] = [];
  let deathsThisYear = Object.values(next.worldHumans).filter(
    (h) => !h.alive && h.deathSeason === next.seasonNumber
  ).length;
  const malCfg = BALANCE_CONFIG.malnutrition;
  const fameCfg = BALANCE_CONFIG.economy.fame;
  const titleCfg = BALANCE_CONFIG.economy.titles;

  for (const human of Object.values(next.worldHumans)) {
    if (!human.alive) continue;
    human.age += 1;
    if (human.seasonRaces > 0) {
      human.profile.seasonsSurvived += 1;
      if (human.profile.seasonsSurvived >= 3 && human.profile.trait !== 'Veterano') {
        human.history.push(`★ T${next.seasonNumber}: Sobreviveu a ${human.profile.seasonsSurvived} temporadas — ganhou status de Veterano!`);
      }
      // Underdog Survivor Title: 3+ seasons (24+ races) WITHOUT EVER finishing Top 5 in championship!
      if (
        human.profile.seasonsSurvived >= titleCfg.survivorSeasonsMin &&
        human.races >= titleCfg.survivorRacesMin &&
        !human.everFinishedSeasonTop5
      ) {
        queueCareerTitleIfEligible(
          next,
          human,
          'survivor',
          `Sobreviveu ${human.profile.seasonsSurvived} temporadas (${human.races} corridas) na pindaíba fora do Top 5!`,
          rng
        );
      }
    }

    // Dry-Spell & Off-Track Driver Fame Decay (NEVER drops below Legend/Title Fame Floor!)
    const fameFloor = getHumanFameFloor(human);
    const hasTitleDecayHalving = Boolean(human.profile.earnedTitle || human.championshipSeasons.length > 0);
    if (human.seasonWins > 0) {
      human.seasonsWithoutWin = 0;
    } else if (human.seasonRaces > 0) {
      human.seasonsWithoutWin = (human.seasonsWithoutWin ?? 0) + 1;
    }
    let rawFameDecay = 0;
    if (human.seasonRaces === 0) {
      rawFameDecay = fameCfg.driverBenchDecay; // Off-track (bench/mechanic/free agent)
    } else if ((human.seasonsWithoutWin ?? 0) >= 3) {
      rawFameDecay = fameCfg.driverHeavyDryDecay; // 3+ seasons without winning!
    } else if ((human.seasonsWithoutWin ?? 0) >= 1 && human.seasonPodiums === 0 && human.seasonKills < 2) {
      rawFameDecay = fameCfg.driverMildDryDecay;
    }
    if (hasTitleDecayHalving) {
      rawFameDecay = Math.round(rawFameDecay * 0.5);
    }
    if (rawFameDecay > 0) {
      human.profile.skills.fama = Math.max(fameFloor, clamp(human.profile.skills.fama - rawFameDecay, 0, 100));
    } else if (human.profile.skills.fama < fameFloor) {
      human.profile.skills.fama = fameFloor;
    }

    // Progressive Year-End Malnutrition Consequences (1T bad status, 2T debilitated + 15% death, 3T 85% lethal!)
    const mStage = human.malnutritionStage ?? 0;
    if (mStage === 1) {
      human.profile.skills.estamina = clamp(human.profile.skills.estamina - 1, 4, 100);
      human.pp = computeHumanPP(human.profile.skills, human.mecanica);
    } else if (mStage === 2) {
      human.profile.skills.estamina = clamp(human.profile.skills.estamina - 2, 4, 100);
      human.pp = computeHumanPP(human.profile.skills, human.mecanica);
      if (rng.next() < malCfg.stage2YearEndDeathChance) {
        human.alive = false;
        human.status = 'dead';
        human.role = null;
        human.assignedCarId = null;
        human.deathSeason = next.seasonNumber;
        human.deathRace = null;
        human.deathCause = 'Colapso orgânico após 2 temporadas de Ração Industrial (Lixo)';
        human.history.push(`💀 T${next.seasonNumber}: Morreu de desnutrição severa (2 temporadas de Ração Lixo)!`);
        malnutritionDeaths.push(`${human.profile.name} (${human.profile.teamCode} • 2T Lixo)`);
        const tRef = next.teams.find((t) => t.teamId === human.currentTeamId);
        if (tRef) {
          tRef.seasonDriversLost += 1;
          tRef.allTimeDriversLost += 1;
        }
        deathsThisYear += 1;
        continue;
      }
    } else if (mStage >= 3) {
      if (rng.next() < malCfg.stage3YearEndDeathChance) {
        human.alive = false;
        human.status = 'dead';
        human.role = null;
        human.assignedCarId = null;
        human.deathSeason = next.seasonNumber;
        human.deathRace = null;
        human.deathCause = 'Foi pra horizontal de inanição após 3 temporadas de Ração Industrial (Lixo)';
        human.history.push(`⚰️ T${next.seasonNumber}: Foi pra horizontal de inanição após 3 temporadas à base de Ração Lixo!`);
        malnutritionDeaths.push(`${human.profile.name} (${human.profile.teamCode} • 3T Inanição)`);
        const tRef = next.teams.find((t) => t.teamId === human.currentTeamId);
        if (tRef) {
          tRef.seasonDriversLost += 1;
          tRef.allTimeDriversLost += 1;
        }
        deathsThisYear += 1;
        continue;
      } else {
        human.profile.skills.estamina = clamp(human.profile.skills.estamina - 4, 3, 100);
        human.pp = computeHumanPP(human.profile.skills, human.mecanica);
      }
    }

    if (human.age >= BALANCE_CONFIG.aging.oldAgeStart) {
      const span = BALANCE_CONFIG.aging.maxNaturalAge - BALANCE_CONFIG.aging.oldAgeStart;
      const ratio = clamp((human.age - BALANCE_CONFIG.aging.oldAgeStart) / span, 0, 1);
      const deathProb =
        human.age >= BALANCE_CONFIG.aging.maxNaturalAge
          ? 1.0
          : BALANCE_CONFIG.aging.oldAgeBaseChance + ratio * ratio * 0.96;
      if (rng.next() < deathProb) {
        human.alive = false;
        human.status = 'dead';
        human.role = null;
        human.assignedCarId = null;
        human.deathSeason = next.seasonNumber;
        human.deathRace = null;
        human.deathCause = `Velhice natural aos ${human.age} anos (lenda rara!)`;
        human.history.push(`🕊 T${next.seasonNumber}: Faleceu de velhice natural aos ${human.age} anos!`);
        oldAgeDeaths.push(`${human.profile.name} (${human.age} anos)`);
        deathsThisYear += 1;
      }
    }
  }

  // Build rich Season-End Summary BEFORE fame decay / next-season advance!
  const seasonParticipants = Object.values(next.worldHumans).filter(
    (h) => h.seasonRaces > 0 || h.deathSeason === next.seasonNumber
  );
  const sortedDriversSummary = sortCareerHumansBySeason(seasonParticipants);
  const sortedTeamsSummary = sortCareerTeamsBySeason(next.teams);
  const mkHighlight = (
    h: WorldHumanRecord | undefined,
    valueLabel: string,
    subLabel: string
  ): SeasonSummaryHighlight | null =>
    h
      ? {
          humanId: h.id,
          name: h.profile.name,
          teamCode: h.profile.teamCode,
          teamColor: h.profile.primaryColor,
          valueLabel,
          subLabel,
        }
      : null;

  const champH = awards.championshipChampion
    ? next.worldHumans[awards.championshipChampion.profile.id]
    : sortedDriversSummary.find((h) => h.alive);
  const killerH = [...seasonParticipants].sort(
    (a, b) => b.seasonKills - a.seasonKills || b.seasonFamousKills - a.seasonFamousKills || b.damageDealt - a.damageDealt
  )[0];
  const fameH = [...seasonParticipants].sort(
    (a, b) => b.profile.skills.fama - a.profile.skills.fama || b.seasonAudience - a.seasonAudience
  )[0];
  const audH = [...seasonParticipants].sort((a, b) => b.seasonAudience - a.seasonAudience)[0];
  const winH = [...seasonParticipants].sort(
    (a, b) => b.seasonWins - a.seasonWins || b.seasonPodiums - a.seasonPodiums || b.seasonPoints - a.seasonPoints
  )[0];
  const topTeamEnd = sortedTeamsSummary[0];

  const seasonSummary: SeasonEndSummary = {
    seasonNumber: next.seasonNumber,
    racesCompleted: awards.racesCompleted,
    totalParticipants: awards.totalHumans,
    survivors: awards.survivors,
    deaths: awards.deaths,
    survivalRate: awards.survivalRate,
    oldAgeDeaths,
    champion: mkHighlight(
      champH,
      `${champH?.seasonPoints ?? 0} pts`,
      `${champH?.seasonWins ?? 0}V • ${champH?.seasonPodiums ?? 0}P • ${champH?.seasonKills ?? 0}K`
    ),
    teamChampion: topTeamEnd
      ? {
          teamId: topTeamEnd.teamId,
          code: topTeamEnd.code,
          name: topTeamEnd.hudName,
          primaryColor: topTeamEnd.primaryColor,
          points: topTeamEnd.seasonPoints,
          wins: topTeamEnd.seasonWins,
          kills: topTeamEnd.seasonKills,
          fame: topTeamEnd.fame,
        }
      : null,
    topKiller:
      killerH && killerH.seasonKills > 0
        ? mkHighlight(
            killerH,
            `${killerH.seasonKills} kill(s)`,
            `${killerH.seasonFamousKills} famoso(s) • ${killerH.seasonPoints} pts`
          )
        : null,
    topFame: mkHighlight(
      fameH,
      `Fama ${fameH?.profile.skills.fama ?? 0}`,
      `${fameH?.seasonAudience ?? 0}M aud. • ${fameH?.seasonWins ?? 0}V`
    ),
    topAudience: mkHighlight(
      audH,
      `${(audH?.seasonAudience ?? 0).toLocaleString('pt-BR')}M`,
      `Fama ${audH?.profile.skills.fama ?? 0} • ${audH?.seasonKills ?? 0}K`
    ),
    topWinner:
      winH && winH.seasonWins > 0
        ? mkHighlight(
            winH,
            `${winH.seasonWins} vitória(s)`,
            `${winH.seasonPodiums} pódio(s) • ${winH.seasonPoints} pts`
          )
        : null,
    teamStandings: sortedTeamsSummary.map((t) => ({
      teamId: t.teamId,
      code: t.code,
      name: t.hudName,
      primaryColor: t.primaryColor,
      accentColor: t.accentColor,
      isPlayer: t.isPlayer,
      points: t.seasonPoints,
      wins: t.seasonWins,
      podiums: t.seasonPodiums,
      kills: t.seasonKills,
      driversLost: t.seasonDriversLost,
      audience: t.seasonAudience,
      fame: t.fame,
    })),
    driverStandings: sortedDriversSummary.map((h) => ({
      humanId: h.id,
      name: h.profile.name,
      teamCode: h.profile.teamCode,
      teamColor: h.profile.primaryColor,
      alive: h.alive,
      points: h.seasonPoints,
      races: h.seasonRaces,
      wins: h.seasonWins,
      podiums: h.seasonPodiums,
      kills: h.seasonKills,
      famousKills: h.seasonFamousKills,
      audience: h.seasonAudience,
      fame: h.profile.skills.fama,
      bestPosition: h.bestPosition,
      deathCause: h.deathCause,
    })),
    fallenHumanIds: seasonParticipants
      .filter((h) => !h.alive && h.deathSeason === next.seasonNumber)
      .map((h) => h.id),
  };
  next.lastSeasonSummary = seasonSummary;

  // 3. Reset offseason chassis cap; Dynamic Team Fame Decay anchored by Famous Roster + Marketing HQ!
  for (let rankIdx = 0; rankIdx < sortedTeamsSummary.length; rankIdx++) {
    const team = sortedTeamsSummary[rankIdx];
    const teamLiving = getTeamHumans(next, team.teamId, true);
    const avgPilotFame =
      teamLiving.length > 0
        ? teamLiving.reduce((acc, h) => acc + h.profile.skills.fama, 0) / teamLiving.length
        : 0;
    const starAnchor = Math.round(avgPilotFame / 22); // Famous pilots help sustain brand prestige (0..+5)!
    const mktAnchor = (team.facilities?.marketing ?? 0) * 2; // Marketing Nv 1/2/3 -> +2/+4/+6!
    const bottom3Penalty = rankIdx >= 7 ? BALANCE_CONFIG.economy.teamFameBottom3ExtraDecay : 0;
    const netDecay = Math.max(0, BALANCE_CONFIG.economy.teamFameDecayOffseason + bottom3Penalty - starAnchor - mktAnchor);
    team.fame = clamp(team.fame - netDecay, 0, 100);
    for (const car of team.cars) {
      car.explosionsThisSeason = 0;
      car.hpCapRatio = 1.0;
    }
  }

  // Refund any stray pending bet before offseason
  if (next.pendingBet) {
    const pTeam = getPlayerTeam(next);
    pTeam.cash += next.pendingBet.stake;
    next.pendingBet = null;
  }

  // 4. Advance season counter & open fresh exact-death Offseason Market (deaths -> exact same count, min 4; 1 Rare + Vagabonds!)
  const endedSeason = next.seasonNumber;
  next.seasonNumber += 1;
  const cropInfo = openMarketAndAuction(next, deathsThisYear);
  const newRookiesCount = cropInfo.totalSpawned;

  // Phase 3C — Detect distressed/bankrupt rival franchise and send it to Buyout Auction!
  const offseasonBankruptcies: string[] = [];
  next.franchiseAuction = null;
  const playerTeam = getPlayerTeam(next);
  const playerOwnsSatellite = next.teams.some((t) => t.parentTeamId === playerTeam.teamId);
  const distressedRival = next.teams.find((t) => {
    if (t.isPlayer || t.parentTeamId) return false;
    const livingCount = getTeamHumans(next, t.teamId, true).length;
    const readyCars = t.cars.filter((c) => !c.needsRebuild).length;
    return (
      t.cash <= BALANCE_CONFIG.economy.aiBankruptcyDebtLimit ||
      t.cash < 700 ||
      (livingCount === 0 && t.cash < BALANCE_CONFIG.market.minHumanPrice + 700) ||
      (readyCars === 0 && t.cash < BALANCE_CONFIG.cars.basePrices.standard + 700)
    );
  });
  if (distressedRival && !playerOwnsSatellite) {
    const startBid = BALANCE_CONFIG.franchiseBuyout.baseStartingBid;
    next.franchiseAuction = {
      targetTeamId: distressedRival.teamId,
      targetTeamName: distressedRival.hudName,
      targetTeamCode: distressedRival.code,
      currentBid: startBid,
      highestBidderTeamId: null,
      playerPassed: false,
      finished: false,
      log: [
        `🏛️ FALÊNCIA GALÁCTICA! ${distressedRival.hudName} (${distressedRival.code}) quebrou e foi a LEILÃO DE FRANQUIA! Lance inicial ₵${startBid} (Holding máx. +1 filial • rende 35% de dividendos por etapa!).`,
      ],
    };
    offseasonBankruptcies.push(
      `🏛️ ${distressedRival.hudName} (${distressedRival.code}) faliu e entrou em Leilão de Aquisição!`
    );
    pushLeagueNews(
      next,
      `🏛️ T${next.seasonNumber}: ${distressedRival.hudName} (${distressedRival.code}) faliu e foi a leilão de aquisição!`
    );
  }

  pushLeagueNews(
    next,
    `🏆 Fim da T${endedSeason}: Campeão ${awards.championshipChampion?.profile.name ?? 'Nenhum'} • Equipe ${awards.teamChampion?.code ?? '-'} • ${deathsThisYear} morte(s) → ${newRookiesCount} novos humanos (Raro: ${cropInfo.rareHuman?.profile.name ?? '-'} PP ${cropInfo.rareHuman?.pp ?? '-'}).`
  );

  next.lastOffseasonLog = {
    seasonEnded: endedSeason,
    oldAgeDeaths,
    malnutritionDeaths,
    bankruptcies: offseasonBankruptcies,
    newRookiesCount,
    deathsTotal: deathsThisYear,
    avgActiveGridPP: cropInfo.avgActiveGridPP,
    rareHumanName: cropInfo.rareHuman?.profile.name ?? null,
    rareHumanPP: cropInfo.rareHuman?.pp ?? null,
    championName: awards.championshipChampion?.profile.name ?? null,
    teamChampionName: awards.teamChampion?.hudName ?? null,
    playerConstructorRank,
    playerConstructorPrize,
  };

  // Auto-assign any AI champion title
  const withAiTitles = autoAssignCareerTitles(next, true);
  Object.assign(next, withAiTitles);

  // 5. Enter Cinematic Season Transition (Time-Passage Screen) before Opening Offseason Window!
  next.phase = 'season_transition';
  return next;
}

export function advanceFromSeasonTransition(career: CareerState): CareerState {
  const next = cloneCareer(career);
  if (next.phase !== 'season_transition') return next;
  const goReason = getPlayerIrreversibleGameOverReason(next);
  if (goReason) {
    next.phase = 'game_over';
    next.gameOverReason = goReason;
  } else {
    next.phase = 'offseason';
  }
  return next;
}
