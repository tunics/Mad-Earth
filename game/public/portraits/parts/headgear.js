import { brawlerData } from '../assets/brawler_hq/partsData.js';

export const headgear = [
  {
    id: 'brawler_ears',
    label: 'Orelhas Individuais (Brawler HQ)',
    gender: 'M',
    weight: 2.5,
    hasMic: false,
    behindFace: true,
    buildCup(h) {
      const { vec, g } = h;
      // Encaixa +6px para dentro da cabeça para junção 100% estanque
      return g(
        vec(brawlerData.ear_left.base, 'var(--skin)', 'base') +
          vec(brawlerData.ear_left.shade, '#000000', 'shade', 0.56, 'overlay') +
          vec(brawlerData.ear_left.shine, '#ffffff', 'shine', 0.62, 'overlay') +
          vec(brawlerData.ear_left.ink, '#100b13', 'black'),
        'translate(6 0)'
      );
    },
    buildCupRight(h) {
      const { vec, g } = h;
      return g(
        vec(brawlerData.ear_right.base, 'var(--skin)', 'base') +
          vec(brawlerData.ear_right.shade, '#000000', 'shade', 0.56, 'overlay') +
          vec(brawlerData.ear_right.shine, '#ffffff', 'shine', 0.62, 'overlay') +
          vec(brawlerData.ear_right.ink, '#100b13', 'black'),
        'translate(-6 0)'
      );
    },
    buildRimRight(h) {
      return h.g(
        h.vec(brawlerData.ear_right.rim, 'var(--rim)', 'edge', 0.85, 'overlay'),
        'translate(-6 0)'
      );
    },
  },
];
