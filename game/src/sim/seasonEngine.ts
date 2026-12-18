import { titleKey, titleForm } from './titleForms';
import type {
  DriverProfile,
  PostRaceSummaryRow,
  RaceState,
  TrainableSkillKey,
} from './types';
import {
  buildGridAssignments,
  clamp,
  EARNED_TITLES_CATALOG,
  formatDriverNames,
  generateDrivers,
  TEAMS,
  WILDCARD_TEAMS,
} from './data';
import { SeededRng } from './rng';
import { getTrackById, TRACK_CATALOG } from './tracks';
import { simulateRaceHeadless } from './raceEngine';

export type TitleCategory = keyof typeof EARNED_TITLES_CATALOG;

export interface PendingTitleChoice {
  driverId: string;
  driverName: string;
  teamCode: string;
  primaryColor: string;
  category: TitleCategory;
  categoryLabel: string;
  reason: string;
  options: string[];
  isPromotion?: boolean;
  existingTitle?: string | null;
}

export interface SeasonDriverRecord {
  profile: DriverProfile;
  originalStarter: boolean;
  alive: boolean;
  joinedRace: number;
  deathRace: number | null;
  deathCause: string | null;
  races: number;
  wins: number;
  podiums: number;
  kills: number;
  famousKills: number;
  damageDealt: number;
  luckySaves: number;
  nearDeaths: number;
  evadedHazards: number;
  driftTime: number;
  missilesUsed: number;
  minesUsed: number;
  bulletsUsed: number;
  dropsReceived: number;
  championshipPoints: number;
  totalAudience: number;
  evolutionPointsTotal: number;
  showmanCount: number;
  history: string[];
}

export interface SeasonTeamStanding {
  teamId: string;
  level: number;
  name: string;
  hudName: string;
  code: string;
  primaryColor: string;
  accentColor: string;
  carSlots: number;
  points: number;
  wins: number;
  podiums: number;
  kills: number;
  audience: number;
  teamFame: number;
  driversLost: number;
}

export type SeasonEndReason = 'completed' | 'last_survivor' | 'extinction';

export interface SeasonRaceRecord {
  raceNumber: number; // 1..8
  trackId: string;
  trackName: string;
  profileTag: string;
  laps: number;
  raceSeed: number;
  status: 'pending' | 'completed' | 'cancelled';
  startedGridSize?: number;
  winnerName?: string;
  winnerTeamCode?: string;
  deaths?: number;
  survivors?: number;
  totalAudience?: number;
  dropsSpawned?: number;
  summaryRows?: PostRaceSummaryRow[];
}

export interface SeasonAwards {
  championshipChampion: SeasonDriverRecord | null;
  teamChampion: SeasonTeamStanding | null;
  sportChampion: SeasonDriverRecord | null;
  audienceChampion: SeasonDriverRecord | null;
  topKiller: SeasonDriverRecord | null;
  racesCompleted: number;
  totalHumans: number;
  survivors: number;
  deaths: number;
  survivalRate: number;
  mortalityRate: number;
  originalStarters: number;
  originalSurvivors: number;
}

export interface SeasonConfig {
  seed: number;
  gridSize: number;
  lapsPerRace: number;
  totalRaces: number;
}

export interface SeasonState {
  config: SeasonConfig;
  currentRaceIndex: number; // 0..totalRaces-1
  completed: boolean;
  endReason: SeasonEndReason | null;
  races: SeasonRaceRecord[];
  teams: SeasonTeamStanding[];
  drivers: SeasonDriverRecord[];
  usedTitles: string[];
  pendingTitleChoices: PendingTitleChoice[];
  awards: SeasonAwards | null;
  nextDriverCounter: number;
}

const TITLE_CATEGORY_LABELS: Record<TitleCategory, string> = {
  legend: 'Lenda Absoluta (10× Campeão)',
  champion: 'Glória / Campeão',
  survivor: 'Sobrevivente',
  killer: 'Carnificina',
  showman: 'Espetáculo / Mídia',
  chaos: 'Caos da Pista',
  mechanic: 'Mestre da Oficina',
};

