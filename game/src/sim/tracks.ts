import type {
  CustomTrackBlueprint,
  SkyMoodId,
  SpeedZoneName,
  TrackBillboard,
  TrackControlPoint,
  TrackDefinition,
  TrackOilSpot,
  TrackProp,
  TrackSample,
  TrackTheme,
  TrackThemePresetId,
} from './types';
import { clamp } from './data';
import neonParis2068Raw from './tracks/neon-paris-2068.json';

export type Vec2 = TrackControlPoint;

export interface SkyMoodConfig {
  id: SkyMoodId;
  label: string;
  shortLabel: string;
  emoji: string;
  swatch: string;
  skyColor: string;
  fogColor: string;
  fogDensity: number;
  envTop: string;
  envHorizon: string;
  envGround: string;
  envSun: string;
  envIntensity: number;
  sunColor: string;
  sunIntensity: number;
  sunOffset: [number, number, number];
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  rimColor: string;
  rimIntensity: number;
  groundTint: string;
  exposure: number;
  bloomStrength: number;
  bloomThreshold: number;
  emissiveBoost: number;
  lightPoolOpacity: number;
  searchlightOpacity: number;
}

export const SKY_MOOD_PRESETS: Record<SkyMoodId, SkyMoodConfig> = {
  golden_sunset: {
    id: 'golden_sunset',
    label: 'Pôr do Sol Dourado (Oficial)',
    shortLabel: 'Dourado',
    emoji: '🌇',
    swatch: 'linear-gradient(135deg, #4f4280 0%, #ffaf68 100%)',
    skyColor: '#4c3e64',
    fogColor: '#6b5378',
    fogDensity: 0.00016,
    envTop: '#4f4280',
    envHorizon: '#ffaf68',
    envGround: '#46323d',
    envSun: '#ffd499',
    envIntensity: 0.36,
    sunColor: '#ffbe78',
    sunIntensity: 3.25,
    sunOffset: [192, 108, 138],
    hemiSky: '#8d7bc7',
    hemiGround: '#442f3d',
    hemiIntensity: 0.68,
    rimColor: '#4c7eff',
    rimIntensity: 0.06,
    groundTint: '#a69588',
    exposure: 1.15,
    bloomStrength: 0.3,
    bloomThreshold: 1.06,
    emissiveBoost: 1.0,
    lightPoolOpacity: 0.28,
    searchlightOpacity: 0.055,
  },
  purple_dusk: {
    id: 'purple_dusk',
    label: 'Pôr do Sol Roxo Neon',
    shortLabel: 'Roxo',
    emoji: '🌆',
    swatch: 'linear-gradient(135deg, #220d42 0%, #d94fa0 100%)',
    skyColor: '#26123e',
    fogColor: '#431e66',
    fogDensity: 0.00023,
    envTop: '#1f0b3e',
    envHorizon: '#d94fa0',
    envGround: '#2d1638',
    envSun: '#ff96c8',
    envIntensity: 0.44,
    sunColor: '#ff8cc4',
    sunIntensity: 2.7,
    sunOffset: [215, 82, 130],
    hemiSky: '#a463f0',
    hemiGround: '#341744',
    hemiIntensity: 0.78,
    rimColor: '#c04dff',
    rimIntensity: 0.24,
    groundTint: '#917c91',
    exposure: 1.18,
    bloomStrength: 0.44,
    bloomThreshold: 0.96,
    emissiveBoost: 1.4,
    lightPoolOpacity: 0.46,
    searchlightOpacity: 0.09,
  },
  neon_night: {
    id: 'neon_night',
    label: 'Noturno Neon (Luar & LEDs)',
    shortLabel: 'Noturno',
    emoji: '🌙',
    swatch: 'linear-gradient(135deg, #070a1c 0%, #3d2a7a 60%, #ff3fa4 100%)',
    skyColor: '#080b1a',
    fogColor: '#121836',
    fogDensity: 0.00032,
    envTop: '#06091a',
    envHorizon: '#2a1d54',
    envGround: '#0d1020',
    envSun: '#88b4ff',
    envIntensity: 0.4,
    sunColor: '#8cb4ff',
    sunIntensity: 1.45,
    sunOffset: [-165, 145, 130],
    hemiSky: '#435bb8',
    hemiGround: '#1b142c',
    hemiIntensity: 0.62,
    rimColor: '#ff3fa4',
    rimIntensity: 0.26,
    groundTint: '#6f6c7c',
    exposure: 1.14,
    bloomStrength: 0.58,
    bloomThreshold: 0.86,
    emissiveBoost: 2.25,
    lightPoolOpacity: 0.68,
    searchlightOpacity: 0.14,
  },
  blood_dusk: {
    id: 'blood_dusk',
    label: 'Crepúsculo Carmim (Apocalipse)',
    shortLabel: 'Carmim',
    emoji: '🌋',
    swatch: 'linear-gradient(135deg, #2e1033 0%, #ff5e3a 100%)',
    skyColor: '#311427',
    fogColor: '#5e2336',
    fogDensity: 0.00024,
    envTop: '#2c0f32',
    envHorizon: '#ff5e3a',
    envGround: '#381a1e',
    envSun: '#ff8048',
    envIntensity: 0.4,
    sunColor: '#ff7642',
    sunIntensity: 3.1,
    sunOffset: [212, 84, 126],
    hemiSky: '#bc586d',
    hemiGround: '#3d1d24',
    hemiIntensity: 0.68,
    rimColor: '#a855f7',
    rimIntensity: 0.16,
    groundTint: '#9c8277',
    exposure: 1.16,
    bloomStrength: 0.38,
    bloomThreshold: 0.98,
    emissiveBoost: 1.3,
    lightPoolOpacity: 0.4,
    searchlightOpacity: 0.08,
  },
  cyber_twilight: {
    id: 'cyber_twilight',
    label: 'Hora Azul (Twilight Cyber)',
    shortLabel: 'Hora Azul',
    emoji: '🌌',
    swatch: 'linear-gradient(135deg, #0d1838 0%, #4b74d9 100%)',
    skyColor: '#111d3a',
    fogColor: '#1e2e58',
    fogDensity: 0.00025,
    envTop: '#0d1838',
    envHorizon: '#5a4ca8',
    envGround: '#181c30',
    envSun: '#94c8ff',
    envIntensity: 0.44,
    sunColor: '#a8ceff',
    sunIntensity: 2.1,
    sunOffset: [175, 118, 145],
    hemiSky: '#5c84d6',
    hemiGround: '#241d38',
    hemiIntensity: 0.72,
    rimColor: '#38bdf8',
    rimIntensity: 0.22,
    groundTint: '#84889a',
    exposure: 1.16,
    bloomStrength: 0.46,
    bloomThreshold: 0.92,
    emissiveBoost: 1.65,
    lightPoolOpacity: 0.5,
    searchlightOpacity: 0.1,
  },
};

