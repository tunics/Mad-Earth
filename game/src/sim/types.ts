import type { CarBuild, EngineParts } from './carCatalog';
import type { UpgradeKey } from './balanceConfig';

export type SkillKey =
  | 'velocidade'
  | 'curvas'
  | 'precisao'
  | 'estamina'
  | 'ataque'
  | 'sobrevivencia'
  | 'carisma'
  | 'sorte'
  | 'fama';

export type TrainableSkillKey = Exclude<SkillKey, 'sorte' | 'fama'>;

export type PermanentTraitId =
  | 'Ambicioso'
  | 'Humilde'
  | 'Oportunista'
  | 'Sortudo'
  | 'Calculista'
  | 'Psicopata'
  | 'Vingativo'
  | 'Veterano';

export type TemporaryTraitId = 'Destemido' | 'Medroso' | 'Showman';
export type TraitId = PermanentTraitId | TemporaryTraitId;
export type TraitRarity = 'Comum' | 'Incomum' | 'Raro' | 'Épico';
export type DriverGender = 'M' | 'F';
export type VoiceBankId = 'm1' | 'm2' | 'f1' | 'f2';
export type CarArchetypeId = 'standard' | 'interceptor' | 'tank' | 'showcar';
export type CarModelId =
  | 'devil-berlinda'
  | 'shark-cheveras'
  | 'muricoca'
  | 'sp-sem-piedade'
  | 'mira-x9';

export type CarVisualUpgrades = Partial<Record<UpgradeKey, number>>;

export interface TraitDefinition {
  id: TraitId;
  temporary: boolean;
  rarity?: TraitRarity;
  weight?: number;
  bonus: Partial<Record<SkillKey, number>>;
  penalty: Partial<Record<SkillKey, number>>;
  missilePreference: number; // 0..1
  ai: {
    aggression: number; // additive attack urge
    driftBonus: number; // extra intentional drift in corners
    brakingRisk: number; // >1 brakes later, <1 brakes earlier
    hazardCaution: number; // extra margin avoiding hazards
    minePreference: number; // multiplier on laying mines
    targetStyle: 'leader' | 'famous' | 'wounded' | 'revenge' | 'closest' | 'finisher';
    description: string;
  };
}

export interface CarSpec {
  id: CarArchetypeId;
  name: string;
  shortLabel: string;
  topSpeedKmh: number;
  acceleration: number; // m/s^2
  braking: number; // m/s^2
  grip: number; // multiplier
  massKg: number;
  maxHp: number;
  defense: number;
  missiles: number;
  mines: number;
  bullets: number;
  styleMultiplier: number;
}

export interface TeamDefinition {
  id: string;
  level: number;
  name: string;
  hudName: string;
  code: string;
  primaryColor: string;
  accentColor: string;
  defaultCars: CarArchetypeId[];
  isWildcard?: boolean;
  vibe: string;
}

export interface DriverProfile {
  engineOverrides?: Partial<EngineParts>;
  id: string;
  firstName: string;
  lastName: string;
  gender?: DriverGender;
  voiceBankId?: VoiceBankId;
  voiceDetuneCents?: number; // -80 | 0 | 80 subtle Web Audio pitch variance
  name: string; // "First Last" or 'First "EarnedTitle" Last'
  shortName: string; // "First Last" or 'First "Title"'
  earnedTitle: string | null; // Earned via championship/survival/kills milestones!
  teamId: string;
  teamCode: string;
  teamName: string;
  primaryColor: string;
  accentColor: string;
  archetype: CarArchetypeId;
  carModelId?: CarModelId;
  carUpgrades?: CarVisualUpgrades;
  trait: PermanentTraitId;
  temporaryTrait: TemporaryTraitId | null;
  temporaryTraitRaces: number;
  rarity: TraitRarity;
  skills: Record<SkillKey, number>;
  perks: string[];
  seasonsSurvived: number;
  tempLuckBoost: number;
}

export type SpeedZoneName =
  | 'Reta'
  | 'Curva rápida'
  | 'Curva média'
  | 'Curva fechada'
  | 'Hairpin';

export interface TrackSample {
  s: number;
  x: number;
  y: number;
  z: number;
  tx: number;
  tz: number;
  rx: number;
  rz: number;
  curvature: number;
  speedLimitKmh: number;
  zone: SpeedZoneName;
}

