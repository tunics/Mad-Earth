/**
 * Mad Earth — Importador e Empacotador no Navegador (PNG / WebP / *.pixel.zip -> Packs RGB 540×720)
 *
 * - Aceita PNG ou WebP em 540×720 (1:1) OU 1080×1440 (reduz automaticamente com suavização para 540×720).
 * - Aceita ZIP no formato `mad-earth.pixel` (`manifest.json` + `source/...`) usando `vendor/fflate-unzip.js`.
 * - Aceita arquivos PNG/WebP soltos (detecta automaticamente plano `front`/`back` e função `base`, `secondary`,
 *   `material1`, `material2`, `shade`, `shine`, `rim`, `ink`, `hatch` pelo nome do arquivo!).
 * - Empacota com o MESMO `packer.js` determinístico e valida ida e volta bit-a-bit (`verifyRoundTrip`).
 */

import { unzipSync } from './vendor/fflate-unzip.js';
import { readPsd, initializeCanvas } from './vendor/ag-psd-read.js';

initializeCanvas(
  (w, h) => {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  },
  (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) })
);
import {
  CANVAS_W,
  CANVAS_H,
  CANONICAL_MASK_ORDER,
  CANONICAL_EYE_ORDER,
  CANONICAL_MOUTH_ORDER,
  extractMaskFromRGBA,
  packPieceMasks,
  unpackPieceMasks,
  verifyRoundTrip,
} from '../portraits-pixel/engine/packer.js';

export const VALID_ID_RE = /^[a-z0-9_]{1,64}$/;
export const LAYER_NAMES = CANONICAL_MASK_ORDER;

const LAYER_ALIASES = {
  black: 'ink',
  line: 'ink',
  outline: 'ink',
  edge: 'rim',
  highlight: 'shine',
  shadow: 'shade',
  sec: 'secondary',
  mat1: 'material1',
  mat2: 'material2',
  mat3: 'material3',
};

export function sanitizeId(raw) {
  return String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 64);
}

/** Deduz plano (`front`/`back`), nome da peça e nome da camada a partir do nome de arquivo solto. */
export function guessLayerFromFilename(filename) {
  const stem = String(filename || '')
    .replace(/\.(png|webp)$/i, '')
    .toLowerCase()
    .replace(/[-\s]+/g, '_');

  const tokens = stem.split('_').filter(Boolean);
  let plane = 'front';
  if (tokens.includes('back') || tokens.includes('tras') || tokens.includes('nuca')) plane = 'back';
  else if (tokens.includes('front') || tokens.includes('frente')) plane = 'front';

  let layer = null;
  for (let i = tokens.length - 1; i >= 0; i--) {
    const t = LAYER_ALIASES[tokens[i]] || tokens[i];
    if (CANONICAL_MASK_ORDER.includes(t)) {
      layer = t;
      break;
    }
  }
  return { plane, layer: layer || 'base', stem };
}

/** Decodifica um Blob/Uint8Array (PNG ou WebP) para RGBA 540×720 (reduzindo 1080×1440 automaticamente). */
export async function decodeImageTo540x720(blobOrBytes) {
  const blob = blobOrBytes instanceof Blob ? blobOrBytes : new Blob([blobOrBytes]);
  const bmp = await createImageBitmap(blob);
  const srcW = bmp.width;
  const srcH = bmp.height;

  const c = document.createElement('canvas');
  c.width = CANVAS_W;
  c.height = CANVAS_H;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);

  // Se veio em 540×720 ou 1080×1440 (3:4), encaixa exatamente; qualquer outro tamanho mantém proporção centralizada
  if (srcW === CANVAS_W && srcH === CANVAS_H) {
    ctx.drawImage(bmp, 0, 0);
  } else if (Math.abs(srcW / srcH - 3 / 4) < 0.02) {
    ctx.drawImage(bmp, 0, 0, CANVAS_W, CANVAS_H);
  } else {
    const s = Math.min(CANVAS_W / srcW, CANVAS_H / srcH);
    const dw = Math.round(srcW * s);
    const dh = Math.round(srcH * s);
    ctx.drawImage(bmp, Math.round((CANVAS_W - dw) / 2), Math.round((CANVAS_H - dh) / 2), dw, dh);
  }
  bmp.close();

  const imgData = ctx.getImageData(0, 0, CANVAS_W, CANVAS_H);
  return { rgba: imgData.data, srcW, srcH };
}

