import { browSheets } from '../assets/brows_sheet/browsData.js';
import { femBrowSheets } from '../assets/brows_sheet/femBrowsData.js';

function makeSheetBrow(sheet) {
  return {
    id: sheet.id,
    label: sheet.label,
    gender: sheet.gender,
    weight: 2.4,
    hasPoses: true,
    poseCount: sheet.poses.length,
    buildBrow(h) {
      const { part, vec } = h;
      return sheet.poses
        .map((pose, idx) => part(`brow0_p${idx}`, vec(pose.left, '#100b13', 'black')))
        .join('');
    },
    buildBrowRight(h) {
      const { part, vec } = h;
      return sheet.poses
        .map((pose, idx) => part(`brow1_p${idx}`, vec(pose.right, '#100b13', 'black')))
        .join('');
    },
  };
}

export const brows = [
  makeSheetBrow(browSheets.hq_thick),
  makeSheetBrow(browSheets.cyber_razor),
  makeSheetBrow(browSheets.classic_curve),
  makeSheetBrow(femBrowSheets.fem_arched),
  makeSheetBrow(femBrowSheets.fem_thin),
  makeSheetBrow(femBrowSheets.fem_soft_curve),
];
