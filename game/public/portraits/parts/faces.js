import { naraData } from '../assets/nara_hq/partsData.js';
import { brawlerData } from '../assets/brawler_hq/partsData.js';
import { valkyrieData } from '../assets/valkyrie_hq/partsData.js';
import { surface, rim } from './surface.js';

function face(id, label, gender, art) {
  return {
    id, label, gender, weight: 2.5,
    buildMask: h => [art.base, art.ink].flat().map(([d]) => h.path(d)).join(''),
    buildFacePath: () => art.base[0][0],
    buildFullFace: h => surface(h, art, false),
    buildRimMarkup: h => rim(h, art),
  };
}

export const faces = [
  face('brawler_hq', 'Brawler HQ (Masculino)', 'M', brawlerData.head),
  face('valkyrie_hq', 'Valkyrie HQ (Feminino)', 'F', valkyrieData.head),
  face('nara_hq', 'Nara HQ (Feminino)', 'F', naraData.head),
];
