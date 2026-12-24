/**
 * Mad Earth — Empacotador Determinístico de Máscaras em Canais RGB (Alpha = 255)
 *
 * - Módulo ES puro: roda identicamente no navegador (Importador do Lab) e no Node (build CLI).
 * - Espaço canônico único: 540 × 720.
 * - Empacota até 3 máscaras monocromáticas por imagem em R, G, B com Alpha = 255 fixo
 *   (evita perda de dados por pré-multiplicação de alfa ou descarte de RGB invisível).
 * - Caixa delimitadora única (`rect = [x, y, w, h]`) pela união de todas as camadas da peça (+pad).
 */

export const CANVAS_W = 540;
export const CANVAS_H = 720;

// Ordem canônica para peças rígidas, corpos, cabelos e narizes
export const CANONICAL_MASK_ORDER = [
  'base', 'secondary', 'tertiary',
  'material1', 'material2', 'material3',
  'shade', 'shine', 'rim',
  'ink', 'hatch',
];

// Ordem canônica para bocas e olhos (mantém compatibilidade com o mesmo empacotador)
export const CANONICAL_MOUTH_ORDER = [
  'lip', 'cavity', 'teeth', 'tongue',
  'shade', 'shine', 'ink', 'hatch',
];

export const CANONICAL_EYE_ORDER = [
  'sclera', 'upperShadow', 'shade', 'shine', 'ink',
];

/**
 * Ordena os nomes das camadas presentes segundo a ordem canônica (mantendo extras no fim).
 */
export function orderLayerNames(names, preferredOrder = CANONICAL_MASK_ORDER) {
  const rank = new Map(preferredOrder.map((k, i) => [k, i]));
  return [...names].sort((a, b) => {
    const ra = rank.has(a) ? rank.get(a) : 1000;
    const rb = rank.has(b) ? rank.get(b) : 1000;
    return ra !== rb ? ra - rb : a.localeCompare(b);
  });
}

/**
 * Extrai um canal monocromático (Uint8Array de tamanho w*h) a partir de um buffer RGBA.
 * - mode === 'alpha' (padrão): usa o canal alpha como cobertura (0..255).
 * - mode === 'luma': usa luminância * alpha (para imagens em tons de cinza explícitas).
 */
export function extractMaskFromRGBA(rgba, width, height, mode = 'alpha') {
  const n = width * height;
  const out = new Uint8Array(n);
  if (mode === 'luma') {
    for (let i = 0, p = 0; i < n; i++, p += 4) {
      const a = rgba[p + 3];
      if (a === 0) continue;
      const lum = Math.round(0.299 * rgba[p] + 0.587 * rgba[p + 1] + 0.114 * rgba[p + 2]);
      out[i] = a === 255 ? lum : Math.round((lum * a) / 255);
    }
  } else {
    for (let i = 0, p = 3; i < n; i++, p += 4) {
      out[i] = rgba[p];
    }
  }
  return out;
}

/**
 * Calcula a caixa delimitadora comum (união) de um mapa de máscaras { [nome]: Uint8Array(W*H) }.
 * Retorna null se todas as máscaras estiverem vazias.
 */
