import type { EngineParts } from './carCatalog';
import type {
  CarModelId,
  CarArchetypeId,
  DriverProfile,
  PostRaceSummaryRow,
  TrainableSkillKey,
} from './types';
import type { ConsumableSpec, FacilityKey, RationLevelId, UpgradeKey } from './balanceConfig';
import type { PendingTitleChoice, SeasonAwards, SeasonRaceRecord, SeasonEndReason, TitleCategory } from './seasonEngine';

export type HumanRole = 'driver' | 'mechanic' | 'reserve' | 'driver_mechanic' | null;
export type HumanStatus = 'active' | 'free_agent' | 'dead';

export interface AlienExecutive {
  id: string;
  name: string;
  title: string;
  speciesTag: string;
  personality: 'media' | 'warlord' | 'sadist' | 'bureaucrat' | 'punk' | 'gambler' | 'occult' | 'scrapper' | 'underdog';
  portraitSeed: number;
  skinColor: string;
  accentColor: string;
  isBackup?: boolean;
  tauntsWin: string[];
  tauntsKillPlayer: string[];
  tauntsLostDriver: string[];
}

export interface WorldHumanRecord {
  id: string;
  profile: DriverProfile;
  mecanica: number; // 0..100 auto-trained when working as mechanic
  age: number; // Starts 18..62, +1/season, old age 80..110
  pp: number; // Gran Turismo style Performance Points (0..99), separate from Fame
  portraitSeed: number;
  scars: number; // Permanent facial bandages/scars when surviving <= 15 HP
  status: HumanStatus;
  currentTeamId: string | null;
  role: HumanRole;
  assignedCarId: string | null;
  roleLockedUntilNextRace: boolean; // Anti-exploit lock: cannot swap Mechanic <-> Driver mid-stage!
  alive: boolean;
  bornSeason: number;
  deathSeason: number | null;
  deathRace: number | null;
  deathCause: string | null;
  pendingXp: number;
  activeConsumables: ConsumableSpec['id'][];
  cheapRationRaces: number; // Cumulative races on cheap industrial rations (recovers on standard/premium)
  malnutritionStage: 0 | 1 | 2 | 3; // 0=OK, 1=Desnutrido, 2=Debilitado, 3=Inanição Crítica

  // Career lifetime stats (NEVER wiped!)
  races: number;
  wins: number;
  podiums: number;
  bestPosition: number | null; // Highest finish position ever achieved (1 = 1st place!)
  kills: number;
  famousKills: number;
  damageDealt: number;
  luckySaves: number;
  nearDeaths: number;
  evadedHazards: number;
  driftTime: number;
  totalAudience: number;
  championshipSeasons: number[];
  earnedTitleCategory?: TitleCategory | null;
  earnedTitleHistory?: string[];
  seasonsWithoutWin?: number;
  everFinishedSeasonTop5?: boolean;
  totalShowmanCount?: number;
  rebuildsCompleted?: number;
  fameHypeSeason?: number;
  teamsRacedFor: string[]; // Team codes/names history
  carsDriven: string[]; // Archetype labels driven
  exPlayerDriver: boolean;
  killedPlayerDrivers: string[]; // Names of player's drivers killed by this human!

  // Current season counters (reset every new season)
  seasonPoints: number;
  seasonRaces: number;
  seasonWins: number;
  seasonPodiums: number;
  seasonKills: number;
  seasonFamousKills: number;
  seasonAudience: number;
  seasonNearDeaths: number;
  seasonLuckySaves: number;
  seasonShowmanCount: number;

  history: string[];
}

export interface GarageCar {
  modelId: CarModelId;
  legacyModelChoice?: boolean;
  engineOverrides?: Partial<EngineParts>;
  id: string;
  teamId: string;
  archetype: CarArchetypeId;
  label: string;
  currentHp: number;
  maxHp: number;
  explosionsThisSeason: number;
  hpCapRatio: number; // 1.0 -> 0.8 -> 0.6 -> 0.45 -> 0.3 -> 0.2 -> 0.1
  needsRebuild: boolean;
  upgrades: Record<UpgradeKey, number>;
}

export interface SponsorClause {
  id: string;
  brandId: string;
  title: string;
  description: string;
  riskTag: 'SEGURA' | 'TÁTICA' | 'ARRISCADA';
  estimatedReward: number;
}

export interface SponsorContractProgress {
  clausesSucceeded: number;
  racesAlive: number;
  totalKills: number;
  totalDamage: number;
  totalDrift: number;
  totalAudience: number;
  totalGridDeaths: number;
  totalMinesAndKills: number;
  top6Finishes: number;
  top4Finishes: number;
  podiums: number;
  wins: number;
  luckyOrEjectCount: number;
  showmanCount: number;
  twoCarsAliveRaces: number;
  usedPremiumRation: boolean;
}