/** Codifica um buffer RGBA (A=255) em PNG lossless Blob + Base64 (100% bit-a-bit exato no navegador!). */
export async function encodeRgbaToLosslessPng(rgba, width, height) {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const ctx = c.getContext('2d');
  ctx.putImageData(new ImageData(new Uint8ClampedArray(rgba), width, height), 0, 0);

  const blob = await new Promise((resolve, reject) =>
    c.toBlob((b) => (b ? resolve(b) : reject(new Error('Falha ao codificar PNG.'))), 'image/png')
  );
  const arr = new Uint8Array(await blob.arrayBuffer());
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < arr.length; i += chunk) {
    bin += String.fromCharCode(...arr.subarray(i, i + chunk));
  }
  return { blob, base64: btoa(bin), bytes: arr.length };
}

/**
 * Empacota um `maskMap` (`{ base: Uint8Array, ... }`) em packs RGB lossless prontos para salvar/renderizar,
 * já validando bit-a-bit via `verifyRoundTrip`!
 */
export async function packAndEncodePiece(maskMap, relPrefix, order = CANONICAL_MASK_ORDER) {
  const packed = packPieceMasks(maskMap, { width: CANVAS_W, height: CANVAS_H, pad: 2, order });
  if (!packed) return null;

  const filesMap = {};
  const outPacks = [];
  const checkDecoded = [];

  for (const pk of packed.packs) {
    const relPath = `${relPrefix}.p${pk.index}.webp`;
    const enc = await encodeRgbaToLosslessPng(pk.rgba, pk.width, pk.height);
    filesMap[relPath] = enc;
    outPacks.push({ f: relPath, rgb: pk.rgb, bytes: enc.bytes });

    // Valida decodificando o PNG gerado de volta para garantir 0 perda de canal!
    const bmp = await createImageBitmap(enc.blob);
    const vc = document.createElement('canvas');
    vc.width = pk.width;
    vc.height = pk.height;
    const vctx = vc.getContext('2d', { willReadFrequently: true });
    vctx.drawImage(bmp, 0, 0);
    bmp.close();
    const vdata = vctx.getImageData(0, 0, pk.width, pk.height).data;
    checkDecoded.push({ index: pk.index, rgb: pk.rgb, rgba: vdata, width: pk.width, height: pk.height });
  }

  const rt = verifyRoundTrip(maskMap, packed.rect, checkDecoded, CANVAS_W);
  if (!rt.ok) throw new Error('Falha na validação bit-a-bit dos canais RGB: ' + rt.errors.join('; '));

  return {
    pieceData: { rect: packed.rect, layers: packed.layers, packs: outPacks },
    filesMap,
  };
}

/**
 * Lê um ZIP no formato `mad-earth.pixel` (`manifest.json` + PNG/WebP masks + opcional `motion.json`)
 * e produz o item pronto + mapa de arquivos empacotados RGB!
 */