export function createSeason(config: SeasonConfig): SeasonState {
  const rng = new SeededRng(config.seed);
  const initialDrivers = generateDrivers(config.gridSize, rng);

  const assignments = buildGridAssignments(config.gridSize);
  const teamSlots = new Map<string, number>();
  for (const a of assignments) {
    teamSlots.set(a.team.id, (teamSlots.get(a.team.id) ?? 0) + 1);
  }

  const allTeamDefs = [...TEAMS, ...WILDCARD_TEAMS];
  const teams: SeasonTeamStanding[] = [];
  for (const def of allTeamDefs) {
    const slots = teamSlots.get(def.id);
    if (!slots) continue;
    teams.push({
      teamId: def.id,
      level: def.level,
      name: def.name,
      hudName: def.hudName,
      code: def.code,
      primaryColor: def.primaryColor,
      accentColor: def.accentColor,
      carSlots: slots,
      points: 0,
      wins: 0,
      podiums: 0,
      kills: 0,
      audience: 0,
      teamFame: Math.max(5, (11 - Math.min(10, def.level)) * 6),
      driversLost: 0,
    });
  }

  const drivers: SeasonDriverRecord[] = initialDrivers.map((profile) => ({
    profile,
    originalStarter: true,
    alive: true,
    joinedRace: 1,
    deathRace: null,
    deathCause: null,
    races: 0,
    wins: 0,
    podiums: 0,
    kills: 0,
    famousKills: 0,
    damageDealt: 0,
    luckySaves: 0,
    nearDeaths: 0,
    evadedHazards: 0,
    driftTime: 0,
    missilesUsed: 0,
    minesUsed: 0,
    bulletsUsed: 0,
    dropsReceived: 0,
    championshipPoints: 0,
    totalAudience: 0,
    evolutionPointsTotal: 0,
    showmanCount: 0,
    history: ['Contratado para a abertura da temporada'],
  }));

  const races: SeasonRaceRecord[] = [];
  for (let i = 0; i < config.totalRaces; i++) {
    const trackMeta = TRACK_CATALOG[i % TRACK_CATALOG.length];
    const trackDef = getTrackById(trackMeta.id);
    races.push({
      raceNumber: i + 1,
      trackId: trackDef.id,
      trackName: trackDef.name,
      profileTag: trackDef.profileTag,
      laps: config.lapsPerRace,
      raceSeed: config.seed + (i + 1) * 7919,
      status: 'pending',
    });
  }

  return {
    config,
    currentRaceIndex: 0,
    completed: false,
    endReason: null,
    races,
    teams,
    drivers,
    usedTitles: [],
    pendingTitleChoices: [],
    awards: null,
    nextDriverCounter: initialDrivers.length + 1,
  };
}

export function getActiveGridDrivers(season: SeasonState): DriverProfile[] {
  return season.drivers
    .filter((d) => d.alive)
    .map((d) => ({
      ...d.profile,
      skills: { ...d.profile.skills },
      perks: [...d.profile.perks],
    }));
}

/**
 * Official Mad Earth Tiebreaker:
 * Championship Points > Kills > Total Audience > Wins > Podiums
 */
export function sortSeasonDrivers(drivers: SeasonDriverRecord[], aliveFirst = false): SeasonDriverRecord[] {
  return [...drivers].sort((a, b) => {
    if (aliveFirst && a.alive !== b.alive) return a.alive ? -1 : 1;
    if (b.championshipPoints !== a.championshipPoints) return b.championshipPoints - a.championshipPoints;
    if (b.kills !== a.kills) return b.kills - a.kills;
    if (b.totalAudience !== a.totalAudience) return b.totalAudience - a.totalAudience;
    if (b.wins !== a.wins) return b.wins - a.wins;
    return b.podiums - a.podiums;
  });
}