export interface SponsorBrand {
  id: string;
  name: string;
  segment: string;
  slogan: string;
  tier: 1 | 2 | 3;
  minFame: number;
  durationRaces: number;
  signingBonus: number;
  cancelFeePerRace: number;
  contractGoalTitle: string;
  contractGoalDescription: string;
  contractCompletionBonus: number;
  identityTag: string;
  primaryColor: string;
  accentColor: string;
  logoPath: string;
  clauses: SponsorClause[];
}

export interface ActiveSponsorContract {
  brandId: string;
  racesRemaining: number;
  totalRaces: number;
  offeredClauseIds: string[]; // 3 drawn roguelike clauses (1 SEGURA, 1 TÁTICA, 1 ARRISCADA)
  selectedClauseId: string | null;
  progress?: SponsorContractProgress;
}

export interface CareerTeamState {
  teamId: string;
  level: number;
  name: string;
  hudName: string;
  code: string;
  primaryColor: string;
  accentColor: string;
  vibe: string;
  isPlayer: boolean;
  customizable: boolean; // Exclusively true for Level 10 (Dent Garage)
  ownerAlienId: string;
  parentTeamId: string | null; // Reserved for Phase 3C failed-team buyout (+1 satellite team)
  cash: number;
  fame: number;
  carSlots: 1 | 2;
  housingLevel: 1 | 2 | 3 | 4;
  facilities: Record<FacilityKey, 0 | 1 | 2 | 3>;
  rationLevel: RationLevelId;
  sponsor: ActiveSponsorContract | null;
  blockedSponsorBrandId?: string | null; // Dropped after failing contract deliverable (must pick another brand next!)
  renewalOfferBrandId?: string | null; // Completed contract deliverable -> +20% loyalty signing bonus if renewed!
  cars: GarageCar[];
  receivedStarterMechanic?: boolean; // Parity: free starter mechanic ONLY comes with a team's 1st car EVER!

  // Season standings counters
  seasonPoints: number;
  seasonWins: number;
  seasonPodiums: number;
  seasonKills: number;
  seasonAudience: number;
  seasonDriversLost: number;

  // All-time franchise records
  allTimeRaces: number;
  allTimeWins: number;
  allTimeChampionships: number;
  allTimeTeamTitles: number;
  allTimeDriversLost: number;
  ownerHistory: string[];
}

export interface MarketListing {
  humanId: string;
  basePrice: number;
  isAuction: boolean;
  sold: boolean;
  boughtByTeamId: string | null;
}

export type AuctionStage = 'rare_rookie' | 'player_offer' | 'ai_offers' | 'done';

export interface AuctionLot {
  humanId: string;
  sellerTeamId: string | null; // null = Safra da Liga (Fenômeno Raro)
  sellerLabel: string;
  isRareFenomeno: boolean;
  startingBid: number;
}

export interface AuctionState {
  stage: AuctionStage;
  activeLot: AuctionLot | null;
  aiOfferQueue: AuctionLot[];
  playerAuctionedHumanIds: string[];
  currentBid: number;
  highestBidderTeamId: string | null;
  passedTeamIds: string[];
  playerPassed: boolean;
  lotFinished: boolean;
  lotResult: 'pending' | 'sold' | 'failed';
  lastWinnerName: string | null;
  round: number;
  log: string[];
  finished: boolean;
}

export interface PostRaceRivalTaunt {
  alienId: string;
  alienName: string;
  teamCode: string;
  teamName: string;
  primaryColor: string;
  accentColor: string;
  mood: 'mocking' | 'furious' | 'smug';
  message: string;
}

export interface RaceBet {
  racerId: string;
  racerName: string;
  teamCode: string;
  betKind: 'win' | 'podium';
  stake: number;
  odds: number;
}

export interface FranchiseAuctionState {
  targetTeamId: string;
  targetTeamName: string;
  targetTeamCode: string;
  currentBid: number;
  highestBidderTeamId: string | null;
  playerPassed: boolean;
  finished: boolean;
  log: string[];
}

export interface PostRaceFinanceReport {
  raceNumber: number;
  trackName: string;
  tvQuotaIncome: number;
  giftShopIncome: number;
  satelliteDividendIncome: number;
  betStake: number;
  betPayout: number;
  betSummary: string | null;
  sponsorBrandName: string | null;
  sponsorClauseTitle: string | null;
  sponsorClauseSucceeded: boolean;
  sponsorBonusIncome: number;
  sponsorDetail: string;
  contractCompletionBonus?: number;
  contractOutcome?: 'completed' | 'failed' | null;
  contractOutcomeMessage?: string | null;
  rationsCost: number;
  ammoCost: number;
  mechanicSalaryCost: number;
  housingUpkeepCost: number;
  facilitiesUpkeepCost: number;
  netDelta: number;
  cashAfter: number;
  playerDriverRows: PostRaceSummaryRow[];
  fallenPlayerHumanIds: string[];
  miraculousSurvivals?: Array<{
    humanId: string;
    driverName: string;
    message: string;
    cause: string;
  }>;
  taunts: PostRaceRivalTaunt[];
  legendaryLowHpTriggers: string[];
  teamFameDelta?: number;
  teamFameNote?: string;
}