export async function importPixelZip(file) {
  if (file.size > 24 * 1024 * 1024) throw new Error('ZIP excede 24 MB.');
  const raw = new Uint8Array(await file.arrayBuffer());
  const unzipped = unzipSync(raw);
  const allNames = Object.keys(unzipped).filter((n) => !n.startsWith('__MACOSX/') && !n.endsWith('/'));

  const manifestKey = allNames.find((n) => /(^|\/)manifest\.json$/i.test(n));
  if (!manifestKey) throw new Error('Inclua um manifest.json no ZIP.');
  const root = manifestKey.slice(0, -'manifest.json'.length);

  let manifest;
  try {
    manifest = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(unzipped[manifestKey]));
  } catch {
    throw new Error('manifest.json inválido (UTF-8 / JSON).');
  }

  const id = sanitizeId(manifest.id || file.name.replace(/\.zip$/i, ''));
  if (!VALID_ID_RE.test(id)) throw new Error('ID inválido no manifest.json.');
  const category = manifest.category || 'hair';
  const maskSource = manifest.maskSource === 'luma' ? 'luma' : 'alpha';

  // Lê motion.json opcional se listado no manifesto
  let motion = null;
  if (manifest.motion && unzipped[root + manifest.motion]) {
    try {
      const mRaw = JSON.parse(new TextDecoder('utf-8').decode(unzipped[root + manifest.motion]));
      // Se veio em espaço artboard (1080×1440), converte automaticamente para 540×720!
      const is1080 = mRaw.space === 'artboard' || (Array.isArray(manifest.canvas) && manifest.canvas[0] === 1080);
      const scale = is1080 ? 0.5 : 1;
      motion = {
        version: 1,
        space: '540x720',
        rigs: (mRaw.rigs || []).map((r) => ({
          ...r,
          guide: (r.guide || []).map(([gx, gy]) => [Math.round(gx * scale), Math.round(gy * scale)]),
          reach: Math.round((r.reach ?? 14) * scale),
        })),
      };
    } catch {
      motion = null;
    }
  }

  const allFilesMap = {};
  const warnings = [];

  if (category === 'hair') {
    const piecesSpec = Array.isArray(manifest.pieces) && manifest.pieces.length
      ? manifest.pieces
      : [
          { id: 'back', plane: 'back', order: 0, layers: CANONICAL_MASK_ORDER },
          { id: 'front', plane: 'front', order: 0, layers: CANONICAL_MASK_ORDER },
        ];

    const pieces = [];
    for (const sp of piecesSpec) {
      const maskMap = {};
      for (const layer of sp.layers || CANONICAL_MASK_ORDER) {
        const candidates = [
          `${root}source/${sp.plane}/${sp.id}/${layer}.png`,
          `${root}source/${sp.plane}/${sp.id}/${layer}.webp`,
          `${root}source/${sp.plane}/${layer}.png`,
          `${root}source/${sp.plane}/${layer}.webp`,
        ];
        const foundKey = candidates.find((c) => unzipped[c]);
        if (!foundKey) continue;
        const { rgba } = await decodeImageTo540x720(unzipped[foundKey]);
        maskMap[layer] = extractMaskFromRGBA(rgba, CANVAS_W, CANVAS_H, maskSource);
      }
      if (!Object.keys(maskMap).length) continue;
      const res = await packAndEncodePiece(maskMap, `assets/hair/${id}/${sp.plane}_${sp.id}`);
      if (res) {
        pieces.push({
          id: sp.id,
          plane: sp.plane === 'back' ? 'back' : 'front',
          order: Number(sp.order) || 0,
          fit: { x: 0, y: 0, scale: 1 },
          ...res.pieceData,
        });
        Object.assign(allFilesMap, res.filesMap);
      }
    }
    if (!pieces.length) throw new Error('Nenhuma máscara válida encontrada em source/ dentro do ZIP.');

    const item = {
      id,
      label: manifest.name || id.replaceAll('_', ' '),
      gender: manifest.gender || 'U',
      source: 'pixel_native',
      tags: Array.isArray(manifest.tags) ? manifest.tags : [],
      frequency: Number(manifest.frequency) || 1,
      allowed: manifest.allowed || {},
      fit: { x: 0, y: 0, scale: 1 },
      svgRefBytes: 0,
      pieces,
      motion,
    };
    return { group: 'hair', item, filesMap: allFilesMap, warnings };
  }

  // Outras categorias de peça única (faces, noses, necks, suits)
  const groupMap = { head: 'faces', face: 'faces', nose: 'noses', neck: 'necks', torso: 'suits', suit: 'suits' };
  const group = groupMap[category] || 'hair';
  const maskMap = {};
  for (const name of allNames) {
    if (!/\.(png|webp)$/i.test(name) || /preview\.(png|webp)$/i.test(name)) continue;
    const { layer } = guessLayerFromFilename(name.split('/').pop());
    const { rgba } = await decodeImageTo540x720(unzipped[name]);
    maskMap[layer] = extractMaskFromRGBA(rgba, CANVAS_W, CANVAS_H, maskSource);
  }
  const res = await packAndEncodePiece(maskMap, `assets/${group}/${id}`);
  if (!res) throw new Error('Nenhuma máscara visível encontrada no ZIP.');
  const item = {
    id,
    label: manifest.name || id.replaceAll('_', ' '),
    gender: manifest.gender || 'U',
    tags: Array.isArray(manifest.tags) ? manifest.tags : [],
    frequency: Number(manifest.frequency) || 1,
    fit: { x: 0, y: 0, scale: 1 },
    svgRefBytes: 0,
    ...res.pieceData,
  };
  return { group, item, filesMap: res.filesMap, warnings };
}

/**
 * Desempacota uma peça existente do catálogo (`rect` + `packs[]`) de volta para máscaras cheias 540×720,
 * substitui APENAS uma camada (`layerName`) pelo novo PNG/WebP enviado pelo usuário, re-empacota em RGB
 * e valida bit-a-bit — preservando todas as outras camadas intactas!
 */
