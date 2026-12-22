import { brawlerData } from '../assets/brawler_hq/partsData.js';

export const faces = [
  {
    id: 'brawler_hq',
    label: 'Brawler HQ (Vetorizado)',
    gender: 'M',
    weight: 2.5,
    outlineStroke: 0, // o contorno preto HQ já vem vetorizado em `ink`
    embedOutlineInMask: true, // mantém `var(--skin)` no mesmo stacking context de `overlay`
    nutritionMode: 'scale', // afina rosto, orelhas e pescoço juntos na nutrição
    buildFacePath() {
      return brawlerData.head.base[0][0];
    },
    buildRimPath() {
      return '';
    },
    buildRimMarkup(h) {
      return h.vec(brawlerData.head.rim, 'var(--rim)', 'edge', 0.85, 'overlay');
    },
    buildFullFace(h) {
      const { vec } = h;
      return (
        vec(brawlerData.head.shade, '#000000', 'shade', 0.56, 'overlay') +
        vec(brawlerData.head.shine, '#ffffff', 'shine', 0.62, 'overlay') +
        vec(brawlerData.head.ink, '#100b13', 'black')
      );
    },
  },
];