export function computeUnionRect(maskMap, width = CANVAS_W, height = CANVAS_H, pad = 2, threshold = 0) {
  let minX = width, minY = height, maxX = -1, maxY = -1;
  const nonEmpty = [];

  for (const [name, buf] of Object.entries(maskMap)) {
    if (!buf || buf.length !== width * height) continue;
    let hasPixel = false;
    for (let y = 0; y < height; y++) {
      const row = y * width;
      for (let x = 0; x < width; x++) {
        if (buf[row + x] > threshold) {
          hasPixel = true;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (hasPixel) nonEmpty.push(name);
  }

  if (maxX < minX || !nonEmpty.length) return null;

  const x0 = Math.max(0, minX - pad);
  const y0 = Math.max(0, minY - pad);
  const x1 = Math.min(width, maxX + 1 + pad);
  const y1 = Math.min(height, maxY + 1 + pad);

  return {
    rect: [x0, y0, x1 - x0, y1 - y0],
    nonEmpty,
  };
}

/**
 * Empacota um mapa de máscaras { [layer]: Uint8Array(W*H) } em texturas RGB opacas (A = 255)
 * recortadas pela caixa delimitadora comum da peça.
 *
 * Retorna null se não houver pixels visíveis.
 */
export function packPieceMasks(maskMap, opts = {}) {
  const {
    width = CANVAS_W,
    height = CANVAS_H,
    pad = 2,
    threshold = 0,
    order = CANONICAL_MASK_ORDER,
  } = opts;

  const union = computeUnionRect(maskMap, width, height, pad, threshold);
  if (!union) return null;

  const [rx, ry, rw, rh] = union.rect;
  const ordered = orderLayerNames(union.nonEmpty, order);
  const packs = [];

  for (let p = 0; p < ordered.length; p += 3) {
    const rgb = [
      ordered[p] || null,
      ordered[p + 1] || null,
      ordered[p + 2] || null,
    ];
    const mR = rgb[0] ? maskMap[rgb[0]] : null;
    const mG = rgb[1] ? maskMap[rgb[1]] : null;
    const mB = rgb[2] ? maskMap[rgb[2]] : null;

    const rgba = new Uint8ClampedArray(rw * rh * 4);
    for (let y = 0; y < rh; y++) {
      const srcRow = (ry + y) * width + rx;
      const dstRow = y * rw * 4;
      for (let x = 0; x < rw; x++) {
        const si = srcRow + x;
        const di = dstRow + x * 4;
        rgba[di]     = mR ? mR[si] : 0;
        rgba[di + 1] = mG ? mG[si] : 0;
        rgba[di + 2] = mB ? mB[si] : 0;
        rgba[di + 3] = 255; // Alfa sempre opaco = zero perda por pré-multiplicação!
      }
    }

    packs.push({
      index: packs.length,
      rgb,
      rgba,
      width: rw,
      height: rh,
    });
  }

  return {
    rect: [rx, ry, rw, rh],
    layers: ordered,
    packs,
  };
}

/**
 * Desempacota texturas RGB decodificadas ({ rgb, rgba, width, height }) de volta
 * para um mapa de máscaras recortadas { [layerName]: Uint8Array(rw*rh) }.
 */
export function unpackPieceMasks(decodedPacks) {
  const out = {};
  for (const pack of decodedPacks) {
    const { rgb, rgba, width, height } = pack;
    const n = width * height;
    for (let c = 0; c < 3; c++) {
      const name = rgb[c];
      if (!name) continue;
      const buf = new Uint8Array(n);
      for (let i = 0, p = c; i < n; i++, p += 4) {
        buf[i] = rgba[p];
      }
      out[name] = buf;
    }
  }
  return out;
}

/**
 * Valida ida e volta bit-a-bit: compara as máscaras originais recortadas contra os buffers
 * RGBA lidos de volta do arquivo WebP/PNG salvo. Exige diferença máxima === 0 e A === 255.
 */
export function verifyRoundTrip(originalMaskMap, rect, decodedPacks, width = CANVAS_W) {
  const [rx, ry, rw, rh] = rect;
  const errors = [];

  for (const pack of decodedPacks) {
    const { rgb, rgba } = pack;
    if (rgba.length !== rw * rh * 4) {
      errors.push(`Dimensão incompatível no pack ${pack.index}: esperado ${rw}x${rh}`);
      continue;
    }
    let badAlpha = 0;
    const maxDiff = [0, 0, 0];

    for (let y = 0; y < rh; y++) {
      const srcRow = (ry + y) * width + rx;
      const dstRow = y * rw * 4;
      for (let x = 0; x < rw; x++) {
        const si = srcRow + x;
        const di = dstRow + x * 4;
        if (rgba[di + 3] !== 255) badAlpha++;
        for (let c = 0; c < 3; c++) {
          const name = rgb[c];
          const expected = name && originalMaskMap[name] ? originalMaskMap[name][si] : 0;
          const diff = Math.abs(rgba[di + c] - expected);
          if (diff > maxDiff[c]) maxDiff[c] = diff;
        }
      }
    }

    if (badAlpha > 0) errors.push(`Pack ${pack.index}: ${badAlpha} pixels com Alpha != 255`);
    for (let c = 0; c < 3; c++) {
      if (maxDiff[c] > 0) {
        errors.push(`Pack ${pack.index} canal ${['R', 'G', 'B'][c]} (${rgb[c] || 'livre'}): maxDiff=${maxDiff[c]}`);
      }
    }
  }

  return { ok: errors.length === 0, errors };
}