export const SKY_MOOD_ORDER: SkyMoodId[] = [
  'golden_sunset',
  'purple_dusk',
  'neon_night',
  'blood_dusk',
  'cyber_twilight',
];

export const TRACK_THEME_PRESETS: Record<TrackThemePresetId, { label: string; theme: TrackTheme }> = {
  paris: {
    label: 'Paris Dieselpunk (Cinza/Laranja)',
    theme: {
      skyColor: '#0b0c12',
      fogColor: '#0b0c12',
      fogDensity: 0.0011,
      groundBase: '#18161a',
      asphaltBase: '#383842',
      dirtBase: '#332822',
      wallColor: '#3b3836',
      wallCapColor: '#b93822',
      curbPrimary: '#c81d25',
      curbSecondary: '#e5e5e5',
      sunColor: '#ffdfb8',
      hemiSkyColor: '#88a8e6',
      hemiGroundColor: '#2e1f18',
      accentGlowColor: '#ff5500',
    },
  },
  paris_night: {
    label: 'Paris Fim de Tarde (Guia Oficial)',
    theme: {
      skyColor: '#4c3e64',
      fogColor: '#6b5378',
      fogDensity: 0.00016,
      groundBase: '#988a81',
      asphaltBase: '#575058',
      dirtBase: '#8c7e74',
      wallColor: '#a6998f',
      wallCapColor: '#ff52a8',
      curbPrimary: '#d9386b',
      curbSecondary: '#f2ece4',
      sunColor: '#ffbe78',
      hemiSkyColor: '#8d7bc7',
      hemiGroundColor: '#442f3d',
      accentGlowColor: '#ff7b24',
    },
  },
  atacama: {
    label: 'Atacama Deserto (Âmbar/Ferrugem)',
    theme: {
      skyColor: '#1b110c',
      fogColor: '#1e120d',
      fogDensity: 0.001,
      groundBase: '#332016',
      asphaltBase: '#3a3432',
      dirtBase: '#573521',
      wallColor: '#543c2c',
      wallCapColor: '#f59e0b',
      curbPrimary: '#f59e0b',
      curbSecondary: '#18181b',
      sunColor: '#ffbe7a',
      hemiSkyColor: '#d97b43',
      hemiGroundColor: '#3d1e10',
      accentGlowColor: '#ff7b00',
    },
  },
  neotokyo: {
    label: 'Neo-Tokyo Cyberpunk (Azul/Neon)',
    theme: {
      skyColor: '#070b18',
      fogColor: '#070b18',
      fogDensity: 0.00125,
      groundBase: '#0e1628',
      asphaltBase: '#2b3246',
      dirtBase: '#1a2438',
      wallColor: '#252e45',
      wallCapColor: '#00e5ff',
      curbPrimary: '#ff007f',
      curbSecondary: '#00e5ff',
      sunColor: '#b7dcff',
      hemiSkyColor: '#38bdf8',
      hemiGroundColor: '#2b1038',
      accentGlowColor: '#00e5ff',
    },
  },
  spscrap: {
    label: 'SP Scrap Tóxico (Verde Radioativo)',
    theme: {
      skyColor: '#0c120d',
      fogColor: '#0e1610',
      fogDensity: 0.00115,
      groundBase: '#182119',
      asphaltBase: '#333b35',
      dirtBase: '#2c3322',
      wallColor: '#353d34',
      wallCapColor: '#39ff14',
      curbPrimary: '#39ff14',
      curbSecondary: '#18181b',
      sunColor: '#e2ffbf',
      hemiSkyColor: '#7be382',
      hemiGroundColor: '#1f2616',
      accentGlowColor: '#39ff14',
    },
  },
};

export function smoothControlPoints(points: Vec2[], iterations = 1): Vec2[] {
  let pts = points.map((p) => ({ x: p.x, z: p.z }));
  const n = pts.length;
  if (n < 4) return pts;
  for (let it = 0; it < iterations; it++) {
    const next: Vec2[] = [];
    for (let i = 0; i < n; i++) {
      const prev = pts[(i - 1 + n) % n];
      const cur = pts[i];
      const nxt = pts[(i + 1) % n];
      next.push({
        x: Math.round((prev.x * 0.22 + cur.x * 0.56 + nxt.x * 0.22) * 10) / 10,
        z: Math.round((prev.z * 0.22 + cur.z * 0.56 + nxt.z * 0.22) * 10) / 10,
      });
    }
    pts = next;
  }
  return pts;
}

export interface PinchRiskPoint {
  x: number;
  z: number;
  radius: number;
  minSafeRadius: number;
}

export function analyzeTrackPinchRisks(
  points: Vec2[],
  trackWidth: number,
  shoulderWidth: number
): { risks: PinchRiskPoint[]; minRadius: number; minSafeRadius: number } {
  const minSafeRadius = trackWidth * 0.5 + shoulderWidth + 2.5;
  if (points.length < 4) return { risks: [], minRadius: 999, minSafeRadius };
  const sampleCount = 220;
  const pos: Vec2[] = [];
  for (let i = 0; i < sampleCount; i++) {
    pos.push(evalClosedCatmullRom(points, i / sampleCount));
  }
  const risks: PinchRiskPoint[] = [];
  let minRadius = 999;
  for (let i = 0; i < sampleCount; i++) {
    const a = pos[(i - 2 + sampleCount) % sampleCount];
    const b = pos[i];
    const c = pos[(i + 2) % sampleCount];
    const abx = b.x - a.x;
    const abz = b.z - a.z;
    const bcx = c.x - b.x;
    const bcz = c.z - b.z;
    const acx = c.x - a.x;
    const acz = c.z - a.z;
    const lab = Math.hypot(abx, abz);
    const lbc = Math.hypot(bcx, bcz);
    const lac = Math.hypot(acx, acz);
    const area2 = Math.abs(abx * acz - abz * acx);
    if (area2 < 1e-4 || lab < 1e-3 || lbc < 1e-3 || lac < 1e-3) continue;
    const radius = (lab * lbc * lac) / (2 * area2);
    if (radius < minRadius) minRadius = radius;
    if (radius < minSafeRadius) {
      risks.push({ x: b.x, z: b.z, radius, minSafeRadius });
    }
  }
  return { risks, minRadius, minSafeRadius };
}