export interface TrackOilSpot {
  id: number;
  s: number;
  lateral: number;
  radius: number;
  x: number;
  z: number;
}

export interface TrackBillboard {
  x: number;
  z: number;
  rotationY: number;
  title: string;
  subtitle: string;
  color: string;
}

export type TrackPropKind =
  | 'cooling_tower'
  | 'ruin_block'
  | 'chimney'
  | 'light_pole'
  | 'tank'
  | 'grandstand'
  | 'grandstand_curve'
  | 'pit_garage'
  | 'jumbotron'
  | 'tire_stack'
  | 'crane'
  | 'radar_dish'
  | 'wreck_pile'
  | 'eiffel_rig'
  | 'arc_de_triomphe'
  | 'seine_river'
  | 'fire_pit'
  | 'paris_quarter'
  | 'paris_kiosk'
  | 'wreck_car'
  | 'barricade'
  | 'burn_barrel'
  | 'custom_glb';

export type GroundBrushMaterial = 'base' | 'asphalt' | 'sidewalk' | 'grass' | 'dirt' | 'sand' | 'water';
export type GroundBrushEdgeMode = 'soft' | 'curb';

export interface GroundPaintStroke {
  x: number;
  z: number;
  radius: number;
  material: GroundBrushMaterial;
  edgeMode?: GroundBrushEdgeMode;
}

export type LegoBlockKind = 'haussmann' | 'ruin';

export interface LegoGridCell {
  gx: number; // Grid column (world X = gx * 20)
  gz: number; // Grid row    (world Z = gz * 20)
  kind: LegoBlockKind;
}

export type TreeBrushVariant = 'park' | 'dead';

export interface TreeBrushCluster {
  x: number;
  z: number;
  radius: number;
  variant: TreeBrushVariant;
  seed: number;
}

export interface TrackProp {
  kind: TrackPropKind;
  x: number;
  z: number;
  scaleX: number;
  scaleY: number;
  scaleZ: number;
  rotationY: number;
  quarterId?: string; // Node name inside paris_quarters.glb (e.g. 'ME_QTR_Courtyard')
  modelUrl?: string; // Optional .glb path inside game/public/models/ (e.g. './models/props/tower.glb')
  color?: string;
}

export type TrackThemePresetId = 'paris' | 'paris_night' | 'atacama' | 'neotokyo' | 'spscrap';

export type SkyMoodId =
  | 'golden_sunset'
  | 'purple_dusk'
  | 'neon_night'
  | 'blood_dusk'
  | 'cyber_twilight';

export interface TrackControlPoint {
  x: number;
  z: number;
  inHandle?: { x: number; z: number };  // Relative Bézier incoming handle (optional; auto Catmull-Rom when omitted)
  outHandle?: { x: number; z: number }; // Relative Bézier outgoing handle (optional; auto Catmull-Rom when omitted)
}

export interface CustomTrackBlueprint {
  id: string;
  name: string;
  subtitle: string;
  profileTag: string;
  themePresetId: TrackThemePresetId;
  theme?: TrackTheme;
  controlPoints: TrackControlPoint[];
  trackWidth: number;
  shoulderWidth: number;
  oilSpecs: Array<{ tNorm: number; lateralFraction: number; radius: number }>;
  billboards: TrackBillboard[];
  props: TrackProp[];
  groundPaint?: GroundPaintStroke[];
  legoCells?: LegoGridCell[];
  treeClusters?: TreeBrushCluster[];
  skyMood?: SkyMoodId;
  useParisKit?: boolean;
  parisAutoPopulate?: boolean;
}

export interface TrackTheme {
  skyColor: string;
  fogColor: string;
  fogDensity: number;
  groundBase: string;
  asphaltBase: string;
  dirtBase: string;
  wallColor: string;
  wallCapColor: string;
  curbPrimary: string;
  curbSecondary: string;
  sunColor: string;
  hemiSkyColor: string;
  hemiGroundColor: string;
  accentGlowColor: string;
}

