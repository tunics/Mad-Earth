import { faces } from './faces.js';
import { hair } from './hair.js';
import { eyes } from './eyes.js';
import { brows } from './brows.js';
import { noses } from './noses.js';
import { mouths } from './mouths.js';
import { facialHair } from './facialHair.js';
import { headgear } from './headgear.js';
import { necks } from './necks.js';
import { suits } from './suits.js';
import { markCatalog } from './marks.js';

export const catalog = {
  faces,
  hair,
  eyes,
  brows,
  noses,
  mouths,
  facialHair,
  headgear,
  necks,
  suits,
  marks: markCatalog,
};

export function getPart(category, id) {
  const list = catalog[category] || [];
  return list.find((item) => item.id === id) || list[0];
}