export function getEffectiveBezierHandles(
  points: TrackControlPoint[],
  index: number
): { inHandle: { x: number; z: number }; outHandle: { x: number; z: number } } {
  const n = points.length;
  const prev = points[(index - 1 + n) % n];
  const cur = points[index];
  const next = points[(index + 1) % n];
  const autoOut = { x: (next.x - prev.x) / 6, z: (next.z - prev.z) / 6 };
  const autoIn = { x: -autoOut.x, z: -autoOut.z };
  return {
    inHandle: cur.inHandle ?? autoIn,
    outHandle: cur.outHandle ?? autoOut,
  };
}

export function evalClosedTrackSpline(points: TrackControlPoint[], tNorm: number): { x: number; z: number } {
  const n = points.length;
  const scaled = (((tNorm % 1) + 1) % 1) * n;
  const i1 = Math.floor(scaled) % n;
  const i2 = (i1 + 1) % n;
  const u = scaled - Math.floor(scaled);

  const pA = points[i1];
  const pB = points[i2];
  const hA = getEffectiveBezierHandles(points, i1).outHandle;
  const hB = getEffectiveBezierHandles(points, i2).inHandle;

  const c1x = pA.x + hA.x;
  const c1z = pA.z + hA.z;
  const c2x = pB.x + hB.x;
  const c2z = pB.z + hB.z;

  const omt = 1 - u;
  const omt2 = omt * omt;
  const omt3 = omt2 * omt;
  const u2 = u * u;
  const u3 = u2 * u;

  return {
    x: omt3 * pA.x + 3 * omt2 * u * c1x + 3 * omt * u2 * c2x + u3 * pB.x,
    z: omt3 * pA.z + 3 * omt2 * u * c1z + 3 * omt * u2 * c2z + u3 * pB.z,
  };
}

function evalClosedCatmullRom(points: Vec2[], tNorm: number): Vec2 {
  return evalClosedTrackSpline(points, tNorm);
}

function classifyZone(absCurvature: number): { zone: SpeedZoneName; speedLimitKmh: number } {
  if (absCurvature < 0.009) return { zone: 'Reta', speedLimitKmh: 330 };
  if (absCurvature < 0.017) return { zone: 'Curva rápida', speedLimitKmh: 222 };
  if (absCurvature < 0.028) return { zone: 'Curva média', speedLimitKmh: 164 };
  if (absCurvature < 0.042) return { zone: 'Curva fechada', speedLimitKmh: 122 };
  return { zone: 'Hairpin', speedLimitKmh: 94 };
}

