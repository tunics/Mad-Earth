import type {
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
  drawSponsorClauses,
  evaluateSponsorClause,
  getSponsorBrandById,
  getSponsorClauseById,
  getUnlockedSponsors,
} from './sponsors';
import { BACKUP_ALIENS, buildInitialAliensMap, ORIGINAL_ALIENS } from './aliensData';
import type {
  AuctionLot,
  CareerState,
  CareerTeamState,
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
  champion: 'Glória / Campeão',
  survivor: 'Sobrevivente',
  killer: 'Carnificina',
  showman: 'Espetáculo / Mídia',
  chaos: 'Caos da Pista',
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

export function calculateHumanPrice(human: WorldHumanRecord): number {
  const m = BALANCE_CONFIG.market;
  const rarityMult = m.traitRarityMultipliers[human.profile.rarity] ?? 1.0;
  // Exponential PP curve so jumping from 20 PP -> 50+ PP costs serious cash!
  const ppExcess = Math.max(0, human.pp - 15);
  const ppValue = human.pp * m.ppPriceMultiplier + ppExcess * ppExcess * m.ppExponentialFactor;
  const raw =
    (m.baseHumanPrice +
      ppValue +
      human.profile.skills.fama * m.famePriceMultiplier +
      (human.profile.earnedTitle ? m.titlePriceBonus : 0) +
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
    (id) => TRAITS[id].rarity === 'Raro' || TRAITS[id].rarity === 'Épico'
  );
  const commonTraits = PERMANENT_TRAIT_LIST.filter((id) => TRAITS[id].rarity === 'Comum');
  const weightedTraits = PERMANENT_TRAIT_LIST.map((id) => ({
    item: id,
    weight: TRAITS[id].weight ?? 10,
  }));
  const trait =
    opts?.tierBias === 'rare' && rareTraits.length > 0
      ? rng.pick(rareTraits)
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

  const profile: DriverProfile = {
    id,
    firstName: first,
    lastName: last,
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
    const repairDiscount = Math.min(
      BALANCE_CONFIG.mechanics.maxRepairDiscount,
      extraCount * BALANCE_CONFIG.mechanics.extraMechanicRepairDiscount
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

  // Apply single-use pre-race consumables on this human
  let audienceMultiplier = 1;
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

function createGarageCar(career: CareerState, teamId: string, archetype: CarArchetypeId): GarageCar {
  const spec = CAR_ARCHETYPES[archetype];
  const id = `car_${career.nextCarCounter++}`;
  return {
    id,
    teamId,
    archetype,
    label: `${spec.shortLabel} #${career.nextCarCounter - 1}`,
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

  // Reject severely malnourished humans unless truly desperate
  const living = getTeamHumans(career, team.teamId, true);
  const pureDrivers = living.filter((h) => h.role === 'driver');
  const reserves = living.filter((h) => h.role === 'reserve');
  const hasEmergencyDual = living.some((h) => h.role === 'driver_mechanic');

  const needsEmptySeat = pureDrivers.length < team.carSlots || hasEmergencyDual;
  const weakestStarterPP = pureDrivers.length > 0 ? Math.min(...pureDrivers.map((d) => d.pp)) : 0;
  const bestReservePP = reserves.length > 0 ? Math.max(...reserves.map((r) => r.pp)) : 0;

  if (human.malnutritionStage >= 2 && !(needsEmptySeat && team.cash < 1800)) return 0;

  // STRICT INTEREST CHECK (checks BOTH starters AND reserves!)
  if (!needsEmptySeat) {
    if (human.pp < weakestStarterPP + 6) return 0;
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
    const canUpgradeHousing = Boolean(nextH && team.cash >= nextH.upgradeCost + 4500);
    if (!hasWeakerReserve && !canUpgradeHousing) return 0;
  }

  // Always maintain a sensible cash reserve (cars needed + operating cushion!)
  const carsNeeded = Math.max(0, team.carSlots - team.cars.length);
  const carReserve = carsNeeded * BALANCE_CONFIG.cars.basePrices.standard;
  const operatingReserve = team.level <= 3 ? 2600 : 1500;
  const spendable = Math.max(0, team.cash - carReserve - operatingReserve);
  if (spendable < BALANCE_CONFIG.market.minHumanPrice) return 0;

  // Organic deterministic personality variance so not every rival wants every driver!
  const roll = deterministicInterestRoll(career.seed, career.seasonNumber, team.teamId, human.id);
  if (!needsEmptySeat && roll < 0.22) {
    return 0; // Simply not interested this window
  }

  const maxByCash = Math.floor(spendable * BALANCE_CONFIG.ai.bidMaxCashFraction);
  const marketVal = calculateHumanPrice(human);
  const alien = career.aliens[team.ownerAlienId];
  let affinity = (needsEmptySeat ? 1.05 : 0.98) + (roll - 0.5) * 0.24;
  if (alien?.personality === 'media' && (human.profile.skills.carisma >= 50 || human.profile.skills.fama >= 20)) {
    affinity += 0.16;
  } else if (alien?.personality === 'warlord' && (human.profile.trait === 'Psicopata' || human.profile.skills.ataque >= 50)) {
    affinity += 0.14;
  } else if (alien?.personality === 'bureaucrat') {
    affinity -= 0.08;
  }
  if (human.pp >= Math.max(weakestStarterPP, bestReservePP) + 14) {
    affinity += 0.14; // Genuine franchise star upgrade!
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
    const living = getTeamHumans(career, team.teamId, true);
    if (living.length < 2) continue;

    const reserves = living.filter((h) => h.role === 'reserve').sort((a, b) => b.pp - a.pp);
    const drivers = living.filter((h) => h.role === 'driver').sort((a, b) => a.pp - b.pp);
    const slotCap = getTeamHumanSlotLimit(team);

    let candidate: WorldHumanRecord | null = null;
    let reason = '';

    // Case A: Tight on cash -> sell a valuable reserve or 2nd driver to stay solvent!
    if (team.cash < 2600) {
      candidate = reserves[0] ?? (drivers.length >= 2 ? drivers[0] : null);
      reason = 'precisando de caixa';
    }
    // Case B: Surplus reserve in crowded housing -> cash out trained talent!
    else if (reserves.length > 0 && (living.length >= slotCap || reserves[0].pp >= 22)) {
      candidate = reserves[0];
      reason = 'desovando reserva';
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
        // Seller gets 100% of winning auction bid (NO -30% direct sale penalty!)
        seller.cash += auc.currentBid;
        human.assignedCarId = null;
        human.role = null;
      }

      const openCar = winner.cars.find(
        (c) => !c.needsRebuild && !getTeamHumans(career, winner.teamId, true).some((h) => h.assignedCarId === c.id)
      );
      bindHumanToTeam(human, winner, openCar ? 'driver' : 'reserve', openCar?.id ?? null);
      if (openCar) human.profile.archetype = openCar.archetype;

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
  human.currentTeamId = null;
  human.status = 'free_agent';
  human.role = null;
  human.assignedCarId = null;
  human.exPlayerDriver = true;
  human.profile.teamId = 'free';
  human.profile.teamCode = 'LIV';
  human.profile.teamName = 'Agente Livre';
  human.history.push(`T${next.seasonNumber}: Vendido pela ${player.code} por ₵${payout} (-30% taxa de mercado).`);

  // Also list them in the active market if market is open!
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
    }
  }
  return next;
}

export function buyGarageCar(career: CareerState, archetype: CarArchetypeId): CareerState {
  const next = cloneCareer(career);
  const player = getPlayerTeam(next);
  if (player.cars.length >= player.carSlots) return next;
  const price = BALANCE_CONFIG.cars.basePrices[archetype];
  if (player.cash < price) return next;

  player.cash -= price;
  const car = createGarageCar(next, player.teamId, archetype);
  player.cars.push(car);

  // Starter Mechanic comes FREE with the team's first car if they have no mechanic yet & space allows!
  const teamHumans = getTeamHumans(next, player.teamId, true);
  const hasMech = teamHumans.some((h) => h.role === 'mechanic' || h.role === 'driver_mechanic');
  if (player.cars.length === 1 && !hasMech && teamHumans.length < getTeamHumanSlotLimit(player)) {
    const rng = nextRng(next);
    const mech = createWorldHuman(next, rng, {
      tierBias: 'mechanic',
      forcedMechanicSkill: BALANCE_CONFIG.starterMechanicSkillByLevel[player.level] ?? 18,
      teamId: player.teamId,
    });
    bindHumanToTeam(mech, player, 'mechanic', null);
    mech.exPlayerDriver = true;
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
  if (next.phase === 'opening_setup' && !spec.availableAtOpening) return next;

  const mech = getTeamChiefMechanic(next, player.teamId);
  if (!mech.canInstallUpgrades) return next; // Requires a dedicated Mechanic (dual-role cannot install upgrades!)
  const reqTier = spec.tierRequiredByLevel[currentLvl] ?? 1;
  if (mech.tier < reqTier) return next;

  const cost = spec.costs[currentLvl];
  if (player.cash < cost) return next;

  player.cash -= cost;
  car.upgrades[key] = currentLvl + 1;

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
    mech.human.pp = computeHumanPP(mech.human.profile.skills, mech.human.mecanica);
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

export function signSponsor(career: CareerState, brandId: string): CareerState {
  const next = cloneCareer(career);
  const player = getPlayerTeam(next);
  const brand = getSponsorBrandById(brandId);
  if (!brand || player.fame < brand.minFame || player.sponsor) return next;

  const rng = nextRng(next);
  player.cash += brand.signingBonus;
  const offered = drawSponsorClauses(brand.id, rng);
  player.sponsor = {
    brandId: brand.id,
    racesRemaining: brand.durationRaces,
    totalRaces: brand.durationRaces,
    offeredClauseIds: offered,
    selectedClauseId: offered[0] ?? null,
  };
  return next;
}

export function cancelSponsor(career: CareerState): CareerState {
  const next = cloneCareer(career);
  const player = getPlayerTeam(next);
  if (!player.sponsor) return next;
  const brand = getSponsorBrandById(player.sponsor.brandId);
  const fee = brand ? brand.cancelFeePerRace * player.sponsor.racesRemaining : 0;
  player.cash -= fee;
  player.sponsor = null;
  return next;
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
      target.cash = Math.max(target.cash, 0) + BALANCE_CONFIG.ai.bankruptcyNewOwnerCash;
      target.ownerHistory.push(
        `T${career.seasonNumber}: Adquirida como Equipe-Filial por ${buyer.hudName} (${buyer.code}) por ₵${fa.currentBid}!`
      );
      fa.log.push(
        `🏛️ VENDIDA! ${buyer.hudName} (${buyer.code}) adquiriu ${target.hudName} (${target.code}) como FILIAL por ₵${fa.currentBid} (+35% dividendos e pacto de não-agressão)!`
      );
      pushLeagueNews(
        career,
        `🏛️ T${career.seasonNumber}: ${buyer.code} comprou a falida ${target.code} em leilão por ₵${fa.currentBid} como Equipe-Filial!`
      );
      fa.finished = true;
      return;
    }
  }

  // Nobody bought the failed franchise -> 1 of the 10 Backup Aliens steps in!
  const rng = nextRng(career);
  const availableBackups = BACKUP_ALIENS.filter((b) => !career.usedBackupAlienIds.includes(b.id));
  const newAlien = availableBackups.length > 0 ? rng.pick(availableBackups) : rng.pick(BACKUP_ALIENS);
  if (!career.usedBackupAlienIds.includes(newAlien.id)) {
    career.usedBackupAlienIds.push(newAlien.id);
  }
  const oldAlienName = career.aliens[target.ownerAlienId]?.name ?? 'Ex-Dono';
  target.ownerAlienId = newAlien.id;
  target.cash = Math.max(target.cash, 0) + BALANCE_CONFIG.ai.bankruptcyNewOwnerCash;
  target.ownerHistory.push(`T${career.seasonNumber}: ${oldAlienName} faliu; ${newAlien.name} assumiu!`);
  fa.log.push(
    `👽 Sem compradores! O magnata reserva ${newAlien.name} assumiu o comando da ${target.hudName} (${target.code}).`
  );
  pushLeagueNews(
    career,
    `💼 T${career.seasonNumber}: Sem compradores no leilão, ${newAlien.name} assumiu a falida ${target.code}!`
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

function ensureAiTeamPreparedForSeason(career: CareerState, team: CareerTeamState): void {
  const rng = nextRng(career);
  const alien = career.aliens[team.ownerAlienId];
  if (!team.facilities) {
    team.facilities = { training: 0, marketing: 0, aesthetics: 0, giftshop: 0 };
  }

  // 0. Pull any emergency `driver_mechanic` back onto the Mechanic bench BEFORE shopping
  //    so the team recognizes the empty seat AND restores its Tier 2/3 Mechanic!
  for (const h of getTeamHumans(career, team.teamId, true)) {
    if (h.role === 'driver_mechanic') {
      h.role = 'mechanic';
      h.assignedCarId = null;
    }
  }

  // 1. Offseason fresh chassis repair / replace destroyed cars (honoring multi-mechanic discount!)
  const mechPre = getTeamChiefMechanic(career, team.teamId);
  const repDiscountMult = Math.max(0.4, 1 - mechPre.repairDiscount);
  for (const car of team.cars) {
    car.explosionsThisSeason = 0;
    car.hpCapRatio = 1.0;
    if (car.needsRebuild) {
      const rebuildCost = Math.round(
        BALANCE_CONFIG.cars.basePrices[car.archetype] * BALANCE_CONFIG.cars.rebuildCostRatio * repDiscountMult
      );
      if (team.cash >= rebuildCost) {
        team.cash -= rebuildCost;
        car.needsRebuild = false;
        car.currentHp = car.maxHp;
      }
    } else if (car.currentHp < car.maxHp) {
      const repCost = Math.round((car.maxHp - car.currentHp) * BALANCE_CONFIG.cars.repairCostPerHp * repDiscountMult);
      if (team.cash >= repCost) {
        team.cash -= repCost;
        car.currentHp = car.maxHp;
      }
    }
  }

  // Remove cars still needing rebuild if team couldn't afford them
  team.cars = team.cars.filter((c) => !c.needsRebuild);

  // 2. Upgrade Housing ONLY when actually needing beds (avoid burning ₵7.8k + ₵580/race on empty Nv4 suites!)
  if (team.housingLevel < 4) {
    const nextH = BALANCE_CONFIG.housing.find((h) => h.level === team.housingLevel + 1);
    const livingNow = getTeamHumans(career, team.teamId, true).length;
    const slotsNow = getTeamHumanSlotLimit(team);
    const wantsBeds =
      team.housingLevel === 1
        ? livingNow >= slotsNow - 1 || team.carSlots >= 2
        : team.housingLevel === 2
          ? livingNow >= slotsNow
          : livingNow >= slotsNow && team.cash >= (nextH?.upgradeCost ?? 99999) + 7500;
    const minCushion = team.housingLevel >= 3 ? 7500 : 4200;
    if (nextH && wantsBeds && team.cash >= nextH.upgradeCost + minCushion) {
      team.cash -= nextH.upgradeCost;
      team.housingLevel = nextH.level;
      pushLeagueNews(
        career,
        `🏠 T${career.seasonNumber}: ${team.code} expandiu o Alojamento para ${nextH.name} (Nv ${nextH.level})!`
      );
    }
  }

  // 3. Unlock 2nd car slot when comfortably rich
  if (team.carSlots < 2 && team.cash >= BALANCE_CONFIG.ai.buySecondSlotThreshold) {
    team.cash -= BALANCE_CONFIG.cars.secondSlotUnlockCost;
    team.carSlots = 2;
    pushLeagueNews(
      career,
      `🏗️ T${career.seasonNumber}: ${team.hudName} (${team.code}) expandiu a garagem para 2 carros!`
    );
  }

  // 4. Buy cars to fill slots (prefer signature team archetypes!)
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

  // 5. Ensure at least 1 dedicated mechanic if team has >=1 car and no mechanic
  const livingCheck = getTeamHumans(career, team.teamId, true);
  if (team.cars.length > 0 && !livingCheck.some((h) => h.role === 'mechanic' || h.role === 'driver_mechanic')) {
    const mech = createWorldHuman(career, rng, {
      tierBias: 'mechanic',
      forcedMechanicSkill: BALANCE_CONFIG.starterMechanicSkillByLevel[team.level] ?? 22,
      teamId: team.teamId,
    });
    bindHumanToTeam(mech, team, 'mechanic', null);
  }

  // Pre-optimize so any existing strong reserves fill open cars BEFORE shopping
  optimizeAiRoster(career, team, false);

  // 6. Hire best affordable drivers for ALL empty car seats!
  const safetyReserve = team.level <= 3 ? 2500 : 1200;
  for (const car of team.cars) {
    const alreadyDriven = getTeamHumans(career, team.teamId, true).some((h) => h.assignedCarId === car.id);
    if (alreadyDriven) continue;

    const livingCount = getTeamHumans(career, team.teamId, true).length;
    const slotCap = getTeamHumanSlotLimit(team);
    if (livingCount >= slotCap) {
      // Sell a weak reserve if cap reached and we need a starter
      const weakRes = getTeamHumans(career, team.teamId, true)
        .filter((h) => h.role === 'reserve')
        .sort((a, b) => a.pp - b.pp)[0];
      if (weakRes) releaseAiHumanToMarket(career, team, weakRes);
    }

    const avail = career.marketListings
      .filter((l) => !l.sold)
      .map((l) => ({ listing: l, human: career.worldHumans[l.humanId] }))
      .filter((x) => x.human && x.human.alive && x.listing.basePrice <= team.cash)
      .sort((a, b) => b.human.pp - a.human.pp);

    if (avail.length > 0) {
      // Rich teams prefer the best PP while keeping safety reserve if possible; desperate teams spend what they have!
      const pick =
        avail.find((x) => team.cash - x.listing.basePrice >= safetyReserve) ??
        avail[0];
      team.cash -= pick.listing.basePrice;
      pick.listing.sold = true;
      pick.listing.boughtByTeamId = team.teamId;
      bindHumanToTeam(pick.human, team, 'driver', car.id);
      pick.human.profile.archetype = car.archetype;
      pick.human.history.push(
        `T${career.seasonNumber}: Contratado pela ${team.code} por ₵${pick.listing.basePrice}.`
      );
      pushLeagueNews(
        career,
        `✍️ T${career.seasonNumber}: ${team.code} contratou ${pick.human.profile.name} (PP ${pick.human.pp}) por ₵${pick.listing.basePrice}.`
      );
    }
  }

  // 6B. SMART ROSTER UPGRADE: Rich AI replaces weak drivers (+8 PP upgrade) while keeping cash reserve!
  const upgradeReserve = team.level <= 3 ? 3200 : 2400;
  for (let swapPass = 0; swapPass < team.cars.length; swapPass++) {
    const curDrivers = getTeamHumans(career, team.teamId, true)
      .filter((h) => h.role === 'driver' && h.assignedCarId)
      .sort((a, b) => a.pp - b.pp);
    const worstDriver = curDrivers[0];
    if (!worstDriver) break;

    const bestMarket = career.marketListings
      .filter((l) => !l.sold)
      .map((l) => ({ listing: l, human: career.worldHumans[l.humanId] }))
      .filter(
        (x) =>
          x.human &&
          x.human.alive &&
          x.human.pp >= worstDriver.pp + 8 &&
          team.cash - x.listing.basePrice >= upgradeReserve
      )
      .sort((a, b) => b.human.pp - a.human.pp)[0];

    if (!bestMarket) break;

    const targetCarId = worstDriver.assignedCarId!;
    const targetCar = team.cars.find((c) => c.id === targetCarId);
    team.cash -= bestMarket.listing.basePrice;
    bestMarket.listing.sold = true;
    bestMarket.listing.boughtByTeamId = team.teamId;
    bindHumanToTeam(bestMarket.human, team, 'driver', targetCarId);
    if (targetCar) bestMarket.human.profile.archetype = targetCar.archetype;
    bestMarket.human.history.push(
      `T${career.seasonNumber}: Contratado como reforço titular da ${team.code} por ₵${bestMarket.listing.basePrice}.`
    );

    // Demote old driver to Reserve if space allows, otherwise sell back to market!
    const livingNow = getTeamHumans(career, team.teamId, true).length;
    if (livingNow <= getTeamHumanSlotLimit(team)) {
      worstDriver.role = 'reserve';
      worstDriver.assignedCarId = null;
    } else {
      releaseAiHumanToMarket(career, team, worstDriver);
    }
    pushLeagueNews(
      career,
      `🔥 T${career.seasonNumber}: ${team.code} melhorou o cockpit com ${bestMarket.human.profile.name} (PP ${bestMarket.human.pp}, substituindo PP ${worstDriver.pp})!`
    );
  }

  // 6C. Rich teams with spare housing slots hire 1 Reserve pilot (or 2nd mechanic) so deaths don't force Chief Mechanic into the car!
  const livingAfterSwaps = getTeamHumans(career, team.teamId, true);
  const hasReserve = livingAfterSwaps.some((h) => h.role === 'reserve');
  if (
    !hasReserve &&
    livingAfterSwaps.length < getTeamHumanSlotLimit(team) &&
    team.cash >= 6800
  ) {
    const reservePick = career.marketListings
      .filter((l) => !l.sold)
      .map((l) => ({ listing: l, human: career.worldHumans[l.humanId] }))
      .filter((x) => x.human && x.human.alive && team.cash - x.listing.basePrice >= 4500)
      .sort((a, b) => b.human.pp - a.human.pp)[0];
    if (reservePick) {
      team.cash -= reservePick.listing.basePrice;
      reservePick.listing.sold = true;
      reservePick.listing.boughtByTeamId = team.teamId;
      bindHumanToTeam(reservePick.human, team, 'reserve', null);
      reservePick.human.history.push(
        `T${career.seasonNumber}: Contratado como Reserva/Desenvolvimento da ${team.code} por ₵${reservePick.listing.basePrice}.`
      );
    }
  }

  // Final roster optimization (now allowing emergency driver_mechanic ONLY if a seat is still genuinely empty!)
  optimizeAiRoster(career, team, true);

  // 7. Smart Rations (protects roster from 3-season lethal malnutrition unless truly desperate!) + Crisis Downsizing
  const teamLivingAfterOpt = getTeamHumans(career, team.teamId, true);
  const maxMalnutrition = teamLivingAfterOpt.reduce((m, h) => Math.max(m, h.malnutritionStage ?? 0), 0);
  if (team.cash > 13000) {
    team.rationLevel = 'premium';
  } else if (team.cash < 1400 && maxMalnutrition < 2) {
    // Only use cheap rations in crisis — pull back to standard before Stage 2 kills the roster (unless deep in debt)!
    team.rationLevel = 'cheap';
  } else if (team.cash < -1000) {
    team.rationLevel = 'cheap';
  } else {
    team.rationLevel = 'standard';
  }

  // AI Crisis Downsizing: if tight on cash & paying heavy facility upkeep, demolish 1 facility (upfront fee)
  if (team.cash < 1800) {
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

  if (!team.sponsor) {
    const unlocked = getUnlockedSponsors(team.fame);
    if (unlocked.length > 0) {
      const chosenBrand = unlocked[unlocked.length - 1];
      team.cash += chosenBrand.signingBonus;
      const offered = drawSponsorClauses(chosenBrand.id, rng);
      team.sponsor = {
        brandId: chosenBrand.id,
        racesRemaining: chosenBrand.durationRaces,
        totalRaces: chosenBrand.durationRaces,
        offeredClauseIds: offered,
        selectedClauseId: offered[0] ?? null,
      };
    }
  }

  // 8. Build / Upgrade Extra HQ Facilities (Training, Marketing, Aesthetics, Gift Shop!) while keeping reserve
  const facOrder: FacilityKey[] =
    alien?.personality === 'media'
      ? ['aesthetics', 'marketing', 'giftshop', 'training']
      : alien?.personality === 'warlord'
        ? ['training', 'giftshop', 'aesthetics', 'marketing']
        : ['giftshop', 'training', 'marketing', 'aesthetics'];
  const facReserve = team.level <= 3 ? 4200 : 3400;
  for (const fKey of facOrder) {
    const curLvl = team.facilities[fKey] ?? 0;
    if (curLvl >= 3) continue;
    const spec = BALANCE_CONFIG.facilities[fKey];
    const cost = (spec.costs as readonly number[])[curLvl] ?? 999999;
    if (team.cash - cost >= facReserve) {
      team.cash -= cost;
      team.facilities[fKey] = (curLvl + 1) as 0 | 1 | 2 | 3;
      pushLeagueNews(
        career,
        `🏛️ T${career.seasonNumber}: ${team.code} inaugurou ${spec.name} Nv ${curLvl + 1} na Sede!`
      );
      break; // Max 1 HQ structure upgrade per offseason so growth is steady and organic
    }
  }

  // 9. Full 7-Upgrade Workshop (up to 2 upgrades per car per offseason, respecting Mechanic Tier!)
  const mech = getTeamChiefMechanic(career, team.teamId);
  if (mech.canInstallUpgrades) {
    const prefUpgrades: UpgradeKey[] =
      alien?.personality === 'media'
        ? ['style', 'chassis', 'engine', 'armor', 'bullets', 'ergonomics', 'ordnance']
        : alien?.personality === 'warlord'
          ? ['armor', 'ordnance', 'bullets', 'engine', 'chassis', 'ergonomics', 'style']
          : ['armor', 'chassis', 'engine', 'ergonomics', 'bullets', 'style', 'ordnance'];

    for (const car of team.cars) {
      let installedOnCar = 0;
      const maxPerCar = team.cash >= 8000 ? 2 : 1;
      for (const uKey of prefUpgrades) {
        if (installedOnCar >= maxPerCar) break;
        const spec = BALANCE_CONFIG.upgrades[uKey];
        const curLvl = car.upgrades[uKey] ?? 0;
        if (curLvl >= spec.maxLevel) continue;
        if (mech.tier < (spec.tierRequiredByLevel[curLvl] ?? 1)) continue;
        const cost = spec.costs[curLvl];
        if (team.cash - cost >= BALANCE_CONFIG.ai.upgradeCashReserve) {
          team.cash -= cost;
          car.upgrades[uKey] = curLvl + 1;
          if (spec.maxHpPerLevel) {
            car.maxHp += spec.maxHpPerLevel;
            car.currentHp = car.maxHp;
          }
          installedOnCar++;
          pushLeagueNews(
            career,
            `⚙️ T${career.seasonNumber}: ${team.code} instalou ${spec.name} Nv ${curLvl + 1} no ${car.label}.`
          );
        }
      }
    }
  }
}

function handleAiBankruptcyIfNeeded(career: CareerState, team: CareerTeamState, logs: string[]): void {
  const usableCars = team.cars.filter((c) => !c.needsRebuild);
  const assignedDrivers = getTeamHumans(career, team.teamId, true).filter(
    (h) => (h.role === 'driver' || h.role === 'driver_mechanic') && h.assignedCarId
  );
  const deeplyInDebt = team.cash <= BALANCE_CONFIG.economy.aiBankruptcyDebtLimit;
  if (usableCars.length > 0 && assignedDrivers.length > 0 && !deeplyInDebt) return;

  // Bankrupt rival -> Oust old owner (Mafia Debt Collection or Insolvent!), appoint 1 of the 10 Backup Aliens!
  const rng = nextRng(career);
  const availableBackups = BACKUP_ALIENS.filter((b) => !career.usedBackupAlienIds.includes(b.id));
  const newAlien = availableBackups.length > 0 ? rng.pick(availableBackups) : rng.pick(BACKUP_ALIENS);
  if (!career.usedBackupAlienIds.includes(newAlien.id)) {
    career.usedBackupAlienIds.push(newAlien.id);
  }
  const oldAlienName = career.aliens[team.ownerAlienId]?.name ?? 'Ex-Dono';
  team.ownerAlienId = newAlien.id;
  team.cash = Math.max(team.cash, 0) + BALANCE_CONFIG.ai.bankruptcyNewOwnerCash;
  const reasonTag = deeplyInDebt ? 'foi levado pelos agiotas por dívida' : 'faliu';
  team.ownerHistory.push(`T${career.seasonNumber}: ${oldAlienName} ${reasonTag}; ${newAlien.name} assumiu a franquia!`);
  logs.push(`💼 FALÊNCIA RIVAL: ${oldAlienName} ${reasonTag} na ${team.hudName} (${team.code}) — ${newAlien.name} assumiu o controle!`);
  pushLeagueNews(
    career,
    `💼 T${career.seasonNumber}: ${oldAlienName} ${reasonTag} na ${team.code} — novo magnata ${newAlien.name} assumiu!`
  );

  // Emergency garage + rookie so the classic franchise stays alive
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
    emergency.history.push(`T${career.seasonNumber}: Contratado na emergência pelo novo dono ${newAlien.name} (${team.code}).`);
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

function queueCareerTitleIfEligible(
  career: CareerState,
  human: WorldHumanRecord,
  category: TitleCategory,
  reason: string,
  rng: SeededRng
): void {
  if (!human.alive || human.profile.earnedTitle) return;
  if (career.pendingTitleChoices.some((p) => p.driverId === human.id)) return;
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
  });
}

export function assignCareerEarnedTitle(career: CareerState, humanId: string, title: string): CareerState {
  const next = cloneCareer(career);
  const human = next.worldHumans[humanId];
  if (!human || next.usedTitles.includes(title)) return next;

  const formatted = formatDriverNames(human.profile.firstName, human.profile.lastName, title);
  human.profile.earnedTitle = title;
  human.profile.name = formatted.name;
  human.profile.shortName = formatted.shortName;
  human.history.push(`👑 T${next.seasonNumber}: Conquistou o Título Único "${title}"!`);
  next.usedTitles.push(title);

  next.pendingTitleChoices = next.pendingTitleChoices
    .filter((p) => p.driverId !== humanId)
    .map((p) => {
      if (!p.options.includes(title)) return p;
      const remaining = p.options.filter((opt) => opt !== title);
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

  for (const t of next.teams) {
    const mech = getTeamChiefMechanic(next, t.teamId);
    for (const h of getTeamHumans(next, t.teamId, true)) {
      if (h.activeConsumables.length > 0) teamUsedConsumable.add(t.teamId);
      const car = t.cars.find((c) => c.id === h.assignedCarId);
      if (car) {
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
  const legendaryLowHpTriggers: string[] = [];
  const rivalTeamsThatKilledPlayer = new Set<string>();
  const rivalTeamsKilledByPlayer = new Set<string>();

  // 1. Update every racing human & their car
  for (const row of rows) {
    const human = next.worldHumans[row.racerId];
    const team = next.teams.find((t) => t.teamId === row.teamId);
    if (!human || !team) continue;

    const car = team.cars.find((c) => c.id === human.assignedCarId);
    if (car && !human.carsDriven.includes(CAR_ARCHETYPES[car.archetype].shortLabel)) {
      human.carsDriven.push(CAR_ARCHETYPES[car.archetype].shortLabel);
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

    // Organic Fame growth
    const fameGain =
      Math.floor(row.audience / 240) + row.kills * 2 + (row.position === 1 && row.alive ? 3 : 0);
    human.profile.skills.fama = clamp(human.profile.skills.fama + fameGain, 0, 100);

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
        const blockFear =
          row.nextTemporaryTrait === 'Medroso' && rng.next() < housing.fearReduction;
        if (!blockFear) {
          human.profile.temporaryTrait = row.nextTemporaryTrait;
          human.profile.temporaryTraitRaces = 2;
          if (row.nextTemporaryTrait === 'Showman') human.seasonShowmanCount += 1;
        }
      }

      human.pp = computeHumanPP(human.profile.skills, human.mecanica);
      human.history.push(
        `T${next.seasonNumber} E${raceMeta.raceNumber} (${raceMeta.trackName}): ${row.position}º • ${row.hp}/${row.maxHp} HP • ${row.kills}K • +${row.championshipPoints}pts`
      );

      // Earned Unique Title checks!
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
        if (human.seasonWins >= 2) {
          queueCareerTitleIfEligible(next, human, 'champion', `${human.seasonWins} vitórias na temporada`, rng);
        } else if (human.kills >= 4 || human.famousKills >= 2) {
          queueCareerTitleIfEligible(next, human, 'killer', `${human.kills} eliminações na carreira`, rng);
        } else if (human.races >= 6 || human.nearDeaths >= 3 || human.luckySaves >= 4) {
          queueCareerTitleIfEligible(
            next,
            human,
            'survivor',
            human.races >= 6 ? `Sobreviveu a ${human.races} corridas` : `Escapou da morte ${human.nearDeaths + human.luckySaves}x`,
            rng
          );
        } else if (human.totalAudience >= 8500 || human.seasonShowmanCount >= 3) {
          queueCareerTitleIfEligible(
            next,
            human,
            'showman',
            `${(human.totalAudience / 1000).toFixed(1)}B de audiência acumulada`,
            rng
          );
        } else if (human.races >= 3 && row.hadHitTaken >= 25 && row.hp <= 15) {
          queueCareerTitleIfEligible(next, human, 'chaos', `Sobreviveu debaixo de fogo com ${row.hp} HP`, rng);
        }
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
    rationsCost: number;
    ammoCost: number;
    mechanicSalaryCost: number;
    housingUpkeepCost: number;
    facilitiesUpkeepCost: number;
    baseNetDelta: number;
    teamRows: PostRaceSummaryRow[];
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

    // Mechanic auto-XP: ALL dedicated mechanics evolve! Dual-role gets +1.
    if (participated) {
      if (mech.dedicatedMechanics.length > 0) {
        for (const dm of mech.dedicatedMechanics) {
          dm.mecanica = clamp(dm.mecanica + BALANCE_CONFIG.mechanics.xpPerRaceWorked, 0, 100);
          dm.pp = computeHumanPP(dm.profile.skills, dm.mecanica);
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

    // Update Team Fame organically (boosted by Marketing Facility!)
    if (participated) {
      const rawFameUp =
        Math.floor(teamAud / BALANCE_CONFIG.economy.teamFameGainFromAudienceDivisor) +
        teamKills * BALANCE_CONFIG.economy.teamFameGainPerKill +
        (teamWon ? BALANCE_CONFIG.economy.teamFameGainPerWin : 0);
      const mktMult = BALANCE_CONFIG.facilities.marketing.fameGainMultiplier[fac.marketing ?? 0];
      const fameUp = Math.round(rawFameUp * mktMult);
      team.fame = clamp(team.fame + fameUp, 0, 100);
    }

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

    // Evaluate Roguelike Sponsor Clause
    let sponsorBonusIncome = 0;
    let sponsorBrandName: string | null = null;
    let sponsorClauseTitle: string | null = null;
    let sponsorClauseSucceeded = false;
    let sponsorDetail = 'Sem patrocinador ativo.';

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
          startingBulletsPerDriver: startingBulletsByDriver,
          rng,
        });
        sponsorBonusIncome = Math.round(evalRes.payout * BALANCE_CONFIG.economy.sponsorPayoutScale);
        sponsorClauseSucceeded = evalRes.succeeded;
        sponsorDetail = evalRes.detail;
      }

      team.sponsor.racesRemaining -= 1;
      if (team.sponsor.racesRemaining <= 0) {
        team.sponsor = null;
      } else {
        const nextOffered = drawSponsorClauses(team.sponsor.brandId, rng);
        team.sponsor.offeredClauseIds = nextOffered;
        team.sponsor.selectedClauseId = nextOffered[0] ?? null;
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
    const netDelta = tvQuotaIncome + giftShopIncome + sponsorBonusIncome - totalCost;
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
        rationsCost,
        ammoCost,
        mechanicSalaryCost,
        housingUpkeepCost,
        facilitiesUpkeepCost,
        baseNetDelta: netDelta,
        teamRows,
      };
    } else {
      // Smart AI between-race maintenance: prefer Reserves before touching Chief Mechanic, repair richer teams cleanly!
      for (const car of team.cars) {
        if (car.needsRebuild) {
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
        } else {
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
      if (!team.sponsor && getTeamHumans(next, team.teamId, true).some((h) => h.assignedCarId)) {
        const unlocked = getUnlockedSponsors(team.fame);
        if (unlocked.length > 0) {
          const b = unlocked[unlocked.length - 1];
          team.cash += b.signingBonus;
          const off = drawSponsorClauses(b.id, rng);
          team.sponsor = {
            brandId: b.id,
            racesRemaining: b.durationRaces,
            totalRaces: b.durationRaces,
            offeredClauseIds: off,
            selectedClauseId: off[0] ?? null,
          };
        }
      }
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
      rationsCost: playerDraft.rationsCost,
      ammoCost: playerDraft.ammoCost,
      mechanicSalaryCost: playerDraft.mechanicSalaryCost,
      housingUpkeepCost: playerDraft.housingUpkeepCost,
      facilitiesUpkeepCost: playerDraft.facilitiesUpkeepCost,
      netDelta: playerDraft.baseNetDelta + satelliteDividendIncome + betPayout - betStake,
      cashAfter: player.cash,
      playerDriverRows: playerDraft.teamRows,
      fallenPlayerHumanIds,
      taunts: taunts.slice(0, 2),
      legendaryLowHpTriggers,
    };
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

  // 1. Season Champion & Team Champion Prizes + Career Milestones
  if (awards.championshipChampion) {
    const champHuman = next.worldHumans[awards.championshipChampion.profile.id];
    if (champHuman) {
      champHuman.championshipSeasons.push(next.seasonNumber);
      champHuman.totalAudience += 200;
      champHuman.history.push(`🏆 T${next.seasonNumber}: CAMPEÃO OFICIAL DO HUMAN DEATH PRIX!`);
      queueCareerTitleIfEligible(
        next,
        champHuman,
        'champion',
        `Campeão da Temporada ${next.seasonNumber}!`,
        rng
      );
      const champTeam = next.teams.find((t) => t.teamId === champHuman.currentTeamId);
      if (champTeam) {
        champTeam.cash += BALANCE_CONFIG.economy.seasonChampionPrizeCash;
        champTeam.allTimeChampionships += 1;
      }
    }
  }
  if (awards.teamChampion) {
    const winTeam = next.teams.find((t) => t.teamId === awards.teamChampion!.teamId);
    if (winTeam) {
      winTeam.cash += BALANCE_CONFIG.economy.teamChampionPrizeCash;
      winTeam.allTimeTeamTitles += 1;
    }
  }

  // 2. Aging (+1 year for EVERY living human!), Natural Old-Age Mortality (80..110) & Year-End Malnutrition Check!
  const oldAgeDeaths: string[] = [];
  const malnutritionDeaths: string[] = [];
  let deathsThisYear = Object.values(next.worldHumans).filter(
    (h) => !h.alive && h.deathSeason === next.seasonNumber
  ).length;
  const malCfg = BALANCE_CONFIG.malnutrition;

  for (const human of Object.values(next.worldHumans)) {
    if (!human.alive) continue;
    human.age += 1;
    if (human.seasonRaces > 0) {
      human.profile.seasonsSurvived += 1;
      if (human.profile.seasonsSurvived >= 3 && human.profile.trait !== 'Veterano') {
        human.history.push(`★ T${next.seasonNumber}: Sobreviveu a ${human.profile.seasonsSurvived} temporadas — ganhou status de Veterano!`);
      }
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

  // 3. Reset offseason chassis cap for cars that survived intact; slight fame decay
  for (const team of next.teams) {
    team.fame = Math.max(0, team.fame - BALANCE_CONFIG.economy.teamFameDecayOffseason);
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
