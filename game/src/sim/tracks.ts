import type {
  CustomTrackBlueprint,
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

export type Vec2 = TrackControlPoint;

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
// 1. PARIS 2077 — Dieselpunk Technical Classic
// =========================================================================
export function createParis2077Track(): TrackDefinition {
  const theme: TrackTheme = {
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
  };

  const controlPoints: Vec2[] = [
    { x: -140, z: 32 },
    { x: -140, z: -38 },
    { x: -140, z: -112 },
    { x: -120, z: -158 },
    { x: -58, z: -168 },
    { x: 26, z: -168 },
    { x: 96, z: -158 },
    { x: 118, z: -124 },
    { x: 88, z: -94 },
    { x: 22, z: -94 },
    { x: -38, z: -88 },
    { x: -72, z: -52 },
    { x: -70, z: 12 },
    { x: -24, z: 50 },
    { x: 34, z: 42 },
    { x: 84, z: -4 },
    { x: 126, z: -58 },
    { x: 164, z: -48 },
    { x: 158, z: 2 },
    { x: 186, z: 36 },
    { x: 152, z: 74 },
    { x: 146, z: 120 },
    { x: 132, z: 162 },
    { x: 76, z: 168 },
    { x: 14, z: 132 },
    { x: -42, z: 112 },
    { x: -86, z: 148 },
    { x: -146, z: 170 },
    { x: -186, z: 140 },
    { x: -178, z: 90 },
    { x: -146, z: 68 },
  ];

  const oilSpecs = [
    { tNorm: 0.08, lateralFraction: -0.35, radius: 3.6 },
    { tNorm: 0.21, lateralFraction: 0.3, radius: 4.1 },
    { tNorm: 0.34, lateralFraction: -0.25, radius: 3.5 },
    { tNorm: 0.48, lateralFraction: 0.38, radius: 3.8 },
    { tNorm: 0.62, lateralFraction: -0.3, radius: 3.9 },
    { tNorm: 0.76, lateralFraction: 0.28, radius: 4.0 },
    { tNorm: 0.89, lateralFraction: -0.32, radius: 3.7 },
  ];

  const billboards: TrackBillboard[] = [
    { x: 12, z: -130, rotationY: 0, title: 'FRANCA 2077', subtitle: 'MAD EARTH GRAND PRIX', color: '#ff4d94' },
    { x: 16, z: -34, rotationY: -0.25, title: 'NO FUTURE', subtitle: 'ONLY FUEL', color: '#a855f7' },
    { x: 208, z: -24, rotationY: -Math.PI / 2, title: 'NEO DIESEL', subtitle: 'LIVE GALACTIC FEED', color: '#39ff14' },
    { x: 194, z: 112, rotationY: -Math.PI / 2, title: 'RUST & GLORY', subtitle: 'SPONSORED BY BLS', color: '#ff6b00' },
    { x: -10, z: 176, rotationY: 0, title: 'LAST LAP', subtitle: 'LAST BREATH', color: '#00e5ff' },
    { x: -186, z: -120, rotationY: Math.PI / 2, title: 'DIESEL RUN', subtitle: 'IT IS ONLY HUMANS', color: '#ef4444' },
  ];

  const props: TrackProp[] = [
    { kind: 'cooling_tower', x: -16, z: -18, scaleX: 18, scaleY: 32, scaleZ: 18, rotationY: 0.2 },
    { kind: 'tank', x: 14, z: -2, scaleX: 9, scaleY: 11, scaleZ: 9, rotationY: 0 },
    { kind: 'tank', x: 30, z: -6, scaleX: 7, scaleY: 9, scaleZ: 7, rotationY: 0.4 },
    { kind: 'ruin_block', x: -12, z: -56, scaleX: 22, scaleY: 12, scaleZ: 14, rotationY: 0.08 },
    { kind: 'ruin_block', x: -182, z: -18, scaleX: 22, scaleY: 16, scaleZ: 88, rotationY: 0 },
    { kind: 'chimney', x: -196, z: -142, scaleX: 6, scaleY: 42, scaleZ: 6, rotationY: 0 },
    { kind: 'chimney', x: -202, z: 24, scaleX: 5, scaleY: 34, scaleZ: 5, rotationY: 0 },
    { kind: 'ruin_block', x: 162, z: -150, scaleX: 36, scaleY: 22, scaleZ: 28, rotationY: 0.1 },
    { kind: 'chimney', x: 188, z: -166, scaleX: 6, scaleY: 44, scaleZ: 6, rotationY: 0 },
    { kind: 'ruin_block', x: 74, z: 82, scaleX: 30, scaleY: 16, scaleZ: 24, rotationY: -0.25 },
    { kind: 'ruin_block', x: 24, z: 88, scaleX: 24, scaleY: 13, scaleZ: 18, rotationY: 0.18 },
    { kind: 'ruin_block', x: -116, z: -214, scaleX: 58, scaleY: 20, scaleZ: 26, rotationY: 0 },
    { kind: 'ruin_block', x: 38, z: -216, scaleX: 74, scaleY: 24, scaleZ: 26, rotationY: 0.03 },
    { kind: 'ruin_block', x: -64, z: 210, scaleX: 68, scaleY: 18, scaleZ: 28, rotationY: -0.04 },
    { kind: 'crane', x: 112, z: -206, scaleX: 6, scaleY: 44, scaleZ: 6, rotationY: 0.6 },
    { kind: 'wreck_pile', x: -46, z: 18, scaleX: 10, scaleY: 5, scaleZ: 10, rotationY: 0.4 },
  ];

  return buildTrackFromSpline(
    'paris-2077',
    'PARIS 2077',
    'Setor Industrial França // Ruínas Dieselpunk',
    'Técnico & Equilibrado',
    theme,
    controlPoints,
    19,
    4.2,
    oilSpecs,
    billboards,
    props
  );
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
  // Compacted (~1.75 km, < 2 km) Champs-Elysees / Arc de Triomphe / Park / Eiffel 8K Rig / Seine River circuit!
  // Clockwise layout inspired by the Paris GP concept art:
  // - Long Champs-Elysees straight East from the Arc de Triomphe roundabout
  // - Technical sweeping S-curves through the North-East park sector
  // - Fast descent along the Seine River wrapping around the Eiffel Tower 8K Broadcast Rig
  // - Southern sweeping chicane returning West along Champs-Elysees back around the Arc!
  const controlPoints: Vec2[] = [
    { x: -154, z: -26 },
    { x: -82, z: -22 },
    { x: 4, z: -18 },
    { x: 52, z: -36 },
    { x: 34, z: -78 },
    { x: 74, z: -112 },
    { x: 118, z: -156 },
    { x: 174, z: -158 },
    { x: 198, z: -120 },
    { x: 152, z: -84 },
    { x: 152, z: -32 },
    { x: 186, z: 18 },
    { x: 196, z: 96 },
    { x: 186, z: 160 },
    { x: 132, z: 176 },
    { x: 74, z: 144 },
    { x: 30, z: 116 },
    { x: 36, z: 66 },
    { x: 4, z: 32 },
    { x: -78, z: 30 },
    { x: -154, z: 34 },
    { x: -198, z: 26 },
    { x: -214, z: 4 },
    { x: -198, z: -18 },
  ];

  const trackWidth = 18.5;
  const shoulderWidth = 3.8;

  const props: TrackProp[] = [
    // Iconic hero landmark anchors (new Chunky Golden-Hour Arc de Triomphe & Eiffel 8K Rig!)
    { kind: 'arc_de_triomphe', x: -172, z: 4, scaleX: 1, scaleY: 1, scaleZ: 1, rotationY: Math.PI / 2 },
    { kind: 'eiffel_rig', x: 118, z: 74, scaleX: 1, scaleY: 1, scaleZ: 1, rotationY: 0.72 },

    // Explicit user-editable Grandstands (Straight & Curved — zero hidden procedural grandstands!)
    { kind: 'grandstand', x: -12, z: -46, scaleX: 14, scaleY: 12, scaleZ: 32, rotationY: 0 },
    { kind: 'grandstand', x: -56, z: 54, scaleX: 14, scaleY: 12, scaleZ: 32, rotationY: Math.PI },
    { kind: 'grandstand_curve', x: -214, z: -42, scaleX: 14, scaleY: 12, scaleZ: 22, rotationY: 0.72 },
    { kind: 'grandstand_curve', x: -222, z: 44, scaleX: 14, scaleY: 12, scaleZ: 22, rotationY: 2.38 },
    { kind: 'grandstand', x: 144, z: -186, scaleX: 14, scaleY: 12, scaleZ: 32, rotationY: 0 },

    // Post-apocalyptic Parisian street life props (kiosks, abandoned cars, barricades & burning barrels!)
    { kind: 'paris_kiosk', x: -144, z: -44, scaleX: 4.5, scaleY: 6, scaleZ: 4.5, rotationY: 0.2 },
    { kind: 'paris_kiosk', x: -100, z: 4, scaleX: 4.5, scaleY: 6, scaleZ: 4.5, rotationY: -0.4 },
    { kind: 'wreck_car', x: -134, z: 48, scaleX: 2.2, scaleY: 2, scaleZ: 4.6, rotationY: 1.32 },
    { kind: 'wreck_car', x: -64, z: -46, scaleX: 2.2, scaleY: 2, scaleZ: 4.6, rotationY: -1.78 },
    { kind: 'wreck_car', x: -162, z: -56, scaleX: 2.2, scaleY: 2, scaleZ: 4.6, rotationY: 0.55 },
    { kind: 'barricade', x: -72, z: -46, scaleX: 6, scaleY: 2, scaleZ: 2.5, rotationY: 0.15 },
    { kind: 'barricade', x: -102, z: 48, scaleX: 6, scaleY: 2, scaleZ: 2.5, rotationY: 3.0 },
    { kind: 'burn_barrel', x: -78, z: -48, scaleX: 2, scaleY: 2.2, scaleZ: 2, rotationY: 0.4 },
    { kind: 'burn_barrel', x: -116, z: 50, scaleX: 2, scaleY: 2.2, scaleZ: 2, rotationY: -0.6 },
  ];

  const billboards: TrackBillboard[] = [
    { x: 34, z: -58, rotationY: 0.25, title: 'PARIS GP', subtitle: 'CHAMPS-ÉLYSÉES 8K', color: '#ff3fa4' },
    { x: 112, z: -186, rotationY: 0.25, title: 'LITTLE TIGER', subtitle: 'NOSSO DINHEIRO LAVADO', color: '#36d7ff' },
    { x: 162, z: 204, rotationY: Math.PI, title: 'OPAQUE AI', subtitle: 'SUA CRIATIVIDADE. NOSSA.', color: '#a855f7' },
    { x: -16, z: 58, rotationY: Math.PI, title: 'McDROGAS', subtitle: 'MAD EARTH GRAND PRIX', color: '#ef4444' },
  ];

  // Portão 2: 4-bit Bitmask LEGO City Blocks (20x20m exact grid, zero track overlap!)
  const legoCells: NonNullable<CustomTrackBlueprint['legoCells']> = [
    // 1. Hero 3x3 Parisian City Block North of Champs-Élysées (showcases Corner, Tee, Fill courtyard & bombed Corner_Ruin!)
    { gx: -6, gz: -5, kind: 'haussmann' },
    { gx: -5, gz: -5, kind: 'haussmann' },
    { gx: -4, gz: -5, kind: 'haussmann' },
    { gx: -6, gz: -4, kind: 'haussmann' },
    { gx: -5, gz: -4, kind: 'haussmann' },
    { gx: -4, gz: -4, kind: 'haussmann' },
    { gx: -6, gz: -3, kind: 'haussmann' },
    { gx: -5, gz: -3, kind: 'haussmann' },
    { gx: -4, gz: -3, kind: 'ruin' }, // Dramatic bombed-out corner right facing the straight!

    // 2. Northwest L-shaped Boulevard Row near Arc de Triomphe (End + Row_Ruin + Corner + End!)
    { gx: -10, gz: -4, kind: 'haussmann' },
    { gx: -10, gz: -3, kind: 'haussmann' },
    { gx: -9, gz: -3, kind: 'ruin' }, // Bombed row center!
    { gx: -8, gz: -3, kind: 'haussmann' },

    // 3. North-Center 2x2 Block (between the 3x3 block and Northeast Park)
    { gx: -2, gz: -5, kind: 'haussmann' },
    { gx: -1, gz: -5, kind: 'haussmann' },
    { gx: -2, gz: -4, kind: 'haussmann' },
    { gx: -1, gz: -4, kind: 'haussmann' },

    // 4. South Champs-Élysées 3x2 City Block (with bombed corner facing the chicane!)
    { gx: -8, gz: 3, kind: 'haussmann' },
    { gx: -7, gz: 3, kind: 'haussmann' },
    { gx: -6, gz: 3, kind: 'haussmann' },
    { gx: -8, gz: 4, kind: 'haussmann' },
    { gx: -7, gz: 4, kind: 'haussmann' },
    { gx: -6, gz: 4, kind: 'ruin' },

    // 5. South-West Row hugging the Arc exit
    { gx: -11, gz: 3, kind: 'haussmann' },
    { gx: -10, gz: 3, kind: 'haussmann' },
    { gx: -11, gz: 5, kind: 'haussmann' }, // Standalone Solo block

    // 6. South-East 2x2 Quarter flanking the Southern park lawn
    { gx: -2, gz: 4, kind: 'haussmann' },
    { gx: -1, gz: 4, kind: 'haussmann' },
    { gx: -2, gz: 5, kind: 'haussmann' },
    { gx: -1, gz: 5, kind: 'ruin' },
  ];

  const oilSpecs = [
    { tNorm: 0.16, lateralFraction: 0.2, radius: 3.6 },
    { tNorm: 0.42, lateralFraction: -0.25, radius: 3.8 },
    { tNorm: 0.68, lateralFraction: 0.18, radius: 3.8 },
    { tNorm: 0.86, lateralFraction: -0.22, radius: 3.6 },
  ];

  return {
    id: 'paris-gp-night-draft',
    name: 'PARIS NEON RUINS — KIT 3D',
    subtitle: 'Pôr do Sol em Paris // Quarteirões LEGO Auto-Tiling, Pincel de Chão & Monumentos',
    profileTag: 'Pôr do Sol & LEGO 3D',
    themePresetId: 'paris_night',
    useParisKit: true,
    parisAutoPopulate: false,
    legoCells,
    treeClusters: [
      // Park / Lush branching trees in gardens & boulevard median
      { x: 96, z: -92, radius: 42, variant: 'park', seed: 101 },
      { x: 96, z: -14, radius: 34, variant: 'park', seed: 202 },
      { x: 112, z: 128, radius: 32, variant: 'park', seed: 303 },
      { x: -64, z: 86, radius: 28, variant: 'park', seed: 404 },
      { x: -75, z: 4, radius: 24, variant: 'park', seed: 505 },
      { x: -120, z: 4, radius: 18, variant: 'park', seed: 606 },
      // Twisted dry/autumn ruin trees near bombed outskirts
      { x: -60, z: -84, radius: 22, variant: 'dead', seed: 707 },
      { x: -162, z: -104, radius: 26, variant: 'dead', seed: 808 },
      { x: -196, z: 102, radius: 26, variant: 'dead', seed: 909 },
    ],
    groundPaint: [
      // Feathered transparent texture accents brushed cleanly over the solid matte stone base (zero PS1 tile grid!)
      { x: -172, z: 4, radius: 52, material: 'sidewalk' },
      { x: -95, z: 4, radius: 48, material: 'sidewalk' },
      { x: 118, z: 74, radius: 50, material: 'sidewalk' },
      { x: 96, z: -92, radius: 58, material: 'grass' },
      { x: 94, z: -12, radius: 46, material: 'grass' },
      { x: 112, z: 128, radius: 44, material: 'grass' },
      { x: -60, z: -82, radius: 34, material: 'grass' },
      { x: -64, z: 86, radius: 38, material: 'grass' },
      { x: -162, z: -102, radius: 36, material: 'dirt' },
      { x: -196, z: 102, radius: 38, material: 'dirt' },
      { x: -90, z: 118, radius: 42, material: 'asphalt' },
    ],
    controlPoints,
    trackWidth,
    shoulderWidth,
    oilSpecs,
    billboards,
    props,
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