export async function replaceSingleLayerInPiece(piece, layerName, newImageFile, relPrefix, baseUrl = '../portraits-pixel/', maskSource = 'alpha') {
  const [rx, ry, rw, rh] = piece.rect;
  const decodedPacks = [];

  for (let i = 0; i < (piece.packs || []).length; i++) {
    const pk = piece.packs[i];
    const url = /^(blob:|data:|https?:|\/)/.test(pk.f) ? pk.f : baseUrl + pk.f;
    const resp = await fetch(url, { cache: 'no-store' });
    const blob = await resp.blob();
    const bmp = await createImageBitmap(blob);
    const c = document.createElement('canvas');
    c.width = rw;
    c.height = rh;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(bmp, 0, 0, rw, rh);
    bmp.close();
    decodedPacks.push({ index: i, rgb: pk.rgb, rgba: ctx.getImageData(0, 0, rw, rh).data, width: rw, height: rh });
  }

  // Reconstrói as máscaras anteriores no espaço cheio 540×720
  const croppedMasks = unpackPieceMasks(decodedPacks);
  const fullMaskMap = {};
  for (const [lname, cbuf] of Object.entries(croppedMasks)) {
    const full = new Uint8Array(CANVAS_W * CANVAS_H);
    for (let y = 0; y < rh; y++) {
      full.set(cbuf.subarray(y * rw, (y + 1) * rw), (ry + y) * CANVAS_W + rx);
    }
    fullMaskMap[lname] = full;
  }

  // Substitui (ou adiciona) a camada enviada
  const { rgba } = await decodeImageTo540x720(newImageFile);
  fullMaskMap[layerName] = extractMaskFromRGBA(rgba, CANVAS_W, CANVAS_H, maskSource);

  return packAndEncodePiece(fullMaskMap, relPrefix);
}

/**
 * Converte um layer ImageData parcial do PSD (`left`, `top`, `width`, `height`)
 * para um buffer RGBA cheio 540×720 (reduzindo automaticamente se o PSD for 1080×1440).
 */
function psdLayerTo540x720Rgba(layer, psdW, psdH) {
  const idata = layer.imageData;
  if (!idata || !idata.width || !idata.height) return null;

  const fullC = document.createElement('canvas');
  fullC.width = psdW;
  fullC.height = psdH;
  const fctx = fullC.getContext('2d', { willReadFrequently: true });
  fctx.putImageData(
    new ImageData(new Uint8ClampedArray(idata.data), idata.width, idata.height),
    layer.left || 0,
    layer.top || 0
  );

  if (psdW === CANVAS_W && psdH === CANVAS_H) {
    return fctx.getImageData(0, 0, CANVAS_W, CANVAS_H).data;
  }

  const outC = document.createElement('canvas');
  outC.width = CANVAS_W;
  outC.height = CANVAS_H;
  const octx = outC.getContext('2d', { willReadFrequently: true });
  octx.imageSmoothingEnabled = true;
  octx.imageSmoothingQuality = 'high';
  octx.drawImage(fullC, 0, 0, CANVAS_W, CANVAS_H);
  return octx.getImageData(0, 0, CANVAS_W, CANVAS_H).data;
}

/**
 * Lê um arquivo `.psd` diretamente no navegador (Affinity Photo / Photoshop):
 * - Ignora automaticamente pastas/camadas começando com `_` (ex.: `_GUIAS_NAO_EXPORTAR`, `_dummy_*`).
 * - Extrai cada camada com pixels (preservando a opacidade bruta da pintura para não atenuar 2× o overlay!).
 * - Detecta automaticamente a categoria (`hair`, `eyes`, `mouths`, `brows`, `ears`, `noses`, `faces`, `necks`, `suits`).
 * - Suporta subpastas de mechas independentes no cabelo (ex.: `back/tranca_a/base`, `back/tranca_a/material1`).
 */
