import { mouthSheetData as hqExpressiveMouths } from '../assets/mouths_sheet/hq_expressive/mouthsData.js';

// Mapeia as 9 bocas padrão do Lab (`closed`, `teeth`, `gasp`, `grin`, `smirk`, `fear`, `sad`, `pain`, `mania`)
// para os índices da prancha 2x4 (0:Fechada, 1:Sorriso aberto, 2:Tristeza, 3:Medo, 4:Dentes cerrados, 5:Debochado, 6:Insanidade, 7:Surpresa)
const LAB_TO_SHEET_INDEX = [
  ['closed', 0],
  ['teeth', 4],
  ['gasp', 7],
  ['grin', 1],
  ['smirk', 5],
  ['fear', 3],
  ['sad', 2],
  ['pain', 4],
  ['mania', 6],
];

/**
 * Factory padrão da Pipeline de Bocas (2x4 = 8 expressões, sem cor de fundo da pele).
 * Novos modelos de boca vetorizados entram aqui com 1 linha (`makeSheetMouth(data)`).
 */
export function makeSheetMouth(sheet) {
  return {
    id: sheet.id,
    label: sheet.label,
    gender: sheet.gender,
    weight: 2.5,
    buildMouthList(h, { lipColor = null } = {}) {
      const { vec, path } = h;
      return LAB_TO_SHEET_INDEX.map(([key, sheetIdx]) => {
        const pose = sheet.poses[sheetIdx] || sheet.poses[0];
        const lipTint =
          lipColor && (key === 'closed' || key === 'smirk' || key === 'sad')
            ? path(
                'M428 878Q540 850 652 878Q596 908 540 910Q484 908 428 878Z',
                lipColor,
                'class="base" opacity="0.68" style="mix-blend-mode:multiply"'
              )
            : '';
        const art =
          lipTint +
          vec(pose.shade, '#000000', 'shade', 0.56, 'overlay') +
          vec(pose.shine, '#ffffff', 'shine', 0.62, 'overlay') +
          vec(pose.teeth, '#fff2d6', 'base') +
          vec(pose.tongue, '#b5483d', 'base') +
          vec(pose.ink, '#100b13', 'black');
        return [key, art, pose.top, pose.leftCorner, pose.rightCorner];
      });
    },
  };
}

export const mouths = [makeSheetMouth(hqExpressiveMouths)];