function buildTrackFromSpline(
  id: string,
  name: string,
  subtitle: string,
  profileTag: string,
  theme: TrackTheme,
  controlPoints: Vec2[],
  trackWidth: number,
  shoulderWidth: number,
  oilSpecs: Array<{ tNorm: number; lateralFraction: number; radius: number }>,
  billboards: TrackBillboard[],
  extraProps: TrackProp[]
): TrackDefinition {
  const denseCount = 1600;
  const densePoints: Vec2[] = [];
  const cumLen: number[] = [0];

  for (let i = 0; i < denseCount; i++) {
    densePoints.push(evalClosedCatmullRom(controlPoints, i / denseCount));
  }
  for (let i = 1; i <= denseCount; i++) {
    const a = densePoints[i - 1];
    const b = densePoints[i % denseCount];
    cumLen.push(cumLen[i - 1] + Math.hypot(b.x - a.x, b.z - a.z));
  }
  const totalLength = cumLen[denseCount];

  const sampleCount = 420;
  const rawPos: Vec2[] = [];
  const sampleS: number[] = [];

  let denseIdx = 0;
  for (let i = 0; i < sampleCount; i++) {
    const targetS = (i / sampleCount) * totalLength;
    while (denseIdx < denseCount - 1 && cumLen[denseIdx + 1] < targetS) denseIdx++;
    const segLen = Math.max(1e-6, cumLen[denseIdx + 1] - cumLen[denseIdx]);
    const alpha = (targetS - cumLen[denseIdx]) / segLen;
    const a = densePoints[denseIdx];
    const b = densePoints[(denseIdx + 1) % denseCount];
    rawPos.push({ x: a.x + (b.x - a.x) * alpha, z: a.z + (b.z - a.z) * alpha });
    sampleS.push(targetS);
  }

  const ds = totalLength / sampleCount;
  const tangents: Vec2[] = [];
  const rights: Vec2[] = [];

  for (let i = 0; i < sampleCount; i++) {
    const prev = rawPos[(i - 1 + sampleCount) % sampleCount];
    const next = rawPos[(i + 1) % sampleCount];
    const dx = next.x - prev.x;
    const dz = next.z - prev.z;
    const len = Math.hypot(dx, dz) || 1;
    const tx = dx / len;
    const tz = dz / len;
    tangents.push({ x: tx, z: tz });
    rights.push({ x: -tz, z: tx });
  }

  const rawCurvature: number[] = [];
  for (let i = 0; i < sampleCount; i++) {
    const prevT = tangents[(i - 2 + sampleCount) % sampleCount];
    const nextT = tangents[(i + 2) % sampleCount];
    const dtx = (nextT.x - prevT.x) / (4 * ds);
    const dtz = (nextT.z - prevT.z) / (4 * ds);
    const r = rights[i];
    rawCurvature.push(dtx * r.x + dtz * r.z);
  }

  const samples: TrackSample[] = [];
  for (let i = 0; i < sampleCount; i++) {
    let sumK = 0;
    for (let k = -3; k <= 3; k++) {
      sumK += rawCurvature[(i + k + sampleCount) % sampleCount];
    }
    const curvature = sumK / 7;
    const { zone, speedLimitKmh } = classifyZone(Math.abs(curvature));
    samples.push({
      s: sampleS[i],
      x: rawPos[i].x,
      y: 0,
      z: rawPos[i].z,
      tx: tangents[i].x,
      tz: tangents[i].z,
      rx: rights[i].x,
      rz: rights[i].z,
      curvature,
      speedLimitKmh,
      zone,
    });
  }

  const oilSpots: TrackOilSpot[] = oilSpecs.map((spec, idx) => {
    const s = (((spec.tNorm % 1) + 1) % 1) * totalLength;
    const sample = sampleTrackAt({ totalLength, samples } as TrackDefinition, s);
    const lateral = spec.lateralFraction * (trackWidth * 0.42);
    return {
      id: idx + 1,
      s,
      lateral,
      radius: spec.radius,
      x: sample.x + sample.rx * lateral,
      z: sample.z + sample.rz * lateral,
    };
  });

  const props: TrackProp[] = [...extraProps];
  const halfTotal = trackWidth * 0.5 + shoulderWidth;
  const poleEvery = Math.floor(sampleCount / 22);
  for (let i = 4; i < sampleCount; i += poleEvery) {
    const sm = samples[i];
    const side = i % (poleEvery * 2) === 0 ? 1 : -1;
    const distFromCenter = halfTotal + 3.2;
    const px = sm.x + sm.rx * side * distFromCenter;
    const pz = sm.z + sm.rz * side * distFromCenter;
    if (isFarFromTrack(px, pz, samples, halfTotal + 1.8)) {
      props.push({
        kind: 'light_pole',
        x: px,
        z: pz,
        scaleX: 1,
        scaleY: 1,
        scaleZ: 1,
        rotationY: Math.atan2(-sm.rx * side, -sm.rz * side),
      });
    }
  }

  // Auto-populate authentic motorsport stadium atmosphere if track has few stadium props:
  // 1) Pit Garages & Main Grandstand along Start/Finish straight!
  const hasPit = props.some((p) => p.kind === 'pit_garage');
  const hasGrandstand = props.some((p) => p.kind === 'grandstand');
  const startSm = samples[0];
  if (!hasPit) {
    const pitDist = halfTotal + 13.5;
    for (const side of [1, -1] as const) {
      const px = startSm.x + startSm.rx * side * pitDist;
      const pz = startSm.z + startSm.rz * side * pitDist;
      if (isFarFromTrack(px, pz, samples, halfTotal + 6.5)) {
        props.push({
          kind: 'pit_garage',
          x: px,
          z: pz,
          scaleX: 12,
          scaleY: 7.5,
          scaleZ: 44,
          rotationY: Math.atan2(startSm.tx, startSm.tz) + (side > 0 ? 0 : Math.PI),
        });
        break;
      }
    }
  }
  if (!hasGrandstand) {
    // Place 3-4 grandstands on clean straight/corner overlooks around the circuit!
    const gsIndices = [
      Math.floor(sampleCount * 0.02),
      Math.floor(sampleCount * 0.28),
      Math.floor(sampleCount * 0.56),
      Math.floor(sampleCount * 0.82),
    ];
    for (const idx of gsIndices) {
      const sm = samples[idx % sampleCount];
      for (const side of [-1, 1] as const) {
        const gsDist = halfTotal + 15.5;
        const gx = sm.x + sm.rx * side * gsDist;
        const gz = sm.z + sm.rz * side * gsDist;
        const clearOfProps = props.every((p) => Math.hypot(p.x - gx, p.z - gz) > 26);
        if (clearOfProps && isFarFromTrack(gx, gz, samples, halfTotal + 8.5)) {
          props.push({
            kind: 'grandstand',
            x: gx,
            z: gz,
            scaleX: 14,
            scaleY: 12,
            scaleZ: 34,
            rotationY: Math.atan2(-sm.rx * side, -sm.rz * side),
          });
          break;
        }
      }
    }
  }

  // 2) Corner-outside Tire Barriers along tight turns (authentic racing readability!)
  const hasTires = props.some((p) => p.kind === 'tire_stack');
  if (!hasTires) {
    for (let i = 8; i < sampleCount; i += 14) {
      const sm = samples[i];
      if (Math.abs(sm.curvature) < 0.022) continue;
      // Outside of turn is opposite to curvature sign!
      const outsideSide = sm.curvature > 0 ? -1 : 1;
      const tDist = halfTotal + 2.6;
      const tx = sm.x + sm.rx * outsideSide * tDist;
      const tz = sm.z + sm.rz * outsideSide * tDist;
      if (isFarFromTrack(tx, tz, samples, halfTotal + 1.2)) {
        props.push({
          kind: 'tire_stack',
          x: tx,
          z: tz,
          scaleX: 1.5,
          scaleY: 1.8,
          scaleZ: 7.0,
          rotationY: Math.atan2(sm.tx, sm.tz),
        });
      }
    }
  }

  // 3) Jumbotron & Broadcast Radar Dish if none present
  if (!props.some((p) => p.kind === 'jumbotron')) {
    const jIdx = Math.floor(sampleCount * 0.42);
    const jSm = samples[jIdx];
    for (const side of [1, -1] as const) {
      const jx = jSm.x + jSm.rx * side * (halfTotal + 14);
      const jz = jSm.z + jSm.rz * side * (halfTotal + 14);
      if (isFarFromTrack(jx, jz, samples, halfTotal + 7)) {
        props.push({
          kind: 'jumbotron',
          x: jx,
          z: jz,
          scaleX: 18,
          scaleY: 18,
          scaleZ: 4,
          rotationY: Math.atan2(-jSm.rx * side, -jSm.rz * side),
        });
        break;
      }
    }
  }
  if (!props.some((p) => p.kind === 'radar_dish')) {
    const rIdx = Math.floor(sampleCount * 0.7);
    const rSm = samples[rIdx];
    for (const side of [1, -1] as const) {
      const rx = rSm.x + rSm.rx * side * (halfTotal + 19);
      const rz = rSm.z + rSm.rz * side * (halfTotal + 19);
      if (isFarFromTrack(rx, rz, samples, halfTotal + 10)) {
        props.push({
          kind: 'radar_dish',
          x: rx,
          z: rz,
          scaleX: 8,
          scaleY: 16,
          scaleZ: 8,
          rotationY: 0,
        });
        break;
      }
    }
  }

  return {
    id,
    name,
    subtitle,
    profileTag,
    theme,
    trackWidth,
    shoulderWidth,
    totalLength,
    samples,
    oilSpots,
    billboards,
    props,
  };
}

