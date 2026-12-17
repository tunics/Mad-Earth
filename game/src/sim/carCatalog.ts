import { CAR_ARCHETYPES } from './data';
import type { CarArchetypeId, CarModelId, CarSpec, CarVisualUpgrades, DriverProfile } from './types';

export const BLOCKS = {
  i4: { label: 'I4', idle: 890, limit: 8000, maxKmh: 245 },
  i6: { label: 'I6', idle: 770, limit: 8000, maxKmh: 282 },
  v8: { label: 'V8', idle: 710, limit: 6500, maxKmh: 270 },
  rotary: { label: '2R', idle: 1080, limit: 9000, maxKmh: 255 },
  diesel: { label: 'I6 Diesel', idle: 620, limit: 3000, maxKmh: 142 },
} as const;

export interface EngineParts {
  block: keyof typeof BLOCKS;
  turbo: 'none' | 'small' | 'large' | 'twin';
  valve: 'blowoff' | 'flutter' | 'silent';
  exhaust: 'stock' | 'sport' | 'open';
  supercharger: boolean;
  cam: boolean;
  intake: boolean;
  antiLag: boolean;
}

interface Model {
  name: string;
  archetype: CarArchetypeId;
  speedDelta?: number;
  gripDelta?: number;
  stock: EngineParts;
  // Each package retains the previous parts unless the next stage replaces them.
  stages: [Partial<EngineParts>, Partial<EngineParts>, Partial<EngineParts>];
}

function stock(block: EngineParts['block'], turbo: EngineParts['turbo'] = 'none'): EngineParts {
  return { block, turbo, valve: turbo === 'none' ? 'silent' : 'blowoff', exhaust: 'stock',
    supercharger: false, cam: false, intake: false, antiLag: false };
}

export const MODELS: Record<CarModelId, Model> = {
  'devil-berlinda': {
    name: 'Devil Berlinda', archetype: 'standard', stock: stock('v8'),
    stages: [{ intake: true, exhaust: 'sport' }, { cam: true, exhaust: 'open' },
      { supercharger: true, cam: false, exhaust: 'sport' }],
  },
  'shark-cheveras': {
    name: 'Shark Cheveras', archetype: 'interceptor', stock: stock('i4', 'small'),
    stages: [{ exhaust: 'sport', intake: true }, { turbo: 'large', valve: 'flutter' },
      { turbo: 'twin', exhaust: 'open', antiLag: true }],
  },
  'sp-sem-piedade': {
    name: 'SP Sem Piedade', archetype: 'showcar', speedDelta: -3, gripDelta: 0.015,
    stock: stock('i6', 'small'),
    stages: [{ exhaust: 'sport' }, { turbo: 'large', intake: true },
      { turbo: 'twin', antiLag: true, exhaust: 'open' }],
  },
  'mira-x9': {
    name: 'Mira X9', archetype: 'showcar', speedDelta: 3, gripDelta: -0.015,
    stock: stock('rotary'),
    stages: [{ exhaust: 'sport', intake: true }, { cam: true, exhaust: 'open' },
      { turbo: 'small', valve: 'flutter' }],
  },
  muricoca: {
    name: 'Muricoca', archetype: 'tank',
    stock: { ...stock('diesel', 'small'), valve: 'silent', exhaust: 'sport' },
    stages: [{ intake: true }, { turbo: 'large' }, { exhaust: 'open' }],
  },
};
export const MODEL_IDS = Object.keys(MODELS) as CarModelId[];
export const isModel = (id: unknown): id is CarModelId =>
  typeof id === 'string' && Object.hasOwn(MODELS, id);

export function defaultModel(arch: CarArchetypeId, team: string, unit: string): CarModelId {
  switch (arch) {
    case 'standard': return 'devil-berlinda';
    case 'tank': return 'muricoca';
    case 'interceptor': return 'shark-cheveras';
    case 'showcar': {
      // Keep the existing team liveries, independent of qualifying, pilot and race RNG.
      if (['bls', 'orn', 'kfk'].includes(team)) return 'mira-x9';
      if (team === 'nkd') return 'sp-sem-piedade';
      let hash = 0;
      for (const ch of team + unit) hash = (31 * hash + ch.charCodeAt(0)) | 0;
      return (hash & 1) ? 'mira-x9' : 'sp-sem-piedade';
    }
  }
}

