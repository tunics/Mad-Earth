import { eyeSheetData as hqExpressiveData } from '../assets/eyes_sheet/hq_expressive/eyesData.js';
import { femEyeSheetData as hqFemExpressiveData } from '../assets/eyes_sheet/hq_fem_expressive/eyesData.js';

function buildIrisGroup(h, pupilPartName, cx, cy, r = 21) {
  const { part, hi } = h;
  return part(
    pupilPartName,
    `<circle cx="${cx}" cy="${cy}" r="${r}" fill="var(--iris)" stroke="#100915" stroke-width="4.5"/>` +
      `<circle cx="${cx}" cy="${cy}" r="${Math.round(r * 0.56)}" class="core" fill="#100915"/>` +
      `<circle cx="${(cx - r * 0.36).toFixed(1)}" cy="${(cy - r * 0.2).toFixed(1)}" r="4.8" fill="#ffffff"/>` +
      hi(
        `M${(cx + 5).toFixed(1)} ${(cy + 9).toFixed(1)}L${(cx + 13).toFixed(1)} ${(cy + 5).toFixed(1)} ${(cx + 8).toFixed(1)} ${(cy + 14).toFixed(1)} ${(cx - 1).toFixed(1)} ${(cy + 15).toFixed(1)}Z`,
        0.72
      )
  );
}

/**
 * Factory padrão da Pipeline de Olhos (Eye Expression Sheets 2x4 — 8 expressões).
 * Cada modelo novo vetorizado entra aqui com 1 linha (`makeSheetEye(data)`).
 * Suporta poses fechadas (ex.: Alegria sorrindo com `sclera = []`) omitindo íris/pupila.
 */
export function makeSheetEye(sheet) {
  const nPoses = sheet.poses.length;
  const irisR = sheet.irisRadius || 21;
  return {
    id: sheet.id,
    label: sheet.label,
    gender: sheet.gender,
    weight: 2.6,
    hasPoses: true,
    poseCount: nPoses,
    socketOnTop: true, // contorno da pálpebra + sombras/hachuras orbitais ficam sobre a borda da esclera
    leftCenter: [sheet.poses[0].left.cx, sheet.poses[0].left.cy],
    rightCenter: [sheet.poses[0].right.cx, sheet.poses[0].right.cy],
    eyeClipPath: sheet.poses[0].left.sclera[0]?.[0] || '',
    buildClipDefs(h) {
      const { id, path } = h;
      let defs = '';
      sheet.poses.forEach((pose, idx) => {
        const dL = pose.left.sclera[0]?.[0] || '';
        const dR = pose.right.sclera[0]?.[0] || '';
        if (dL) defs += `<clipPath id="${id(`eyeclip_L_p${idx}`)}">${path(dL)}</clipPath>`;
        if (dR) defs += `<clipPath id="${id(`eyeclip_R_p${idx}`)}">${path(dR)}</clipPath>`;
      });
      return defs;
    },
    buildSocket(h) {
      const { part, vec } = h;
      return sheet.poses
        .map((pose, idx) =>
          part(
            `socket0_p${idx}`,
            vec(pose.left.shade, '#000000', 'shade', 0.56, 'overlay') +
              vec(pose.left.shine, '#ffffff', 'shine', 0.62, 'overlay') +
              vec(pose.left.ink, '#100b13', 'black')
          )
        )
        .join('');
    },
    buildSocketRight(h) {
      const { part, vec } = h;
      return sheet.poses
        .map((pose, idx) =>
          part(
            `socket1_p${idx}`,
            vec(pose.right.shade, '#000000', 'shade', 0.56, 'overlay') +
              vec(pose.right.shine, '#ffffff', 'shine', 0.62, 'overlay') +
              vec(pose.right.ink, '#100b13', 'black')
          )
        )
        .join('');
    },
    buildEye(h) {
      const { part, vec, g, url } = h;
      return sheet.poses
        .map((pose, idx) => {
          const { cx, cy, sclera, upperShadow } = pose.left;
          if (!sclera?.length) return part(`orb0_p${idx}`, '');
          return part(
            `orb0_p${idx}`,
            vec(sclera, '#fcf6ea', 'base') +
              g(
                buildIrisGroup(h, `pupil0_p${idx}`, cx, cy, irisR) +
                  vec(upperShadow, '#100b13', 'shade', 0.28),
                '',
                `clip-path="${url(`eyeclip_L_p${idx}`)}"`
              )
          );
        })
        .join('');
    },
    buildEyeRight(h) {
      const { part, vec, g, url } = h;
      return sheet.poses
        .map((pose, idx) => {
          const { cx, cy, sclera, upperShadow } = pose.right;
          if (!sclera?.length) return part(`orb1_p${idx}`, '');
          return part(
            `orb1_p${idx}`,
            vec(sclera, '#fcf6ea', 'base') +
              g(
                buildIrisGroup(h, `pupil1_p${idx}`, cx, cy, irisR) +
                  vec(upperShadow, '#100b13', 'shade', 0.28),
                '',
                `clip-path="${url(`eyeclip_R_p${idx}`)}"`
              )
          );
        })
        .join('');
    },
  };
}

export const eyes = [
  makeSheetEye(hqExpressiveData),
  makeSheetEye(hqFemExpressiveData),
];