export interface TrackDefinition {
  id: string;
  name: string;
  subtitle: string;
  profileTag: string;
  theme: TrackTheme;
  trackWidth: number;
  shoulderWidth: number;
  totalLength: number;
  samples: TrackSample[];
  oilSpots: TrackOilSpot[];
  billboards: TrackBillboard[];
  props: TrackProp[];
  groundPaint?: GroundPaintStroke[];
  legoCells?: LegoGridCell[];
  treeClusters?: TreeBrushCluster[];
  skyMood?: SkyMoodId;
  useParisKit?: boolean;
  parisAutoPopulate?: boolean;
}

export type DrivingStatus =
  | 'ACELERANDO'
  | 'FREANDO'
  | 'DRIFT'
  | 'SHOW DRIFT'
  | 'DESVIANDO'
  | 'RODOU!'
  | 'RÉ'
  | 'CAÇANDO'
  | 'FINALIZOU'
  | 'EJETADO!'
  | 'ELIMINADO';

export interface RacerState {
  id: string;
  driver: DriverProfile;
  car: CarSpec;
  build: CarBuild;
  gridSlot: number;
  alive: boolean;
  finished: boolean;
  finishTime: number | null;
  deathTime: number | null;
  deathLap: number | null;
  deathCause: string | null;
  ejectedAlive: boolean;
  ejectionMessage: string | null;
  luckyGraceTimer: number;

  // Position & free-body vehicle motion
  lap: number; // 1..totalLaps
  distance: number; // 0..track.totalLength
  totalDistance: number;
  lateralOffset: number;
  targetLateralOffset: number;
  speedMps: number;
  vx: number;
  vz: number;
  x: number;
  y: number;
  z: number;
  heading: number; // radians around Y (+Z forward)
  angularVel: number;
  steerInput: number; // -1..+1 (+ = left, - = right)
  wheelSteerAngle: number; // visual front-wheel angle including counter-steer!
  throttleInput: number;
  brakeInput: number;
  handbrake: boolean;
  slipAngle: number; // real tire slip angle (radians)
  driftAngle: number;
  inSlipstream: boolean;
  spinAngle: number;
  spinTimer: number;
  spinDirection: number;
  stuckTimer: number;
  reverseTimer: number;
  pitch: number;
  roll: number;
  isBraking: boolean;
  status: DrivingStatus;
  zone: SpeedZoneName;

  // Surface contamination
  tireDirt: number;
  oilOnTires: number;
  oilCooldown: number;
  wallCooldown: number;
  wreckCooldown: number;

  // Combat & vitals
  hp: number;
  maxHp: number;
  missiles: number;
  mines: number;
  bullets: number;
  gunCooldown: number;
  gunBurstRemaining: number;
  gunShotTimer: number;
  gunBarrelSide: number;
  missileCooldown: number;
  mineCooldown: number;
  aiDecisionTimer: number;
  lastAttackerId: string | null;
  lockTargetId: string | null;
  lockProgress: number; // 0..1
  // Phase 3C — Camarote 2.0 Stimuli (limited point-in-time shocks, zero direct steering!)
  stimCharges: number;
  adrenalineTimer: number;
  neuralShockTimer: number;

  // Telemetry & stats
  kills: number;
  famousKills: number;
  damageDealt: number;
  damageTaken: number;
  luckySaves: number;
  evadedHazards: number;
  missilesUsed: number;
  minesUsed: number;
  rearMissileAt?: number;
  bulletsUsed: number;
  dropsReceived: number;
  driftTime: number;
  audience: number;
  hypeMeter: number;
  nearDeath: boolean;
  hadHitTaken: number;
  passedHazardIds: Set<string>;
}

export interface ProjectileState {
  id: number;
  kind: 'bullet' | 'missile';
  ownerId: string;
  ownerTeamId: string;
  targetId: string | null;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  heading: number;
  speed: number;
  damage: number;
  age: number;
  maxAge: number;
  color: string;
}

export interface MineState {
  id: number;
  ownerId: string;
  ownerTeamId: string;
  s: number;
  lateral: number;
  x: number;
  z: number;
  armTimer: number;
  ownerSafeTimer: number;
  armed: boolean;
  detonated: boolean;
}

export interface WreckState {
  id: number;
  racerId: string;
  driverName: string;
  teamCode: string;
  primaryColor: string;
  archetype: CarArchetypeId;
  s: number;
  lateral: number;
  x: number;
  z: number;
  heading: number;
  radius: number;
  createdAt: number;
}