export function sortSeasonTeams(teams: SeasonTeamStanding[]): SeasonTeamStanding[] {
  return [...teams].sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (b.kills !== a.kills) return b.kills - a.kills;
    if (b.audience !== a.audience) return b.audience - a.audience;
    return b.wins - a.wins;
  });
}

function spendEvolutionPoints(
  driver: DriverProfile,
  points: number,
  row: PostRaceSummaryRow,
  rng: SeededRng
): void {
  if (points <= 0) return;
  // Strictly the 7 trainable skills — Sorte is FIXED at birth and Fama grows organically!
  const priorities: TrainableSkillKey[] = [];
  if (row.position === 1) priorities.push('velocidade', 'curvas', 'precisao');
  if (row.kills > 0) priorities.push('ataque', 'carisma');
  if (row.hp <= 15 || row.luckySaves > 0) priorities.push('sobrevivencia', 'carisma');
  if (row.evadedHazards >= 3) priorities.push('sobrevivencia', 'precisao');
  if (priorities.length === 0) {
    priorities.push('velocidade', 'curvas', 'precisao', 'estamina', 'ataque', 'sobrevivencia', 'carisma');
  }

  for (let i = 0; i < points; i++) {
    const sk = rng.pick(priorities);
    driver.skills[sk] = clamp(driver.skills[sk] + 1, 0, 100);
  }
}

function queueTitleChoiceIfEligible(
  season: SeasonState,
  rec: SeasonDriverRecord,
  category: TitleCategory,
  reason: string,
  rng: SeededRng
): void {
  if (!rec.alive || rec.profile.earnedTitle) return;
  if (season.pendingTitleChoices.some((p) => p.driverId === rec.profile.id)) return;

  const catalog = EARNED_TITLES_CATALOG[category];
  const available = catalog.filter((t) => !season.usedTitles.includes(t));
  if (available.length === 0) return;

  const shuffled = rng.shuffle([...available]);
  const options = shuffled.slice(0, Math.min(5, shuffled.length));

  season.pendingTitleChoices.push({
    driverId: rec.profile.id,
    driverName: rec.profile.name,
    teamCode: rec.profile.teamCode,
    primaryColor: rec.profile.primaryColor,
    category,
    categoryLabel: TITLE_CATEGORY_LABELS[category],
    reason,
    options,
  });
}

export function assignEarnedTitle(
  season: SeasonState,
  driverId: string,
  title: string
): SeasonState {
  const next = cloneSeasonShallow(season);
  const rec = next.drivers.find((d) => d.profile.id === driverId);
  title=titleKey(title);
  if (!rec || next.usedTitles.includes(title)) return next;

  const display=titleForm(title,rec.profile);
  const formatted = formatDriverNames(rec.profile.firstName, rec.profile.lastName, display);
  rec.profile = {
    ...rec.profile,
    earnedTitle: display,
    name: formatted.name,
    shortName: formatted.shortName,
  };
  rec.history = [...rec.history, `👑 Conquistou o título único "${display}"!`];
  next.usedTitles = [...next.usedTitles, title];
  next.pendingTitleChoices = next.pendingTitleChoices
    .filter((p) => p.driverId !== driverId)
    .map((p) => {
      if (!p.options.includes(title)) return p;
      const remaining = p.options.filter((opt) => opt !== title);
      const fallback = EARNED_TITLES_CATALOG[p.category].find(
        (cand) => !next.usedTitles.includes(cand) && !remaining.includes(cand)
      );
      return {
        ...p,
        options: fallback ? [...remaining, fallback] : remaining,
      };
    })
    .filter((p) => p.options.length > 0);

  if (next.awards) {
    next.awards = computeSeasonAwards(next);
  }
  return next;
}

export function autoAssignPendingTitles(season: SeasonState): SeasonState {
  let current = season;
  const rng = new SeededRng(season.config.seed + season.currentRaceIndex * 431 + 17);
  for (const pending of [...current.pendingTitleChoices]) {
    const available = pending.options.filter((opt) => !current.usedTitles.includes(opt));
    if (available.length > 0) {
      current = assignEarnedTitle(current, pending.driverId, rng.pick(available));
    }
  }
  return current;
}