export async function parsePsdFile(file) {
  const buf = await file.arrayBuffer();
  const psd = readPsd(buf, {
    skipCompositeImageData: true,
    skipThumbnail: true,
    useImageData: true,
  });

  const psdW = psd.width || CANVAS_W;
  const psdH = psd.height || CANVAS_H;
  const layers = [];

  function walk(nodes, parents = []) {
    if (!Array.isArray(nodes)) return;
    for (const node of nodes) {
      const name = String(node.name || '').trim();
      if (!name || name.startsWith('_')) continue; // Ignora _GUIAS_NAO_EXPORTAR e dummies!
      if (node.children && node.children.length) {
        walk(node.children, [...parents, name]);
      } else if (node.imageData && node.imageData.width > 0 && node.imageData.height > 0) {
        // Verifica se há pelo menos 1 pixel visível (alpha > 0)
        const d = node.imageData.data;
        let hasPix = false;
        for (let i = 3; i < d.length; i += 4) {
          if (d[i] > 0) { hasPix = true; break; }
        }
        if (!hasPix) continue;
        layers.push({ name, parents, layer: node });
      }
    }
  }
  walk(psd.children || []);

  // Auto-detecta categoria pela estrutura de pastas/camadas
  const allTokens = layers.flatMap((l) => [...l.parents, l.name].map((s) => s.toLowerCase()));
  const hasAny = (...ws) => ws.some((w) => allTokens.some((t) => t === w || t.includes(w)));

  let detectedGroup = 'hair';
  const fnameLow = file.name.toLowerCase();
  if (hasAny('sclera', 'uppershadow', 'blink') || fnameLow.includes('olho')) detectedGroup = 'eyes';
  else if (hasAny('cavity', 'teeth', 'tongue', '_lip', 'insane', 'surprise') || fnameLow.includes('boca')) detectedGroup = 'mouths';
  else if (hasAny('raised') || (hasAny('left_ink') && !hasAny('base', 'sclera')) || fnameLow.includes('sobranc')) detectedGroup = 'brows';
  else if (hasAny('front', 'back') || fnameLow.includes('cabelo') || fnameLow.includes('hair')) detectedGroup = 'hair';
  else if ((hasAny('left_base', 'right_base') || (hasAny('left') && hasAny('right'))) || fnameLow.includes('orelh')) detectedGroup = 'ears';
  else if (fnameLow.includes('nariz') || fnameLow.includes('nose') || (!hasAny('base') && hasAny('shade') && hasAny('ink'))) detectedGroup = 'noses';
  else if (fnameLow.includes('ombro') || fnameLow.includes('torso') || fnameLow.includes('suit')) detectedGroup = 'suits';
  else if (fnameLow.includes('pescoc') || fnameLow.includes('neck')) detectedGroup = 'necks';
  else if (fnameLow.includes('rosto') || fnameLow.includes('face') || fnameLow.includes('head')) detectedGroup = 'faces';

  return { psdW, psdH, layers, detectedGroup };
}

/**
 * Converte o resultado de `parsePsdFile` no item final empacotado (RGB lossless A=255) + `filesMap`.
 */
