import { noseSheets } from '../assets/noses_sheet/nosesData.js';
import { femNoseSheets } from '../assets/noses_sheet/femNosesData.js';

function makeSheetNose(sheet) {
  return {
    id: sheet.id,
    label: sheet.label,
    gender: sheet.gender,
    weight: 2.4,
    buildNose(h) {
      const { vec } = h;
      return (
        vec(sheet.shade, '#000000', 'shade', 0.56, 'overlay') +
        vec(sheet.shine, '#ffffff', 'shine', 0.62, 'overlay') +
        vec(sheet.ink, '#100b13', 'black')
      );
    },
  };
}

export const noses = [
  makeSheetNose(noseSheets.hq_narrow),
  makeSheetNose(noseSheets.hq_broad),
  makeSheetNose(noseSheets.hq_aquiline),
  makeSheetNose(femNoseSheets.hq_fem_delicate),
  makeSheetNose(femNoseSheets.hq_fem_soft),
  makeSheetNose(femNoseSheets.hq_fem_sculpted),
];
