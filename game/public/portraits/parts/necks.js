import { brawlerData } from '../assets/brawler_hq/partsData.js';

export const necks = [
  {
    id: 'brawler_neck',
    label: 'Pescoço Forte (Brawler HQ)',
    gender: 'M',
    weight: 2.5,
    buildNeck(h) {
      const { vec, g } = h;
      // Reduz levemente a largura do pescoço (84%) em torno do eixo x=540 para encaixar limpo sob a mandíbula
      const inner =
        vec(brawlerData.neck.base, 'var(--skin)', 'base') +
        vec(brawlerData.neck.shade, '#000000', 'shade', 0.56, 'overlay') +
        vec(brawlerData.neck.shine, '#ffffff', 'shine', 0.62, 'overlay') +
        vec(brawlerData.neck.ink, '#100b13', 'black');
      return g(inner, 'translate(540 0) scale(0.84 1) translate(-540 0)');
    },
    buildRimRight(h) {
      return h.g(
        h.vec(brawlerData.neck.rim, 'var(--rim)', 'edge', 0.85, 'overlay'),
        'translate(540 0) scale(0.84 1) translate(-540 0)'
      );
    },
  },
];