export async function packParsedPsd(parsed, { id, label, group, gender, maskMode = 'alpha' }) {
  const { psdW, psdH, layers } = parsed;
  if (!layers.length) throw new Error('Nenhuma camada com desenho encontrada no PSD (as camadas dentro de _GUIAS_NAO_EXPORTAR são ignoradas).');

  const toMask = (l) => {
    const rgba = psdLayerTo540x720Rgba(l.layer, psdW, psdH);
    return rgba ? extractMaskFromRGBA(rgba, CANVAS_W, CANVAS_H, maskMode) : null;
  };

  const resolveRole = (name, pool = CANONICAL_MASK_ORDER) => {
    const low = name.toLowerCase().replace(/[-\s]+/g, '_');
    // Match exato ou sufixo (ex.: `front_secondary`, `open_left_upperShadow`, `neutral_lip`)
    for (const r of pool) {
      const rl = r.toLowerCase();
      if (low === rl || low.endsWith('_' + rl)) return r;
    }
    const last = low.split('_').pop();
    const mapped = LAYER_ALIASES[last] || last;
    return pool.includes(mapped) ? mapped : 'base';
  };

  if (group === 'hair') {
    // Suporta tanto `front/front_base` quanto subpastas de mechas independentes `back/tranca_a/base`!
    const pieceMap = new Map(); // `${plane}/${pieceId}` -> { plane, pieceId, order, masks }
    let orderCounter = 0;

    for (const l of layers) {
      const pLow = l.parents.map((p) => p.toLowerCase());
      let plane = 'front';
      if (pLow.includes('back') || l.name.toLowerCase().startsWith('back_')) plane = 'back';
      else if (pLow.includes('front') || l.name.toLowerCase().startsWith('front_')) plane = 'front';

      // Se houver subpasta dentro de `front` ou `back` (ex.: `back / tranca_a / base`), usa como peça separada!
      const planeIdx = pLow.indexOf(plane);
      const subPiece = planeIdx >= 0 && l.parents[planeIdx + 1] ? sanitizeId(l.parents[planeIdx + 1]) : plane;
      const key = `${plane}/${subPiece}`;
      if (!pieceMap.has(key)) {
        pieceMap.set(key, { plane, pieceId: subPiece, order: orderCounter++, masks: {} });
      }
      const role = resolveRole(l.name, CANONICAL_MASK_ORDER);
      const mask = toMask(l);
      if (mask) pieceMap.get(key).masks[role] = mask;
    }

    const pieces = [];
    const filesMap = {};
    for (const entry of pieceMap.values()) {
      if (!Object.keys(entry.masks).length) continue;
      const prefix = entry.pieceId === entry.plane
        ? `assets/hair/${id}/${entry.plane}`
        : `assets/hair/${id}/${entry.plane}_${entry.pieceId}`;
      const packed = await packAndEncodePiece(entry.masks, prefix, CANONICAL_MASK_ORDER);
      if (packed) {
        pieces.push({
          id: entry.pieceId,
          plane: entry.plane,
          order: entry.order,
          fit: { x: 0, y: 0, scale: 1 },
          ...packed.pieceData,
        });
        Object.assign(filesMap, packed.filesMap);
      }
    }
    if (!pieces.length) throw new Error('Nenhuma máscara visível nas camadas do cabelo PSD.');
    return {
      group: 'hair',
      item: {
        id, label, gender, source: 'pixel_native', tags: [], frequency: 1,
        allowed: {}, fit: { x: 0, y: 0, scale: 1 }, svgRefBytes: 0, pieces, motion: null,
      },
      filesMap,
    };
  }

  if (group === 'ears') {
    const bySide = { left: {}, right: {} };
    for (const l of layers) {
      const ctx = [...l.parents, l.name].join('_').toLowerCase();
      const side = ctx.includes('right') ? 'right' : 'left';
      const role = resolveRole(l.name, CANONICAL_MASK_ORDER);
      const m = toMask(l);
      if (m) bySide[side][role] = m;
    }
    const filesMap = {};
    const leftP = Object.keys(bySide.left).length ? await packAndEncodePiece(bySide.left, `assets/ears/${id}_L`) : null;
    const rightP = Object.keys(bySide.right).length ? await packAndEncodePiece(bySide.right, `assets/ears/${id}_R`) : null;
    if (!leftP && !rightP) throw new Error('Nenhuma camada visível em left/right no PSD.');
    if (leftP) Object.assign(filesMap, leftP.filesMap);
    if (rightP) Object.assign(filesMap, rightP.filesMap);
    return {
      group: 'ears',
      item: {
        id, label, gender, tags: [], frequency: 1, fit: { x: 0, y: 0, scale: 1 }, svgRefBytes: 0,
        left: leftP?.pieceData || null, right: rightP?.pieceData || null,
      },
      filesMap,
    };
  }

  if (group === 'eyes' || group === 'brows' || group === 'mouths') {
    const splitMaskLR = (mask, splitX = 270) => {
      const left = new Uint8Array(CANVAS_W * CANVAS_H);
      const right = new Uint8Array(CANVAS_W * CANVAS_H);
      for (let y = 0; y < CANVAS_H; y++) {
        const row = y * CANVAS_W;
        for (let x = 0; x < CANVAS_W; x++) {
          const v = mask[row + x];
          if (!v) continue;
          if (x < splitX) left[row + x] = v;
          else right[row + x] = v;
        }
      }
      return { left, right };
    };

    const exprPoses = ['neutral', 'surprise', 'sad', 'angry', 'happy', 'insane'];
    const allLayerTokens = layers.flatMap((l) => [...l.parents, l.name].map((s) => s.toLowerCase()));
    const hasIntegratedBrows = group === 'eyes' && exprPoses.some((p) =>
      allLayerTokens.some((t) => t === p || t.startsWith(p + '_'))
    );

    const poseKeys = group === 'eyes'
      ? (hasIntegratedBrows ? [...exprPoses, 'blink'] : ['open', 'narrow', 'wide', 'blink'])
      : group === 'brows'
        ? ['neutral', 'raised', 'sad', 'angry']
        : exprPoses;
    const pool = group === 'eyes' ? CANONICAL_EYE_ORDER : group === 'mouths' ? CANONICAL_MOUTH_ORDER : ['ink'];
    const byPose = {};

    for (const l of layers) {
      const pathLow = [...l.parents, l.name].map((s) => s.toLowerCase());
      const joined = pathLow.join('_');
      const pose = poseKeys.find((p) => pathLow.includes(p) || joined.startsWith(p + '_') || joined.includes('_' + p + '_')) || poseKeys[0];
      const role = resolveRole(l.name, pool);
      const m = toMask(l);
      if (!m) continue;
      if (group === 'mouths') {
        (byPose[pose] ||= {})[role] = m;
      } else {
        const bucket = (byPose[pose] ||= { left: {}, right: {} });
        const hasLeft = pathLow.includes('left') || joined.includes('_left') || joined.startsWith('left_');
        const hasRight = pathLow.includes('right') || joined.includes('_right') || joined.startsWith('right_');
        if (hasLeft && !hasRight) {
          bucket.left[role] = m;
        } else if (hasRight && !hasLeft) {
          bucket.right[role] = m;
        } else {
          // Desenhado junto (os dois lados na mesma camada) -> corte automático no eixo x = 270!
          const { left, right } = splitMaskLR(m, 270);
          bucket.left[role] = left;
          bucket.right[role] = right;
        }
      }
    }

    const poses = {};
    const filesMap = {};
    for (const pose of poseKeys) {
      if (!byPose[pose]) continue;
      if (group === 'mouths') {
        const pk = await packAndEncodePiece(byPose[pose], `assets/mouths/${id}/${pose}`, CANONICAL_MOUTH_ORDER);
        if (pk) { poses[pose] = { top: 438, ...pk.pieceData }; Object.assign(filesMap, pk.filesMap); }
      } else {
        const order = group === 'eyes' ? CANONICAL_EYE_ORDER : CANONICAL_MASK_ORDER;
        const lpk = Object.keys(byPose[pose].left).length ? await packAndEncodePiece(byPose[pose].left, `assets/${group}/${id}/${pose}_L`, order) : null;
        const rpk = Object.keys(byPose[pose].right).length ? await packAndEncodePiece(byPose[pose].right, `assets/${group}/${id}/${pose}_R`, order) : null;
        if (lpk) Object.assign(filesMap, lpk.filesMap);
        if (rpk) Object.assign(filesMap, rpk.filesMap);
        poses[pose] = group === 'eyes'
          ? {
              left: lpk ? { cx: 202.5, cy: 313, ...lpk.pieceData } : null,
              right: rpk ? { cx: 337.5, cy: 313, ...rpk.pieceData } : null,
            }
          : { left: lpk?.pieceData || null, right: rpk?.pieceData || null };
      }
    }
    if (!Object.keys(poses).length) throw new Error('Nenhuma pose com desenho encontrada no PSD.');
    return {
      group,
      item: {
        id, label, gender, tags: [], frequency: 1, fit: { x: 0, y: 0, scale: 1 }, svgRefBytes: 0,
        ...(group === 'eyes' ? {
          includesBrows: hasIntegratedBrows,
          irisRadius: 10.5,
          leftCenter: [202.5, 313],
          rightCenter: [337.5, 313],
        } : {}),
        ...(group === 'mouths' ? { naturalLip: gender === 'F' ? '#b85c4a' : null } : {}),
        poses,
      },
      filesMap,
    };
  }

  // Peça única (faces, noses, necks, suits)
  const maskMap = {};
  for (const l of layers) {
    const role = resolveRole(l.name, CANONICAL_MASK_ORDER);
    const m = toMask(l);
    if (m) maskMap[role] = m;
  }
  const packed = await packAndEncodePiece(maskMap, `assets/${group}/${id}`, CANONICAL_MASK_ORDER);
  if (!packed) throw new Error('Nenhuma camada com desenho encontrada no PSD.');
  const extraSuit = group === 'suits' && Boolean(maskMap.base && maskMap.secondary)
    ? { includesNeck: true }
    : {};
  return {
    group,
    item: { id, label, gender, tags: [], frequency: 1, fit: { x: 0, y: 0, scale: 1 }, svgRefBytes: 0, ...extraSuit, ...packed.pieceData },
    filesMap: packed.filesMap,
  };
}