export interface SponsorDropState {
  id: number;
  targetRacerId: string;
  driverName: string;
  teamCode: string;
  rewardKind: 'missile' | 'mines' | 'bullets';
  rewardAmount: number;
  x: number;
  y: number;
  z: number;
  progress: number; // 0..1
  delivered: boolean;
  color: string;
}

export interface VisualBurst {
  id: number;
  kind: 'explosion' | 'hit' | 'lucky' | 'drop' | 'muzzle';
  x: number;
  y: number;
  z: number;
  radius: number;
  color: string;
  age: number;
  maxAge: number;
}

export interface SkidMark {
  id: number;
  x: number;
  z: number;
  heading: number;
  alpha: number;
}

export type RaceEventKind =
  | 'kill'
  | 'famous_kill'
  | 'missile'
  | 'mine'
  | 'lucky_save'
  | 'drop'
  | 'oil'
  | 'wreck_hit'
  | 'camarote'
  | 'race';

export interface RaceEvent {
  id: number;
  time: number;
  lap: number;
  combat?: 'evade' | 'selfMine';
  kind: RaceEventKind;
  text: string;
  accentColor: string;
  focusX?: number;
  focusZ?: number;
  focusRacerId?: string;
}

export interface RacerCarOverride {
  startingHp?: number;
  maxHpBonus?: number;
  defenseBonus?: number;
  bulletsBonus?: number;
  minesBonus?: number;
  missilesBonus?: number;
  topSpeedKmhDelta?: number;
  accelDelta?: number;
  gripDelta?: number;
  styleBonus?: number;
  staminaDrainMultiplier?: number; // <1 slower fatigue, >1 faster fatigue
  audienceMultiplier?: number;
}

export interface RaceConfig {
  seed: number;
  gridSize: number;
  totalLaps: number;
  trackId: string;
  customDrivers?: DriverProfile[];
  carOverrides?: Record<string, RacerCarOverride>;
  alliedTeamPairs?: Array<[string, string]>;
}

export interface PostRaceSummaryRow {
  position: number;
  gridSlot?: number;
  racerId: string;
  driverName: string;
  nickname: string;
  teamId: string;
  teamCode: string;
  teamName: string;
  primaryColor: string;
  archetype: CarArchetypeId;
  carModelId?: CarModelId;
  carUpgrades?: CarVisualUpgrades;
  trait: PermanentTraitId;
  temporaryTrait: TemporaryTraitId | null;
  alive: boolean;
  hp: number;
  maxHp: number;
  kills: number;
  famousKills: number;
  damageDealt: number;
  luckySaves: number;
  evadedHazards: number;
  driftTime: number;
  hadHitTaken: number;
  missilesUsed: number;
  minesUsed: number;
  bulletsUsed: number;
  dropsReceived: number;
  audience: number;
  championshipPoints: number;
  evolutionPoints: number;
  nextTemporaryTrait: TemporaryTraitId | null;
  newPerks: string[];
  deathLap: number | null;
  deathCause: string | null;
  ejectedAlive?: boolean;
  ejectionMessage?: string | null;
}

// Optional presentation events. Only the live client attaches a queue, drained each frame.
export type TrackCue =
  | { kind: 'contact' | 'wall' | 'wreck'; racer: RacerState; other?: RacerState; speed: number }
  | { kind: 'launch' | 'deploy'; racer: RacerState }
  | { kind: 'hit' | 'deflect' | 'evade' | 'blast'; x: number; z: number; id: number; target?: string };

export interface RaceState {
  trackCues?: TrackCue[];
  scraping?: Map<string, number>;
  config: RaceConfig;
  track: TrackDefinition;
  elapsed: number;
  finished: boolean;
  racers: RacerState[];
  projectiles: ProjectileState[];
  mines: MineState[];
  wrecks: WreckState[];
  drops: SponsorDropState[];
  bursts: VisualBurst[];
  skidMarks: SkidMark[];
  events: RaceEvent[];
  totalAudience: number;
  weaponsUnlocked: boolean;
  dropsSpawned: number;
  maxDropsPerRace: number;
  dropCheckTimer: number;
  globalDropCooldown: number;
  nextEntityId: number;
  camaroteRacerId: string | null;
  camaroteAutoFire: boolean;
  summary: PostRaceSummaryRow[] | null;
}