export function modelSpec(id: CarModelId): CarSpec {
  const model = MODELS[id];
  const base = CAR_ARCHETYPES[model.archetype];
  return { ...base, topSpeedKmh: base.topSpeedKmh + (model.speedDelta ?? 0),
    grip: base.grip + (model.gripDelta ?? 0) };
}

export function modelLabel(id: CarModelId, unit: string) {
  return MODELS[id].name + ' #' + unit.replace(/^car_/, '');
}

const level = (n = 0) => Number.isFinite(n) ? Math.min(3, Math.max(0, Math.round(n))) : 0;

export function engineParts(id: CarModelId, stage: number, overrides?: Partial<EngineParts>): EngineParts {
  const model = MODELS[id];
  const parts = { ...model.stock };
  for (let i = 0; i < level(stage); i++) Object.assign(parts, model.stages[i]);
  if (!overrides) return parts;
  const custom = { ...parts, ...overrides };
  if (custom.block !== parts.block || !['none','small','large','twin'].includes(custom.turbo)
    || !['silent','flutter','blowoff'].includes(custom.valve)
    || !['stock','sport','open'].includes(custom.exhaust)
    || ![custom.supercharger, custom.cam, custom.intake, custom.antiLag].every(v => typeof v === 'boolean')
    || (custom.turbo === 'none' && (custom.antiLag || custom.valve !== 'silent'))
    || (custom.supercharger && (custom.turbo !== 'none' || custom.block !== 'v8'))
    || (custom.block === 'diesel' && custom.antiLag)) {
    throw new Error('Incompatible engine parts for ' + id);
  }
  return custom;
}

export function canFitEngine(id: CarModelId, level: number, parts?: Partial<EngineParts>): boolean {
  if (!parts) return true;
  try { engineParts(id, level, parts); return true; } catch { return false; }
}

export interface CarBuild {
  readonly modelId: CarModelId;
  readonly levels: Readonly<Required<CarVisualUpgrades>>;
  readonly engine: Readonly<EngineParts>;
  readonly showcase: boolean;
}

export function resolveBuild(driver: DriverProfile, entry: number): CarBuild {
  const id = driver.carModelId;
  const modelId = isModel(id) && MODELS[id].archetype === driver.archetype
    ? id : defaultModel(driver.archetype, driver.teamId, driver.id);
  const u = driver.carUpgrades;
  const levels = u ? {
    bullets: level(u.bullets), armor: level(u.armor), style: level(u.style),
    engine: level(u.engine), chassis: level(u.chassis), ordnance: level(u.ordnance),
    ergonomics: level(u.ergonomics),
  } : showcaseLevels(driver, entry);
  return { modelId, levels, engine: engineParts(modelId, levels.engine, driver.engineOverrides), showcase: !u };
}

// Cosmetic packages only. Performance bonuses still come exclusively from carOverrides.
function showcaseLevels(driver: DriverProfile, entry: number): Required<CarVisualUpgrades> {
  const elite = ['BLS','BMD','ORN'].includes(driver.teamCode);
  const mid = ['KFK','SOP','NKD'].includes(driver.teamCode);
  const tank = driver.archetype === 'tank';
  const show = driver.archetype === 'showcar';
  if (elite) return { bullets: tank ? 3 : 2, armor: tank ? 3 : 2, style: show ? 3 : 2,
    engine: driver.archetype === 'interceptor' ? 3 : 2, chassis: 3, ordnance: tank ? 3 : 2, ergonomics: 2 };
  if (mid) return { bullets: 2, armor: tank ? 2 : 1, style: show ? 2 : 1,
    engine: 2, chassis: 2, ordnance: 1, ergonomics: 1 };
  return { bullets: entry % 2 === 0 ? 1 : 0, armor: tank ? 1 : 0, style: show ? 1 : 0,
    engine: entry % 3 === 0 ? 1 : 0, chassis: 1, ordnance: 0, ergonomics: 0 };
}
