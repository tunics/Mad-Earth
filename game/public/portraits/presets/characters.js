import { normalizeDNA } from '../engine/dna.js';

export const characterPresets = [
  {
    id: 'marco_ribeiro',
    label: 'Marco Ribeiro (Original)',
    dna: normalizeDNA({
      seed: 3,
      gender: 'M',
      name: 'MARCO RIBEIRO',
      origin: '03 / Brasil',
      parts: {
        face: 'marco_blocky',
        hair: 'mohawk_marco',
        eyes: 'fierce_marco',
        brows: 'slanted_marco',
        nose: 'sculpted_marco',
        facialHair: 'marco_stache_stubble',
        headgear: 'headset_marco',
        suit: 'marco_collar',
      },
      marks: {
        browScar: true,
        noseTape: true,
        cheekScar: false,
        earrings: false,
        warPaint: false,
      },
      colors: {
        skin: '#cc683b',
        hair: '#b52142',
        iris: '#f59821',
        suit: '#ffae0e',
        gear: '#ffbc14',
        rim: '#ff28b6',
        bg: '#291332',
        sun: '#ff7512',
        lip: '',
      },
    }),
  },
];