export interface SeasonSummaryHighlight {
  humanId: string;
  name: string;
  teamCode: string;
  teamColor: string;
  valueLabel: string;
  subLabel: string;
}

export interface SeasonEndSummary {
  seasonNumber: number;
  racesCompleted: number;
  totalParticipants: number;
  survivors: number;
  deaths: number;
  survivalRate: number;
  oldAgeDeaths: string[];
  champion: SeasonSummaryHighlight | null;
  teamChampion: {
    teamId: string;
    code: string;
    name: string;
    primaryColor: string;
    points: number;
    wins: number;
    kills: number;
    fame: number;
  } | null;
  topKiller: SeasonSummaryHighlight | null;
  topFame: SeasonSummaryHighlight | null;
  topAudience: SeasonSummaryHighlight | null;
  topWinner: SeasonSummaryHighlight | null;
  teamStandings: Array<{
    teamId: string;
    code: string;
    name: string;
    primaryColor: string;
    accentColor: string;
    isPlayer: boolean;
    points: number;
    wins: number;
    podiums: number;
    kills: number;
    driversLost: number;
    audience: number;
    fame: number;
  }>;
  driverStandings: Array<{
    humanId: string;
    name: string;
    teamCode: string;
    teamColor: string;
    alive: boolean;
    points: number;
    races: number;
    wins: number;
    podiums: number;
    kills: number;
    famousKills: number;
    audience: number;
    fame: number;
    bestPosition: number | null;
    deathCause: string | null;
  }>;
  fallenHumanIds: string[];
}

export interface OffseasonEventLog {
  seasonEnded: number;
  oldAgeDeaths: string[];
  malnutritionDeaths: string[];
  bankruptcies: string[];
  newRookiesCount: number;
  deathsTotal: number;
  avgActiveGridPP: number;
  rareHumanName: string | null;
  rareHumanPP: number | null;
  championName: string | null;
  teamChampionName: string | null;
  playerConstructorRank?: number;
  playerConstructorPrize?: number;
}

export interface FinanceLedgerEntry {
  id: string;
  season: number;
  raceNumber: number | null;
  label: string;
  category: 'race' | 'sponsor' | 'prize' | 'purchase' | 'other';
  income: number;
  expense: number;
  net: number;
  cashAfter: number;
}

export type GameOverReason = 'no_assets' | 'mafia_debt';

export type CareerPhase =
  | 'opening_setup' // Season 1 setup before Race 1 (Market/Auction -> Cars -> Sponsor)
  | 'pre_race' // HQ + Choose Roguelike Sponsor Clause -> Launch Stage
  | 'post_race' // XP allocation + Rival Taunts + Finance + Memorial
  | 'season_transition' // Cinematic time-passage screen (T{X} -> T{X+1}: aging, malnutrition, reset)
  | 'offseason' // Market / Live 3-Phase Auction + Cars + HQ Downgrades -> Start Next Season
  | 'game_over'; // Irreversible bankruptcy or Alien Mafia Loan Shark collection!

export interface CareerState {
  saveVersion: number;
  seed: number;
  rngCounter: number;
  seasonNumber: number; // 1, 2, 3...
  lapsPerRace: number;
  totalRacesPerSeason: number;
  phase: CareerPhase;
  hqUnlocked: boolean; // Unlocked after Race 1 (progressive disclosure!)
  playerTeamId: string;

  // All teams (10 canonical franchises)
  teams: CareerTeamState[];
  // Eternal registry of EVERY human that ever existed in this universe
  worldHumans: Record<string, WorldHumanRecord>;
  // All aliens (10 original + 10 backups)
  aliens: Record<string, AlienExecutive>;
  usedBackupAlienIds: string[];

  // Current season schedule & results
  currentRaceIndex: number;
  seasonCompleted: boolean;
  seasonEndReason: SeasonEndReason | null;
  races: SeasonRaceRecord[];
  lastSeasonAwards: SeasonAwards | null;

  // Unique titles across the entire career universe
  usedTitles: string[];
  pendingTitleChoices: PendingTitleChoice[];

  // Active market / auction / failed franchise auction & pending Lap-1 bet
  marketListings: MarketListing[];
  auction: AuctionState | null;
  franchiseAuction: FranchiseAuctionState | null;
  pendingBet: RaceBet | null;

  // Latest post-race breakdown, league news feed & offseason chronicle
  lastPostRaceReport: PostRaceFinanceReport | null;
  lastOffseasonLog: OffseasonEventLog | null;
  lastSeasonSummary: SeasonEndSummary | null;
  gameOverReason?: GameOverReason | null;
  leagueNews: string[];
  financeHistory?: FinanceLedgerEntry[];

  // Counters
  nextHumanCounter: number;
  nextCarCounter: number;
}

export type AllocateXpAction = {
  humanId: string;
  skill: TrainableSkillKey;
};