function isFarFromTrack(x: number, z: number, samples: TrackSample[], minDist: number): boolean {
  const minDistSq = minDist * minDist;
  for (let i = 0; i < samples.length; i += 2) {
    const dx = x - samples[i].x;
    const dz = z - samples[i].z;
    if (dx * dx + dz * dz < minDistSq) return false;
  }
  return true;
}

export function sampleTrackAt(track: TrackDefinition, sInput: number): TrackSample {
  const len = track.totalLength;
  const s = ((sInput % len) + len) % len;
  const n = track.samples.length;
  const fIdx = (s / len) * n;
  const i0 = Math.floor(fIdx) % n;
  const i1 = (i0 + 1) % n;
  const alpha = fIdx - Math.floor(fIdx);

  const a = track.samples[i0];
  const b = track.samples[i1];

  const tx = a.tx + (b.tx - a.tx) * alpha;
  const tz = a.tz + (b.tz - a.tz) * alpha;
  const tLen = Math.hypot(tx, tz) || 1;
  const utx = tx / tLen;
  const utz = tz / tLen;

  return {
    s,
    x: a.x + (b.x - a.x) * alpha,
    y: 0,
    z: a.z + (b.z - a.z) * alpha,
    tx: utx,
    tz: utz,
    rx: -utz,
    rz: utx,
    curvature: a.curvature + (b.curvature - a.curvature) * alpha,
    speedLimitKmh: a.speedLimitKmh + (b.speedLimitKmh - a.speedLimitKmh) * alpha,
    zone: alpha < 0.5 ? a.zone : b.zone,
  };
}

export function forwardTrackDistance(fromS: number, toS: number, totalLength: number): number {
  return (((toS - fromS) % totalLength) + totalLength) % totalLength;
}

export function shortestSignedTrackDelta(fromS: number, toS: number, totalLength: number): number {
  let diff = toS - fromS;
  if (diff > totalLength * 0.5) diff -= totalLength;
  if (diff < -totalLength * 0.5) diff += totalLength;
  return diff;
}

export interface TrackProjection {
  s: number;
  lateral: number;
  distSq: number;
  sample: TrackSample;
}

export function projectPointToTrack(
  track: TrackDefinition,
  x: number,
  z: number,
  hintS?: number
): TrackProjection {
  const samples = track.samples;
  const n = samples.length;
  let bestIdx = 0;
  let bestDistSq = Infinity;

  const evalRange = (start: number, count: number) => {
    for (let k = 0; k < count; k++) {
      const idx = ((start + k) % n + n) % n;
      const sm = samples[idx];
      const dx = x - sm.x;
      const dz = z - sm.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestDistSq) {
        bestDistSq = d2;
        bestIdx = idx;
      }
    }
  };

  if (hintS !== undefined) {
    const approxIdx = Math.floor(
      ((((hintS % track.totalLength) + track.totalLength) % track.totalLength) / track.totalLength) * n
    );
    evalRange(approxIdx - 22, 45);
    if (bestDistSq > 950) evalRange(0, n);
  } else {
    evalRange(0, n);
  }

  const base = samples[bestIdx];
  const dx = x - base.x;
  const dz = z - base.z;
  const along = dx * base.tx + dz * base.tz;
  const s = (((base.s + along) % track.totalLength) + track.totalLength) % track.totalLength;
  const refined = sampleTrackAt(track, s);
  const rdx = x - refined.x;
  const rdz = z - refined.z;
  const lateral = rdx * refined.rx + rdz * refined.rz;

  return { s, lateral, distSq: rdx * rdx + rdz * rdz, sample: refined };
}

// =========================================================================
// 1. PARIS 2077 / NEON PARIS 2068 — Official User-Crafted Paris Diorama Circuit!
// =========================================================================
export function createParis2077Track(): TrackDefinition {
  const bp = neonParis2068Raw as unknown as CustomTrackBlueprint;
  return buildTrackFromBlueprint({
    ...bp,
    id: 'paris-2077',
    name: bp.name || 'NEON PARIS 2068',
    subtitle: bp.subtitle || 'Circuito Neon nas Ruínas de Paris // 8K Ao Vivo',
    profileTag: bp.profileTag || 'Técnico & Equilibrado',
    useParisKit: true,
    skyMood: bp.skyMood ?? 'neon_night',
  });
}