export function applyRaceResultToSeason(
  season: SeasonState,
  raceIndex: number,
  raceState: RaceState
): SeasonState {
  const next = cloneSeasonShallow(season);
  const raceMeta = next.races[raceIndex];
  if (!raceMeta || raceMeta.status === 'completed') return next;

  const rows = raceState.summary ?? [];
  const rng = new SeededRng(raceMeta.raceSeed + 999);

  let deaths = 0;
  let survivors = 0;

  for (const row of rows) {
    const rec = next.drivers.find((d) => d.profile.id === row.racerId);
    const team = next.teams.find((t) => t.teamId === row.teamId);
    if (!rec) continue;

    rec.races += 1;
    rec.kills += row.kills;
    rec.famousKills += row.famousKills;
    rec.damageDealt += row.damageDealt;
    rec.luckySaves += row.luckySaves;
    rec.evadedHazards += row.evadedHazards;
    rec.driftTime += row.driftTime;
    rec.missilesUsed += row.missilesUsed;
    rec.minesUsed += row.minesUsed;
    rec.bulletsUsed += row.bulletsUsed;
    rec.dropsReceived += row.dropsReceived;
    rec.championshipPoints += row.championshipPoints;
    rec.totalAudience += row.audience;
    if (row.position === 1 && row.alive) rec.wins += 1;
    if (row.position <= 3 && row.alive) rec.podiums += 1;
    if (row.alive && row.hp <= 15) rec.nearDeaths += 1;

    // Organic Fame growth
    const fameGain =
      Math.floor(row.audience / 240) + row.kills * 2 + (row.position === 1 && row.alive ? 3 : 0);
    rec.profile.skills.fama = clamp(rec.profile.skills.fama + fameGain, 0, 100);

    // Update team standing (team keeps all points & fame even when its human dies!)
    if (team) {
      team.points += row.championshipPoints;
      team.kills += row.kills;
      team.audience += row.audience;
      if (row.position === 1 && row.alive) team.wins += 1;
      if (row.position <= 3 && row.alive) team.podiums += 1;
      team.teamFame = clamp(team.teamFame + Math.floor(row.audience / 320) + (row.position === 1 ? 4 : 0), 0, 100);
    }

    if (row.alive) {
      survivors += 1;
      // Spend XP strictly on trainable skills
      spendEvolutionPoints(rec.profile, row.evolutionPoints, row, rng);
      rec.evolutionPointsTotal += row.evolutionPoints;

      // Apply Permanent Survival Perks (once per human)
      for (const perk of row.newPerks) {
        if (!rec.profile.perks.includes(perk)) {
          rec.profile.perks.push(perk);
          if (perk === 'A Sorte Estava do Meu Lado') {
            rec.profile.skills.sorte = clamp(rec.profile.skills.sorte + 3, 0, 100);
            rec.profile.skills.sobrevivencia = clamp(rec.profile.skills.sobrevivencia + 4, 0, 100);
            rec.profile.skills.carisma = clamp(rec.profile.skills.carisma + 4, 0, 100);
          } else if (perk === 'Instinto Selvagem') {
            rec.profile.skills.sobrevivencia = clamp(rec.profile.skills.sobrevivencia + 5, 0, 100);
            rec.profile.skills.precisao = clamp(rec.profile.skills.precisao + 4, 0, 100);
            rec.profile.skills.fama = clamp(rec.profile.skills.fama + 5, 0, 100);
          }
          rec.history.push(`★ E${raceMeta.raceNumber}: Desbloqueou perk "${perk}"`);
        }
      }

      // Tick down & apply Temporary Trait (2 races max)
      if (rec.profile.temporaryTraitRaces > 0) {
        rec.profile.temporaryTraitRaces -= 1;
        if (rec.profile.temporaryTraitRaces === 0) {
          rec.profile.temporaryTrait = null;
        }
      }
      if (row.nextTemporaryTrait) {
        rec.profile.temporaryTrait = row.nextTemporaryTrait;
        rec.profile.temporaryTraitRaces = 2;
        if (row.nextTemporaryTrait === 'Showman') rec.showmanCount += 1;
      }

      rec.history.push(
        `E${raceMeta.raceNumber} (${raceMeta.trackName}): ${row.position}º lugar • ${row.hp}/${row.maxHp} HP • ${row.kills} kill(s) • +${row.championshipPoints} pts`
      );

      // Check Earned Title Unlock Milestones (prestigious & rare: ~5-9 legends per 8-race season!)
      if (!rec.profile.earnedTitle) {
        if (rec.wins >= 2) {
          queueTitleChoiceIfEligible(next, rec, 'champion', `${rec.wins} vitórias na temporada`, rng);
        } else if (rec.kills >= 4 || rec.famousKills >= 2) {
          queueTitleChoiceIfEligible(next, rec, 'killer', `${rec.kills} eliminações no campeonato`, rng);
        } else if (rec.races >= 6 || rec.nearDeaths >= 3 || rec.luckySaves >= 4) {
          queueTitleChoiceIfEligible(
            next,
            rec,
            'survivor',
            rec.races >= 6
              ? `Sobreviveu a ${rec.races} corridas`
              : `Escapou da morte ${rec.nearDeaths + rec.luckySaves}x`,
            rng
          );
        } else if (rec.totalAudience >= 8500 || rec.showmanCount >= 3) {
          queueTitleChoiceIfEligible(
            next,
            rec,
            'showman',
            `${(rec.totalAudience / 1000).toFixed(1)}B de audiência acumulada`,
            rng
          );
        } else if (rec.races >= 3 && row.hadHitTaken >= 25 && row.hp <= 15) {
          queueTitleChoiceIfEligible(next, rec, 'chaos', `Sobreviveu a chuva de balas com ${row.hp} HP`, rng);
        }
      }
    } else if (row.ejectedAlive) {
      survivors += 1;
      rec.nearDeaths += 1;
      rec.history.push(
        `🍀 E${raceMeta.raceNumber} (${raceMeta.trackName}): Carro explodiu na V${row.deathLap ?? '?'}, mas ejetou VIVO dos destroços!`
      );
    } else {
      deaths += 1;
      rec.alive = false;
      rec.deathRace = raceMeta.raceNumber;
      rec.deathCause = row.deathCause;
      rec.history.push(
        `☠ E${raceMeta.raceNumber} (${raceMeta.trackName}): Eliminado na V${row.deathLap ?? '?'} (${row.deathCause})`
      );
      if (team) team.driversLost += 1;
    }
  }

  // Update race record
  const winnerRow = rows.find((r) => r.alive) ?? rows[0];
  raceMeta.status = 'completed';
  raceMeta.startedGridSize = rows.length;
  raceMeta.winnerName = winnerRow?.driverName ?? '-';
  raceMeta.winnerTeamCode = winnerRow?.teamCode ?? '-';
  raceMeta.deaths = deaths;
  raceMeta.survivors = survivors;
  raceMeta.totalAudience = raceState.totalAudience;
  raceMeta.dropsSpawned = raceState.dropsSpawned;
  raceMeta.summaryRows = rows;

  // OFFICIAL RULE: NO mid-season human replacements! New humans can only be bought after the season ends.
  // The grid naturally shrinks race by race until the finale (or early end if <= 1 human remains alive).
  const isLastRace = raceIndex >= next.config.totalRaces - 1;
  const remainingAlive = next.drivers.filter((d) => d.alive).length;
  next.currentRaceIndex = Math.min(next.config.totalRaces, raceIndex + 1);

  if (isLastRace || remainingAlive <= 1) {
    next.completed = true;
    next.endReason =
      remainingAlive === 0 ? 'extinction' : isLastRace ? 'completed' : 'last_survivor';

    // Cancel any unrun stages when grid is exhausted early
    for (let i = raceIndex + 1; i < next.races.length; i++) {
      if (next.races[i].status === 'pending') {
        next.races[i].status = 'cancelled';
      }
    }

    const livingSorted = sortSeasonDrivers(next.drivers.filter((d) => d.alive));
    const champ = livingSorted[0] ?? null;
    if (champ) {
      champ.totalAudience += 200;
      champ.profile.seasonsSurvived += 1;
      champ.history.push(
        next.endReason === 'last_survivor'
          ? '🏆 ÚLTIMO HUMANO VIVO — CAMPEÃO DA TEMPORADA (+200M audiência)'
          : '🏆 CAMPEÃO DA TEMPORADA (+200M audiência de celebração)'
      );
      queueTitleChoiceIfEligible(
        next,
        champ,
        'champion',
        next.endReason === 'last_survivor'
          ? 'Último humano de pé no Mad Earth Grand Prix!'
          : 'Campeão oficial do Mad Earth Grand Prix!',
        rng
      );
    }
    next.awards = computeSeasonAwards(next);
  }

  return next;
}

