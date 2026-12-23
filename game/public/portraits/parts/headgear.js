import { naraData } from '../assets/nara_hq/partsData.js';
import { brawlerData } from '../assets/brawler_hq/partsData.js';
import { valkyrieData } from '../assets/valkyrie_hq/partsData.js';
import { surface, rim } from './surface.js';

function ears(id, label, gender, { ear_left, ear_right }) {
  return {
    id, label, gender, weight: 2.5, hasMic: false, behindFace: true,
    buildCup: h => surface(h, ear_left),
    buildCupRight: h => surface(h, ear_right),
    buildRimRight: h => rim(h, ear_right),
  };
}

export const headgear = [
  ears('brawler_ears', 'Orelhas Individuais (Brawler HQ)', 'M', brawlerData),
  ears('valkyrie_ears', 'Orelhas Individuais (Valkyrie HQ)', 'F', valkyrieData),
  ears('nara_ears', 'Orelhas Nara HQ', 'F', naraData),
];