// =========================================================================
// 2. ATACAMA REFINERY — High-Speed Wasteland Speedway
// =========================================================================
export function createAtacamaRefineryTrack(): TrackDefinition {
  const theme: TrackTheme = {
    skyColor: '#1b110c',
    fogColor: '#1e120d',
    fogDensity: 0.001,
    groundBase: '#332016',
    asphaltBase: '#3a3432',
    dirtBase: '#573521',
    wallColor: '#543c2c',
    wallCapColor: '#f59e0b',
    curbPrimary: '#f59e0b',
    curbSecondary: '#18181b',
    sunColor: '#ffbe7a',
    hemiSkyColor: '#d97b43',
    hemiGroundColor: '#3d1e10',
    accentGlowColor: '#ff7b00',
  };

  // Long full-throttle straights + sweeping fast desert curves + 1 heavy braking hairpin
  const controlPoints: Vec2[] = [
    { x: -165, z: 65 },
    { x: -165, z: -30 },
    { x: -165, z: -120 },
    { x: -115, z: -165 },
    { x: 0, z: -168 },
    { x: 115, z: -162 },
    { x: 175, z: -112 },
    { x: 178, z: -24 },
    { x: 135, z: 22 },
    { x: 58, z: 18 },
    { x: 18, z: -25 },
    { x: -34, z: -18 },
    { x: -44, z: 46 },
    { x: 14, z: 88 },
    { x: 112, z: 96 },
    { x: 158, z: 142 },
    { x: 96, z: 176 },
    { x: -24, z: 172 },
    { x: -126, z: 158 },
    { x: -168, z: 118 },
  ];

  const oilSpecs = [
    { tNorm: 0.16, lateralFraction: 0.3, radius: 4.0 },
    { tNorm: 0.44, lateralFraction: -0.25, radius: 3.8 },
    { tNorm: 0.68, lateralFraction: 0.35, radius: 4.2 },
    { tNorm: 0.88, lateralFraction: -0.3, radius: 3.6 },
  ];

  const billboards: TrackBillboard[] = [
    { x: 0, z: -206, rotationY: 0, title: 'ATACAMA 300', subtitle: 'FULL THROTTLE OR DIE', color: '#f59e0b' },
    { x: 64, z: -64, rotationY: 0.4, title: 'BLOOD MERIDIAN', subtitle: 'WEAPONS TESTING ZONE', color: '#ef4444' },
    { x: -102, z: 74, rotationY: -0.5, title: 'REFINERY 09', subtitle: 'HIGH OCTANE CARNAGE', color: '#fb923c' },
    { x: 40, z: 214, rotationY: 0, title: 'WASTELAND LIVE', subtitle: 'IT IS ONLY HUMANS', color: '#facc15' },
  ];

  const props: TrackProp[] = [
    { kind: 'tank', x: -84, z: -96, scaleX: 18, scaleY: 16, scaleZ: 18, rotationY: 0 },
    { kind: 'tank', x: -36, z: -102, scaleX: 15, scaleY: 14, scaleZ: 15, rotationY: 0 },
    { kind: 'cooling_tower', x: 72, z: -96, scaleX: 16, scaleY: 36, scaleZ: 16, rotationY: 0 },
    { kind: 'chimney', x: 108, z: -84, scaleX: 6, scaleY: 46, scaleZ: 6, rotationY: 0 },
    { kind: 'chimney', x: -108, z: -76, scaleX: 5.5, scaleY: 40, scaleZ: 5.5, rotationY: 0 },
    { kind: 'ruin_block', x: -106, z: 54, scaleX: 34, scaleY: 14, scaleZ: 38, rotationY: 0.15 },
    { kind: 'tank', x: 70, z: 138, scaleX: 11, scaleY: 12, scaleZ: 11, rotationY: 0 },
    { kind: 'ruin_block', x: 218, z: 42, scaleX: 28, scaleY: 20, scaleZ: 64, rotationY: 0 },
    { kind: 'ruin_block', x: -214, z: -20, scaleX: 24, scaleY: 18, scaleZ: 88, rotationY: 0 },
    { kind: 'crane', x: 146, z: -158, scaleX: 6, scaleY: 46, scaleZ: 6, rotationY: -0.7 },
    { kind: 'wreck_pile', x: -62, z: 122, scaleX: 12, scaleY: 5.5, scaleZ: 12, rotationY: 0.8 },
  ];

  return buildTrackFromSpline(
    'atacama-refinery',
    'ATACAMA REFINERY',
    'Deserto Tóxico do Sul // Alta Velocidade & Vácuo',
    'Velocidade Extrema',
    theme,
    controlPoints,
    20.5,
    4.8,
    oilSpecs,
    billboards,
    props
  );
}

// =========================================================================
// 3. NEO-TOKYO FLOODWAY — Narrow Tight Cyberpunk Gauntlet
// =========================================================================
export function createNeoTokyoTrack(): TrackDefinition {
  const theme: TrackTheme = {
    skyColor: '#070b18',
    fogColor: '#070b18',
    fogDensity: 0.00125,
    groundBase: '#0e1628',
    asphaltBase: '#2b3246',
    dirtBase: '#1a2438',
    wallColor: '#252e45',
    wallCapColor: '#00e5ff',
    curbPrimary: '#ff007f',
    curbSecondary: '#00e5ff',
    sunColor: '#b7dcff',
    hemiSkyColor: '#38bdf8',
    hemiGroundColor: '#2b1038',
    accentGlowColor: '#00e5ff',
  };

  // Tighter urban cyber-canal with aggressive S-bends and tight corners where mines & wrecks shine!
  const controlPoints: Vec2[] = [
    { x: -132, z: 52 },
    { x: -132, z: -48 },
    { x: -132, z: -136 },
    { x: -82, z: -164 },
    { x: -34, z: -124 },
    { x: 18, z: -162 },
    { x: 96, z: -156 },
    { x: 146, z: -116 },
    { x: 102, z: -76 },
    { x: 36, z: -76 },
    { x: -28, z: -46 },
    { x: 26, z: -4 },
    { x: 112, z: -14 },
    { x: 158, z: 34 },
    { x: 122, z: 86 },
    { x: 46, z: 68 },
    { x: -10, z: 108 },
    { x: 46, z: 156 },
    { x: -24, z: 174 },
    { x: -106, z: 150 },
    { x: -138, z: 104 },
  ];

  const oilSpecs = [
    { tNorm: 0.14, lateralFraction: -0.25, radius: 3.4 },
    { tNorm: 0.29, lateralFraction: 0.3, radius: 3.5 },
    { tNorm: 0.45, lateralFraction: -0.32, radius: 3.6 },
    { tNorm: 0.61, lateralFraction: 0.25, radius: 3.5 },
    { tNorm: 0.77, lateralFraction: -0.28, radius: 3.7 },
    { tNorm: 0.91, lateralFraction: 0.3, radius: 3.4 },
  ];

  const billboards: TrackBillboard[] = [
    { x: 40, z: -198, rotationY: 0, title: 'NEO-TOKYO 2088', subtitle: 'FLOODWAY DEATH CIRCUIT', color: '#00e5ff' },
    { x: -82, z: 14, rotationY: 0.4, title: 'NO BRAKES', subtitle: 'ONLY RATINGS', color: '#ff007f' },
    { x: 188, z: -46, rotationY: -Math.PI / 2, title: 'KAFKA LOGISTICS', subtitle: 'INSURE YOUR LOSS', color: '#38bdf8' },
    { x: 112, z: 150, rotationY: -0.3, title: 'CYBER CARNAGE', subtitle: 'SPONSOR DROP LIVE', color: '#a855f7' },
  ];

  const props: TrackProp[] = [
    { kind: 'ruin_block', x: -82, z: -46, scaleX: 20, scaleY: 34, scaleZ: 24, rotationY: 0 },
    { kind: 'ruin_block', x: -78, z: 62, scaleX: 24, scaleY: 28, scaleZ: 34, rotationY: 0.1 },
    { kind: 'ruin_block', x: 76, z: -118, scaleX: 26, scaleY: 38, scaleZ: 18, rotationY: 0 },
    { kind: 'ruin_block', x: 184, z: -144, scaleX: 30, scaleY: 44, scaleZ: 30, rotationY: 0 },
    { kind: 'ruin_block', x: 196, z: 96, scaleX: 28, scaleY: 40, scaleZ: 40, rotationY: 0 },
    { kind: 'ruin_block', x: -184, z: -60, scaleX: 28, scaleY: 42, scaleZ: 96, rotationY: 0 },
    { kind: 'ruin_block', x: -184, z: 92, scaleX: 28, scaleY: 32, scaleZ: 68, rotationY: 0 },
    { kind: 'chimney', x: 96, z: 124, scaleX: 5, scaleY: 42, scaleZ: 5, rotationY: 0 },
    { kind: 'crane', x: 180, z: -24, scaleX: 6, scaleY: 48, scaleZ: 6, rotationY: -1.1 },
    { kind: 'jumbotron', x: -84, z: -102, scaleX: 20, scaleY: 20, scaleZ: 4, rotationY: 0.6 },
  ];

  return buildTrackFromSpline(
    'neo-tokyo',
    'NEO-TOKYO FLOODWAY',
    'Canal Submerso Neo-Tokyo // Estreito & Traiçoeiro',
    'Travado & Mortal',
    theme,
    controlPoints,
    17.5,
    3.6,
    oilSpecs,
    billboards,
    props
  );
}

