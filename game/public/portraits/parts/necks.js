import { naraData } from '../assets/nara_hq/partsData.js';
import { brawlerData } from '../assets/brawler_hq/partsData.js';
import { valkyrieData } from '../assets/valkyrie_hq/partsData.js';
import { surface, rim } from './surface.js';

function neck(id, label, gender, art) {
  return {
    id, label, gender, weight: 2.5,
    buildNeck: h => surface(h, art),
    buildRimRight: h => rim(h, art),
  };
}

export const necks = [
  neck('brawler_neck', 'Pescoço Forte (Brawler HQ)', 'M', brawlerData.neck),
  neck('valkyrie_neck', 'Pescoço Esguio (Valkyrie HQ)', 'F', valkyrieData.neck),
  neck('nara_neck', 'Pescoço Nara HQ', 'F', naraData.neck),
];