export function computeSeasonAwards(season: SeasonState): SeasonAwards {
  const living = season.drivers.filter((d) => d.alive);
  const dead = season.drivers.filter((d) => !d.alive);

  const championshipChampion = sortSeasonDrivers(living)[0] ?? null;
  const teamChampion = sortSeasonTeams(season.teams)[0] ?? null;

  const sportChampion =
    [...season.drivers].sort(
      (a, b) =>
        b.wins - a.wins ||
        b.podiums - a.podiums ||
        b.kills - a.kills ||
        b.totalAudience - a.totalAudience
    )[0] ?? null;

  const audienceChampion =
    [...season.drivers].sort((a, b) => b.totalAudience - a.totalAudience)[0] ?? null;

  const topKiller =
    [...season.drivers].sort(
      (a, b) =>
        b.kills - a.kills ||
        b.famousKills - a.famousKills ||
        b.damageDealt - a.damageDealt
    )[0] ?? null;

  const totalHumans = season.drivers.length;
  const survivors = living.length;
  const deaths = dead.length;
  const survivalRate = totalHumans ? (survivors / totalHumans) * 100 : 0;
  const mortalityRate = totalHumans ? (deaths / totalHumans) * 100 : 0;
  const originals = season.drivers.filter((d) => d.originalStarter);
  const originalSurvivors = originals.filter((d) => d.alive).length;
  const racesCompleted = season.races.filter((r) => r.status === 'completed').length;

  return {
    championshipChampion,
    teamChampion,
    sportChampion,
    audienceChampion,
    topKiller,
    racesCompleted,
    totalHumans,
    survivors,
    deaths,
    survivalRate,
    mortalityRate,
    originalStarters: originals.length,
    originalSurvivors,
  };
}

export function simulateNextSeasonRaceHeadless(season: SeasonState): SeasonState {
  if (season.completed || season.currentRaceIndex >= season.races.length) return season;
  const raceMeta = season.races[season.currentRaceIndex];
  const activeDrivers = getActiveGridDrivers(season);
  if (activeDrivers.length <= 1) return season;
  const raceState = simulateRaceHeadless({
    seed: raceMeta.raceSeed,
    gridSize: activeDrivers.length,
    totalLaps: raceMeta.laps,
    trackId: raceMeta.trackId,
    customDrivers: activeDrivers,
  });
  return applyRaceResultToSeason(season, season.currentRaceIndex, raceState);
}

function cloneSeasonShallow(s: SeasonState): SeasonState {
  return {
    ...s,
    races: s.races.map((r) => ({ ...r })),
    teams: s.teams.map((t) => ({ ...t })),
    drivers: s.drivers.map((d) => ({
      ...d,
      profile: {
        ...d.profile,
        skills: { ...d.profile.skills },
        perks: [...d.profile.perks],
      },
      history: [...d.history],
    })),
    usedTitles: [...s.usedTitles],
    pendingTitleChoices: [...s.pendingTitleChoices],
  };
}