// =========================================================================
// 4. SP SCRAP RING — Chaotic Toxic Bowl & Heavy Drift Arena
// =========================================================================
export function createSPScrapRingTrack(): TrackDefinition {
  const theme: TrackTheme = {
    skyColor: '#0c120d',
    fogColor: '#0e1610',
    fogDensity: 0.00115,
    groundBase: '#182119',
    asphaltBase: '#333b35',
    dirtBase: '#2c3322',
    wallColor: '#353d34',
    wallCapColor: '#39ff14',
    curbPrimary: '#39ff14',
    curbSecondary: '#18181b',
    sunColor: '#e2ffbf',
    hemiSkyColor: '#7be382',
    hemiGroundColor: '#1f2616',
    accentGlowColor: '#39ff14',
  };

  // Fast sweeping outer bowl diving into a chaotic inner oil-slick switchback!
  const controlPoints: Vec2[] = [
    { x: -150, z: 54 },
    { x: -150, z: -50 },
    { x: -120, z: -144 },
    { x: -30, z: -172 },
    { x: 76, z: -162 },
    { x: 156, z: -102 },
    { x: 164, z: -10 },
    { x: 118, z: 50 },
    { x: 46, z: 22 },
    { x: 12, z: -56 },
    { x: -56, z: -58 },
    { x: -64, z: 22 },
    { x: -8, z: 86 },
    { x: 96, z: 120 },
    { x: 54, z: 170 },
    { x: -48, z: 168 },
    { x: -134, z: 130 },
  ];

  const oilSpecs = [
    { tNorm: 0.18, lateralFraction: -0.35, radius: 4.1 },
    { tNorm: 0.36, lateralFraction: 0.32, radius: 4.3 },
    { tNorm: 0.54, lateralFraction: 0.0, radius: 4.0 },
    { tNorm: 0.67, lateralFraction: -0.3, radius: 4.2 },
    { tNorm: 0.82, lateralFraction: 0.35, radius: 4.0 },
    { tNorm: 0.93, lateralFraction: -0.2, radius: 3.8 },
  ];

  const billboards: TrackBillboard[] = [
    { x: 24, z: -206, rotationY: 0, title: 'SP SCRAP RING', subtitle: 'SOBREVIVA SE PUDER', color: '#39ff14' },
    { x: 82, z: -92, rotationY: 0.6, title: 'NAKED CARTEL', subtitle: 'TOXIC OCTANE ZONE', color: '#d4ff00' },
    { x: -196, z: 0, rotationY: Math.PI / 2, title: 'DENT GARAGE', subtitle: 'ZERO BUDGET HEROES', color: '#facc15' },
    { x: 24, z: 206, rotationY: 0, title: 'DEATH PRIX', subtitle: 'DRIFT OR EXPLODE', color: '#ff6b00' },
  ];

  const props: TrackProp[] = [
    { kind: 'cooling_tower', x: -10, z: 10, scaleX: 16, scaleY: 30, scaleZ: 16, rotationY: 0 },
    { kind: 'chimney', x: 84, z: -60, scaleX: 6, scaleY: 42, scaleZ: 6, rotationY: 0 },
    { kind: 'tank', x: 74, z: -36, scaleX: 10, scaleY: 12, scaleZ: 10, rotationY: 0 },
    { kind: 'ruin_block', x: -84, z: -102, scaleX: 28, scaleY: 16, scaleZ: 22, rotationY: 0.4 },
    { kind: 'ruin_block', x: -94, z: 86, scaleX: 26, scaleY: 18, scaleZ: 24, rotationY: -0.3 },
    { kind: 'ruin_block', x: 182, z: 112, scaleX: 34, scaleY: 22, scaleZ: 46, rotationY: 0.1 },
    { kind: 'ruin_block', x: -198, z: -96, scaleX: 26, scaleY: 22, scaleZ: 56, rotationY: 0 },
    { kind: 'crane', x: -120, z: 182, scaleX: 6, scaleY: 42, scaleZ: 6, rotationY: 0.3 },
    { kind: 'wreck_pile', x: 118, z: -14, scaleX: 11, scaleY: 5, scaleZ: 11, rotationY: 0.2 },
  ];

  return buildTrackFromSpline(
    'sp-scrap-ring',
    'SP SCRAP RING',
    'Anel de Sucata Sul-Americano // Óleo & Drift Pesado',
    'Caótico & Drifter',
    theme,
    controlPoints,
    19.5,
    4.4,
    oilSpecs,
    billboards,
    props
  );
}

export const TRACK_CATALOG = [
  { id: 'paris-2077', name: 'Paris 2077', profile: 'Técnico & Equilibrado', build: createParis2077Track },
  { id: 'atacama-refinery', name: 'Atacama Refinery', profile: 'Velocidade Extrema', build: createAtacamaRefineryTrack },
  { id: 'neo-tokyo', name: 'Neo-Tokyo Floodway', profile: 'Travado & Mortal', build: createNeoTokyoTrack },
  { id: 'sp-scrap-ring', name: 'SP Scrap Ring', profile: 'Caótico & Drifter', build: createSPScrapRingTrack },
] as const;

