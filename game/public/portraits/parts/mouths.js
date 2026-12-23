import { mouthSheetData as hqExpressiveMouths } from '../assets/mouths_sheet/hq_expressive/mouthsData.js';
import { femMouthSheetData as hqFemExpressiveMouths } from '../assets/mouths_sheet/hq_fem_expressive/mouthsData.js';

// O rig conserva os índices antigos. Pranchas novas têm seis poses na ordem do Lab.
const SIX_POSES = [
  ['closed', 0], ['teeth', 3], ['gasp', 1], ['grin', 4],
  ['smirk', 4], ['fear', 1], ['sad', 2], ['pain', 3], ['mania', 5],
];

export function makeSheetMouth(sheet) {
  return {
    id: sheet.id,
    label: sheet.label,
    gender: sheet.gender,
    weight: 2.5,
    buildMouthList(h, { lipColor = null } = {}) {
      const { vec } = h;
      const tint = typeof lipColor === 'string' && /^#[0-9a-f]{6}$/i.test(lipColor) ? lipColor : null;
      return SIX_POSES.map(([key, sheetIdx]) => {
        const pose = sheet.poses[sheetIdx] || sheet.poses[0];
        // A máscara pertence à pose. Sem máscara, nenhuma tinta genérica.
        const lipArt = tint || sheet.naturalLip
          ? vec(pose.lip, tint || sheet.naturalLip, 'base lip', tint ? 0.72 : 0.36, 'multiply')
          : '';
        const art =
          lipArt +
          vec(pose.shade, '#000000', 'shade', 0.56, 'overlay') +
          vec(pose.shine, '#ffffff', 'shine', sheet.naturalLip ? 0.68 : 0.62, 'overlay') +
          vec(pose.cavity, '#421625', 'base') +
          vec(pose.teeth, '#fff2d6', 'base') +
          vec(pose.tongue, '#b5483d', 'base') +
          vec(pose.hatch, '#100b13', 'hatch') +
          vec(pose.ink, '#100b13', 'black');
        return [key, art, pose.top, pose.leftCorner, pose.rightCorner];
      });
    },
  };
}

export const mouths = [
  makeSheetMouth(hqExpressiveMouths),
  makeSheetMouth({ ...hqFemExpressiveMouths, naturalLip: '#b85c4a' }),
];
