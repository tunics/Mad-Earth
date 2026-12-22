import { normalizeDNA } from '../engine/dna.js';

export const characterPresets = [
  {
    id: 'brawler_hq',
    label: 'Brawler HQ (Pipeline Vetorizado)',
    dna: normalizeDNA({
      seed: 1,
      gender: 'M',
      name: 'BRAWLER HQ',
      origin: '01 / Pipeline 2.4D Overlay',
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
      },
      marks: {
        browScar: false,
        noseTape: false,
        cheekScar: false,
        earrings: false,
        warPaint: false,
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
      },
    }),
  },
];