export type TrackId = (typeof TRACK_CATALOG)[number]['id'];

const CUSTOM_TRACKS_STORAGE_KEY = 'mad_earth_custom_tracks_v1';
const trackCache = new Map<string, TrackDefinition>();

export function buildTrackFromBlueprint(bp: CustomTrackBlueprint): TrackDefinition {
  const preset = TRACK_THEME_PRESETS[bp.themePresetId] ?? TRACK_THEME_PRESETS.paris;
  const theme = bp.theme ?? preset.theme;
  const safePts = bp.controlPoints.length >= 4 ? bp.controlPoints : [
    { x: -130, z: 60 },
    { x: -130, z: -90 },
    { x: 0, z: -145 },
    { x: 130, z: -90 },
    { x: 130, z: 60 },
    { x: 0, z: 135 },
  ];
  const built = buildTrackFromSpline(
    bp.id,
    bp.name.toUpperCase(),
    bp.subtitle || 'Circuito Customizado // Editor 3D',
    bp.profileTag || 'Circuito Customizado',
    theme,
    safePts,
    clamp(bp.trackWidth || 19, 15, 25),
    clamp(bp.shoulderWidth || 4.2, 2.5, 6.5),
    bp.oilSpecs ?? [],
    bp.billboards ?? [],
    bp.props ?? []
  );
  if (bp.useParisKit) {
    built.useParisKit = true;
    built.parisAutoPopulate = bp.parisAutoPopulate ?? false;
  }
  if (bp.groundPaint && bp.groundPaint.length > 0) {
    built.groundPaint = bp.groundPaint;
  }
  if (bp.legoCells && bp.legoCells.length > 0) {
    built.legoCells = bp.legoCells;
  }
  if (bp.treeClusters && bp.treeClusters.length > 0) {
    built.treeClusters = bp.treeClusters;
  }
  if (bp.skyMood) {
    built.skyMood = bp.skyMood;
  }
  return built;
}

export function loadCustomTrackBlueprints(): CustomTrackBlueprint[] {
  try {
    const raw = localStorage.getItem(CUSTOM_TRACKS_STORAGE_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? (arr as CustomTrackBlueprint[]) : [];
  } catch {
    return [];
  }
}

export function saveCustomTrackBlueprint(bp: CustomTrackBlueprint): CustomTrackBlueprint[] {
  const existing = loadCustomTrackBlueprints().filter((x) => x.id !== bp.id);
  const next = [bp, ...existing];
  try {
    localStorage.setItem(CUSTOM_TRACKS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota
  }
  trackCache.delete(bp.id);
  return next;
}

export function deleteCustomTrackBlueprint(id: string): CustomTrackBlueprint[] {
  const next = loadCustomTrackBlueprints().filter((x) => x.id !== id);
  try {
    localStorage.setItem(CUSTOM_TRACKS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  trackCache.delete(id);
  return next;
}

export function getAllAvailableTracks(): Array<{ id: string; name: string; profile: string; isCustom?: boolean }> {
  const builtIn = TRACK_CATALOG.map((t) => ({ id: t.id, name: t.name, profile: t.profile, isCustom: false }));
  const custom = loadCustomTrackBlueprints().map((bp) => ({
    id: bp.id,
    name: `★ ${bp.name}`,
    profile: bp.profileTag || 'Customizado',
    isCustom: true,
  }));
  return [...builtIn, ...custom];
}

export function getParisGpNightBlueprint(): CustomTrackBlueprint {
  const bp = JSON.parse(JSON.stringify(neonParis2068Raw)) as CustomTrackBlueprint;
  return {
    ...bp,
    useParisKit: true,
    skyMood: bp.skyMood ?? 'neon_night',
  };
}

export function getBuiltInBlueprint(trackId: string): CustomTrackBlueprint {
  const built = getTrackById(trackId);
  // Downsample track spline back to ~22 editable control points so user can remix any official circuit!
  const step = Math.max(1, Math.floor(built.samples.length / 22));
  const controlPoints: Vec2[] = [];
  for (let i = 0; i < built.samples.length; i += step) {
    controlPoints.push({
      x: Math.round(built.samples[i].x),
      z: Math.round(built.samples[i].z),
    });
  }
  const themePresetId: TrackThemePresetId =
    trackId === 'atacama-refinery'
      ? 'atacama'
      : trackId === 'neo-tokyo'
        ? 'neotokyo'
        : trackId === 'sp-scrap-ring'
          ? 'spscrap'
          : 'paris';

  return {
    id: `custom-${Date.now().toString(36)}`,
    name: `${built.name} REMIX`,
    subtitle: built.subtitle,
    profileTag: built.profileTag,
    themePresetId,
    controlPoints,
    trackWidth: built.trackWidth,
    shoulderWidth: built.shoulderWidth,
    oilSpecs: built.oilSpots.map((o) => ({
      tNorm: o.s / Math.max(1, built.totalLength),
      lateralFraction: clamp(o.lateral / Math.max(1, built.trackWidth * 0.42), -0.8, 0.8),
      radius: o.radius,
    })),
    billboards: built.billboards.map((b) => ({ ...b })),
    props: built.props
      .filter((p) => p.kind !== 'light_pole' && p.kind !== 'tire_stack')
      .map((p) => ({ ...p })),
  };
}

export function getTrackById(trackId: string): TrackDefinition {
  const cached = trackCache.get(trackId);
  if (cached) return cached;
  const custom = loadCustomTrackBlueprints().find((bp) => bp.id === trackId);
  if (custom) {
    const built = buildTrackFromBlueprint(custom);
    trackCache.set(built.id, built);
    return built;
  }
  const entry = TRACK_CATALOG.find((t) => t.id === trackId) ?? TRACK_CATALOG[0];
  const built = entry.build();
  trackCache.set(built.id, built);
  return built;
}

export function getCornerMetrics(track: TrackDefinition, s: number): { curvature: number; severity: number } {
  const sample = sampleTrackAt(track, s);
  return {
    curvature: sample.curvature,
    severity: clamp(Math.abs(sample.curvature) / 0.045, 0, 1),
  };
}
