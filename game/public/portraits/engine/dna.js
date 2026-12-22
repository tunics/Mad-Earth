import { createRng } from './svgHelpers.js';
import { catalog } from '../parts/index.js';

export const SKIN_PALETTES = [
  '#f2c6a8',
  '#e6ad86',
  '#d88f62',
  '#cc683b',
  '#b45c36',
  '#944a2a',
  '#74371e',
  '#562714',
];

export const HAIR_PALETTES = [
  '#19161d',
  '#3b2317',
  '#6e3418',
  '#b52142',
  '#d9481c',
  '#e09f1f',
  '#dce3ea',
  '#2366d1',
  '#0f9e73',
  '#8c2ce6',
  '#d9267c',
];

export const IRIS_PALETTES = [
  '#f59821',
  '#d97706',
  '#38bdf8',
  '#22c55e',
  '#a855f7',
  '#ef4444',
  '#eab308',
  '#6b4226',
];

export const SUIT_PALETTES = [
  '#ffae0e',
  '#ef4444',
  '#06b6d4',
  '#22c55e',
  '#a855f7',
  '#f97316',
  '#e5e7eb',
  '#ec4899',
];

export const LIP_PALETTES = ['#c81d4e', '#db2777', '#7c3aed', '#991b1b', '#18181b'];

const FIRST_M = ['MARCO', 'NANDO', 'CIRO', 'ERIK', 'CAIO', 'RAFA', 'VITOR', 'DANTE', 'LUCAS', 'TIAGO'];
const FIRST_F = ['PIETRA', 'LUNA', 'LUCIA', 'KIRA', 'MAYA', 'NINA', 'TALIA', 'SORA', 'VALERIA', 'IRIS'];
const LAST_NAMES = ['RIBEIRO', 'MOREIRA', 'CASTRO', 'NAKAMURA', 'FARIAS', 'ALMEIDA', 'SILVA', 'VARGAS', 'VOLKOV', 'MENDES'];
const ORIGINS = ['Brasil', 'Japão', 'França', 'Chile', 'México', 'Polônia', 'Marrocos', 'Coreia', 'Itália'];

function pickWeighted(rng, items, gender) {
  const weighted = items.map((item) => {
    let w = item.weight ?? 1;
    if (gender === 'M' || gender === 'F') {
      if (item.gender === gender) w *= 4.5;
      else if (item.gender === 'U') w *= 1.6;
      else w *= 0.08;
    }
    return { item, w };
  });
  const total = weighted.reduce((acc, x) => acc + x.w, 0);
  let r = rng() * total;
  for (const x of weighted) {
    r -= x.w;
    if (r <= 0) return x.item;
  }
  return weighted[0].item;
}

export function normalizeDNA(input = {}) {
  return {
    version: 1,
    seed: input.seed ?? 1,
    gender: input.gender ?? 'M',
    name: input.name ?? 'BRAWLER HQ',
    origin: input.origin ?? '01 / Pipeline 2.4D Overlay',
    parts: {
      face: 'brawler_hq',
      hair: 'bald',
      eyes: 'hq_expressive',
      brows: 'hq_thick',
      nose: 'hq_broad',
      mouth: 'hq_expressive',
      facialHair: 'none',
      headgear: 'brawler_ears',
      neck: 'brawler_neck',
      suit: 'brawler_torso',
      ...(input.parts || {}),
    },
    marks: {
      browScar: false,
      noseTape: false,
      cheekScar: false,
      earrings: false,
      warPaint: false,
      ...(input.marks || {}),
    },
    colors: {
      skin: '#dc925f',
      hair: '#2a1d24',
      iris: '#7a4522',
      suit: '#dc925f',
      gear: '#dc925f',
      rim: '#ff28b6',
      bg: '#1c1528',
      sun: '#ef7a1a',
      lip: '',
      ...(input.colors || {}),
    },
  };
}

export function generatePilotDNA(seed = 1, { gender = 'U', teamPrimary, teamAccent } = {}) {
  const numSeed = Math.abs(Math.floor(Number(seed) || 1));
  const rng = createRng(numSeed * 7919 + (gender === 'F' ? 313 : gender === 'M' ? 101 : 509));
  const resolvedGender = gender === 'M' || gender === 'F' ? gender : rng() < 0.5 ? 'M' : 'F';
  const pick = (arr) => arr[Math.floor(rng() * arr.length)];

  const face = pickWeighted(rng, catalog.faces, resolvedGender);
  const hair = pickWeighted(rng, catalog.hair, resolvedGender);
  const eyes = pickWeighted(rng, catalog.eyes, resolvedGender);
  const brows = pickWeighted(rng, catalog.brows, resolvedGender);
  const nose = pickWeighted(rng, catalog.noses, resolvedGender);
  const mouth = pickWeighted(rng, catalog.mouths, resolvedGender);
  const headgear = pickWeighted(rng, catalog.headgear, resolvedGender);
  const neck = pickWeighted(rng, catalog.necks, resolvedGender);
  const suit = pickWeighted(rng, catalog.suits, resolvedGender);
  const facialHair =
    resolvedGender === 'F'
      ? catalog.facialHair.find((x) => x.id === 'none') || catalog.facialHair[0]
      : pickWeighted(rng, catalog.facialHair, 'M');

  const suitColor = teamPrimary || pick(SUIT_PALETTES);
  const gearColor = teamAccent || suitColor;
  const firstPool = resolvedGender === 'F' ? FIRST_F : FIRST_M;
  const code = String((numSeed % 99) + 1).padStart(2, '0');

  return normalizeDNA({
    seed: numSeed,
    gender: resolvedGender,
    name: `${pick(firstPool)} ${pick(LAST_NAMES)}`,
    origin: `${code} / ${pick(ORIGINS)}`,
    parts: {
      face: face.id,
      hair: hair.id,
      eyes: eyes.id,
      brows: brows.id,
      nose: nose.id,
      mouth: mouth.id,
      facialHair: facialHair.id,
      headgear: headgear.id,
      neck: neck.id,
      suit: suit.id,
    },
    marks: {
      browScar: rng() < 0.35,
      noseTape: rng() < 0.35,
      cheekScar: rng() < 0.2,
      earrings: resolvedGender === 'F' ? rng() < 0.5 : rng() < 0.15,
      warPaint: rng() < 0.15,
    },
    colors: {
      skin: pick(SKIN_PALETTES),
      hair: pick(HAIR_PALETTES),
      iris: pick(IRIS_PALETTES),
      suit: suitColor,
      gear: gearColor,
      rim: '#ff28b6',
      bg: '#291332',
      sun: '#ff7512',
      lip: resolvedGender === 'F' && rng() < 0.45 ? pick(LIP_PALETTES) : '',
    },
  });
}

export function serializeDNA(dna) {
  return JSON.stringify(normalizeDNA(dna), null, 2);
}

export function parseDNA(raw) {
  const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
  return normalizeDNA(parsed);
}
