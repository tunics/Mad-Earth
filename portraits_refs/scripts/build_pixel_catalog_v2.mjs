/**
 * Mad Earth — Gerador de Catálogo Pixel v2 (Base 540×720 + Channel Packing RGB Lossless WebP A=255)
 *
 * - Usa o MESMO empacotador determinístico (`game/public/portraits-pixel/engine/packer.js`) do Lab!
 * - Converte todos os assets existentes (3 corpos, 2 olhos, 6 sobrancelhas, 6 narizes, 2 bocas,
 *   4 cabelos SVG + cabelo puro em pixels `hair_09_wolfcut_dual`) para WebP lossless RGB (Alpha=255).
 * - Valida CADA arquivo salvo com leitura de volta bit-a-bit (`verifyRoundTrip`, maxDiff === 0).
 *
 * Uso: node portraits_refs/scripts/build_pixel_catalog_v2.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import {
  CANVAS_W,
  CANVAS_H,
  CANONICAL_MASK_ORDER,
  CANONICAL_MOUTH_ORDER,
  CANONICAL_EYE_ORDER,
  extractMaskFromRGBA,
  packPieceMasks,
  verifyRoundTrip,
} from '../../game/public/portraits-pixel/engine/packer.js';

const require = createRequire(
  'D:/Users/81358067/.gemini/antigravity/brain/6a2eb8c1-c82c-43e9-a496-a02f6aa94ca0/scratch/resvg_tool/package.json'
);
const { Resvg } = require('@resvg/resvg-js');
const sharp = require('sharp');

const ROOT = 'd:/Users/81358067/Desktop/Mad Earth/Mad-Earth';
const PORTRAITS = path.join(ROOT, 'game/public/portraits');
const REFS = path.join(ROOT, 'portraits_refs');
const OUT_ROOT = path.join(ROOT, 'game/public/portraits-pixel');
const OUT_ASSETS = path.join(OUT_ROOT, 'assets');

const LAYER_ALIAS = { black: 'ink', edge: 'rim', line: 'ink' };
const VALID_HAIR_LAYERS = new Set(CANONICAL_MASK_ORDER);

function canonicalLayer(idOrClass) {
  const token = String(idOrClass || '').toLowerCase().split('_').pop();
  const mapped = LAYER_ALIAS[token] || token;
  return VALID_HAIR_LAYERS.has(mapped) ? mapped : null;
}

function pathsToSvg(paths, extraTransform = '') {
  if (!paths || !paths.length) return '';
  let body = '';
  for (const [d, tr] of paths) {
    const trAttr = tr ? ` transform="${tr}"` : '';
    body += `<path d="${d}" fill="#ffffff"${trAttr}/>`;
  }
  const inner = extraTransform ? `<g transform="${extraTransform}">${body}</g>` : body;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1440" width="${CANVAS_W}" height="${CANVAS_H}">${inner}</svg>`;
}

/** Rasteriza paths SVG (viewBox 1080×1440) direto para máscara monocromática Uint8Array(540×720). */
async function rasterizePathsToMask(paths, extraTransform = '') {
  if (!paths || !paths.length) return null;
  const svgText = pathsToSvg(paths, extraTransform);
  const resvg = new Resvg(svgText, {
    fitTo: { mode: 'width', value: CANVAS_W },
    background: 'rgba(0,0,0,0)',
  });
  const pngBuf = resvg.render().asPng();
  const { data } = await sharp(pngBuf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return extractMaskFromRGBA(data, CANVAS_W, CANVAS_H, 'alpha');
}

/** Extrai mapa de máscaras Uint8Array(540×720) de um objeto { layerName: [[d, tr], ...] }. */
async function rasterizePartToMaskMap(partObj, layerKeys, extraTransform = '') {
  const maskMap = {};
  for (const key of layerKeys) {
    const paths = partObj?.[key];
    if (!paths || !paths.length) continue;
    const mask = await rasterizePathsToMask(paths, extraTransform);
    if (mask) maskMap[key] = mask;
  }
  return maskMap;
}

/** Extrai grupos `<g id="...">...</g>` de um SVG pacote (cabelos em portraits_refs). */
function extractGroupsFromSvgFile(svgPath) {
  const raw = fs.readFileSync(svgPath, 'utf-8');
  const groups = {};
  const gRe = /<g\s+[^>]*id="([^"]+)"[^>]*>([\s\S]*?)<\/g>/gi;
  let m;
  while ((m = gRe.exec(raw))) {
    const layer = canonicalLayer(m[1]);
    if (!layer) continue;
    const inner = m[2];
    const pRe = /<path\s+([^>]+)\/?>/gi;
    let pm;
    while ((pm = pRe.exec(inner))) {
      const attrs = pm[1];
      const dm = /d="([^"]+)"/.exec(attrs);
      if (!dm) continue;
      const tm = /transform="([^"]+)"/.exec(attrs);
      (groups[layer] ||= []).push([dm[1], tm ? tm[1] : '']);
    }
  }
  return groups;
}

/**
 * Empacota um `maskMap` com `packPieceMasks`, grava cada pack em WebP lossless (Alpha=255),
 * relê do disco e valida bit-a-bit com `verifyRoundTrip`.
 */
let totalVerifiedPacks = 0;
let totalWebpBytes = 0;

async function savePackedPiece(maskMap, relPrefix, order = CANONICAL_MASK_ORDER) {
  const packed = packPieceMasks(maskMap, {
    width: CANVAS_W,
    height: CANVAS_H,
    pad: 2,
    order,
  });
  if (!packed) return null;

  const outPacks = [];
  const decodedForCheck = [];

  for (const pk of packed.packs) {
    const relFile = `${relPrefix}.p${pk.index}.webp`.replaceAll('\\', '/');
    const outFull = path.join(OUT_ROOT, relFile);
    fs.mkdirSync(path.dirname(outFull), { recursive: true });

    await sharp(Buffer.from(pk.rgba.buffer), {
      raw: { width: pk.width, height: pk.height, channels: 4 },
    })
      .webp({ lossless: true, effort: 5 })
      .toFile(outFull);

    const bytes = fs.statSync(outFull).size;
    totalWebpBytes += bytes;
    totalVerifiedPacks++;

    // Leitura de volta para garantir fidelidade bit-a-bit (maxDiff === 0, Alpha === 255)!
    const { data, info } = await sharp(outFull).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    decodedForCheck.push({
      index: pk.index,
      rgb: pk.rgb,
      rgba: data,
      width: info.width,
      height: info.height,
    });

    outPacks.push({
      f: relFile,
      rgb: pk.rgb,
      bytes,
    });
  }

  const check = verifyRoundTrip(maskMap, packed.rect, decodedForCheck, CANVAS_W);
  if (!check.ok) {
    throw new Error(`Round-trip FAILED for ${relPrefix}: ${check.errors.join('; ')}`);
  }

  return {
    rect: packed.rect,
    layers: packed.layers,
    packs: outPacks,
  };
}

/**
 * Converte os PNGs puros em pixels de `hair_09_wolfcut_dual` diretamente em máscaras Uint8Array(540×720)
 * preservando 100% do traço HQ sem vetorização.
 */
async function extractHair09Masks(role) {
  const srcPath = path.join(REFS, 'hair_09_wolfcut_dual', `${role}.png`);
  const { data } = await sharp(srcPath)
    .resize(CANVAS_W, CANVAS_H, { kernel: sharp.kernel.lanczos3 })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const N = CANVAS_W * CANVAS_H;
  const lum = new Float32Array(N);
  const alpha = new Float32Array(N);
  const inkStr = new Float32Array(N);
  const isBlonde = new Uint8Array(N);
  const brownLums = [];

  for (let i = 0, p = 0; i < N; i++, p += 4) {
    const r = data[p], g = data[p + 1], b = data[p + 2], a = data[p + 3];
    const l = 0.299 * r + 0.587 * g + 0.114 * b;
    lum[i] = l;
    alpha[i] = a;
    if (a > 20) {
      const ks = Math.max(0, Math.min(1, (76 - l) / 36));
      inkStr[i] = ks;
      if (l > 158 && r > 185 && g > 150 && b > 100 && ks < 0.6) {
        isBlonde[i] = 1;
      } else if (l >= 62 && l < 155) {
        brownLums.push(l);
      }
    }
  }
  brownLums.sort((a, b) => a - b);
  const midLum = brownLums.length ? brownLums[Math.floor(brownLums.length / 2)] : 96;

  // Dilate 1px (3x3 max) para secondary e erode 1px (3x3 min) para fg
  const fgBin = new Uint8Array(N);
  for (let i = 0; i < N; i++) fgBin[i] = alpha[i] > 128 ? 255 : 0;

  const dilate1 = (src) => {
    const dst = new Uint8Array(N);
    for (let y = 0; y < CANVAS_H; y++) {
      for (let x = 0; x < CANVAS_W; x++) {
        let m = 0;
        for (let dy = -1; dy <= 1; dy++) {
          const yy = y + dy;
          if (yy < 0 || yy >= CANVAS_H) continue;
          for (let dx = -1; dx <= 1; dx++) {
            const xx = x + dx;
            if (xx < 0 || xx >= CANVAS_W) continue;
            const v = src[yy * CANVAS_W + xx];
            if (v > m) m = v;
          }
        }
        dst[y * CANVAS_W + x] = m;
      }
    }
    return dst;
  };

  const erode1 = (src) => {
    const dst = new Uint8Array(N);
    for (let y = 0; y < CANVAS_H; y++) {
      for (let x = 0; x < CANVAS_W; x++) {
        let m = 255;
        for (let dy = -1; dy <= 1; dy++) {
          const yy = y + dy;
          if (yy < 0 || yy >= CANVAS_H) { m = 0; continue; }
          for (let dx = -1; dx <= 1; dx++) {
            const xx = x + dx;
            if (xx < 0 || xx >= CANVAS_W) { m = 0; continue; }
            const v = src[yy * CANVAS_W + xx];
            if (v < m) m = v;
          }
        }
        dst[y * CANVAS_W + x] = m;
      }
    }
    return dst;
  };

  const secRaw = new Uint8Array(N);
  for (let i = 0; i < N; i++) secRaw[i] = isBlonde[i] ? 255 : 0;
  const secDil = dilate1(secRaw);
  const fgEr = erode1(fgBin);

  // Rim lateral direito suave
  const rim = new Uint8Array(N);
  let yMin = CANVAS_H, yMax = -1;
  for (let y = 0; y < CANVAS_H; y++) {
    for (let x = 0; x < CANVAS_W; x++) {
      if (fgEr[y * CANVAS_W + x] > 128) {
        if (y < yMin) yMin = y;
        if (y > yMax) yMax = y;
      }
    }
  }
  const span = Math.max(1, yMax - yMin);
  for (let y = yMin + Math.floor(span * 0.06); y < yMax - Math.floor(span * 0.06); y++) {
    let xr = -1;
    let count = 0;
    for (let x = 0; x < CANVAS_W; x++) {
      if (fgEr[y * CANVAS_W + x] > 128) { xr = x; count++; }
    }
    if (count < 20 || xr >= CANVAS_W - 4) continue;
    const t = Math.max(0, Math.min(1, (y - yMin) / span));
    const w = Math.max(2, Math.round(9 * Math.pow(Math.sin(t * Math.PI), 0.55)));
    const xa = Math.max(0, xr - 4 - w);
    const xb = Math.max(0, xr - 4);
    for (let x = xa; x < xb; x++) rim[y * CANVAS_W + x] = 255;
  }

  const mBase = new Uint8Array(N);
  const mSec = new Uint8Array(N);
  const mShade = new Uint8Array(N);
  const mShine = new Uint8Array(N);
  const mRim = new Uint8Array(N);
  const mInk = new Uint8Array(N);

  const quant = (v, step) => {
    if (v < 18) return 0;
    return Math.min(255, Math.round(v / step) * step);
  };

  for (let i = 0; i < N; i++) {
    const a = alpha[i];
    if (a <= 20) continue;
    const ks = inkStr[i];
    const sa = Math.min(secDil[i], a);
    const fe = fgEr[i];

    let ba = Math.max(0, fe - sa * 0.85);
    if (fe > 128 && sa < 128) ba = Math.max(ba, fe);

    const shRaw = Math.max(0, Math.min(1, (midLum - 10 - lum[i]) / 28));
    const shA = (!isBlonde[i] && fe > 64) ? shRaw * (1 - ks * 0.85) * 255 : 0;

    const hiBrown = !isBlonde[i] ? Math.max(0, Math.min(1, (lum[i] - (midLum + 14)) / 26)) : 0;
    const hiBlonde = isBlonde[i] ? Math.max(0, Math.min(1, (lum[i] - 218) / 22)) : 0;
    const hiA = fe > 64 ? Math.max(hiBrown, hiBlonde) * (1 - ks) * 255 : 0;

    const rA = ks > 0.65 ? 0 : Math.min(rim[i], a);

    mBase[i] = quant(ba, 16);
    mSec[i] = quant(sa, 16);
    mShade[i] = quant(shA, 32);
    mShine[i] = quant(hiA, 32);
    mRim[i] = quant(rA, 16);
    mInk[i] = quant(ks * a, 32);
  }

  return { base: mBase, secondary: mSec, shade: mShade, shine: mShine, rim: mRim, ink: mInk };
}

function fileSizeSafe(p) {
  return fs.existsSync(p) ? fs.statSync(p).size : 0;
}

async function main() {
  console.log(`=== Building Mad Earth Pixel Catalog v2 (${CANVAS_W}×${CANVAS_H}, RGB Lossless WebP A=255) ===`);

  // Limpa arquivos antigos v1 de assets/ para manter a pasta 100% limpa em v2
  if (fs.existsSync(OUT_ASSETS)) {
    fs.rmSync(OUT_ASSETS, { recursive: true, force: true });
  }
  fs.mkdirSync(OUT_ASSETS, { recursive: true });

  const imp = (rel) => import(pathToFileURL(path.join(PORTRAITS, rel)).href);
  const { brawlerData } = await imp('assets/brawler_hq/partsData.js');
  const { valkyrieData } = await imp('assets/valkyrie_hq/partsData.js');
  const { naraData } = await imp('assets/nara_hq/partsData.js');
  const { eyeSheetData } = await imp('assets/eyes_sheet/hq_expressive/eyesData.js');
  const { femEyeSheetData } = await imp('assets/eyes_sheet/hq_fem_expressive/eyesData.js');
  const { browSheets } = await imp('assets/brows_sheet/browsData.js');
  const { femBrowSheets } = await imp('assets/brows_sheet/femBrowsData.js');
  const { noseSheets } = await imp('assets/noses_sheet/nosesData.js');
  const { femNoseSheets } = await imp('assets/noses_sheet/femNosesData.js');
  const { mouthSheetData } = await imp('assets/mouths_sheet/hq_expressive/mouthsData.js');
  const { femMouthSheetData } = await imp('assets/mouths_sheet/hq_fem_expressive/mouthsData.js');

  const catalog = {
    version: 2,
    canvas: [CANVAS_W, CANVAS_H],
    packing: 'rgb-lossless-webp-a255',
    faces: [],
    ears: [],
    necks: [],
    suits: [],
    eyes: [],
    brows: [],
    noses: [],
    mouths: [],
    hair: [],
  };

  // ==================== 1. CORPOS (HEAD, EARS, NECK, TORSO) ====================
  const bodies = [
    { id: 'brawler_hq', label: 'Brawler HQ (M)', gender: 'M', data: brawlerData, neckTr: 'translate(540 0) scale(0.84 1) translate(-540 0)', earInset: 6, svgDir: 'assets/brawler_hq' },
    { id: 'valkyrie_hq', label: 'Valkyrie HQ (F)', gender: 'F', data: valkyrieData, neckTr: '', earInset: 4, svgDir: 'assets/valkyrie_hq' },
    { id: 'nara_hq', label: 'Nara HQ (F)', gender: 'F', data: naraData, neckTr: '', earInset: 0, svgDir: 'assets/nara_hq' },
  ];

  for (const b of bodies) {
    const faceMasks = await rasterizePartToMaskMap(b.data.head, ['base', 'shade', 'shine', 'rim', 'ink']);
    const facePacked = await savePackedPiece(faceMasks, `assets/faces/${b.id}`);
    catalog.faces.push({
      id: b.id, label: b.label, gender: b.gender, tags: [], frequency: 1,
      fit: { x: 0, y: 0, scale: 1 },
      svgRefBytes: fileSizeSafe(path.join(PORTRAITS, b.svgDir, 'head_base.svg')),
      ...facePacked,
    });

    const earLMasks = await rasterizePartToMaskMap(b.data.ear_left, ['base', 'shade', 'shine', 'ink'], b.earInset ? `translate(${b.earInset} 0)` : '');
    const earRMasks = await rasterizePartToMaskMap(b.data.ear_right, ['base', 'shade', 'shine', 'rim', 'ink'], b.earInset ? `translate(${-b.earInset} 0)` : '');
    catalog.ears.push({
      id: b.id.replace('_hq', '_ears'), label: `Orelhas ${b.label}`, gender: b.gender, tags: [], frequency: 1,
      fit: { x: 0, y: 0, scale: 1 },
      svgRefBytes: fileSizeSafe(path.join(PORTRAITS, b.svgDir, 'ear_left.svg')) + fileSizeSafe(path.join(PORTRAITS, b.svgDir, 'ear_right.svg')),
      left: await savePackedPiece(earLMasks, `assets/ears/${b.id}_L`),
      right: await savePackedPiece(earRMasks, `assets/ears/${b.id}_R`),
    });

    const neckMasks = await rasterizePartToMaskMap(b.data.neck, ['base', 'shade', 'shine', 'rim', 'ink'], b.neckTr);
    const neckPacked = await savePackedPiece(neckMasks, `assets/necks/${b.id}`);
    catalog.necks.push({
      id: b.id.replace('_hq', '_neck'), label: `Pescoço ${b.label}`, gender: b.gender, tags: [], frequency: 1,
      fit: { x: 0, y: 0, scale: 1 },
      svgRefBytes: fileSizeSafe(path.join(PORTRAITS, b.svgDir, 'neck.svg')),
      ...neckPacked,
    });

    const torsoMasks = await rasterizePartToMaskMap(b.data.torso, ['base', 'shade', 'shine', 'rim', 'ink']);
    const torsoPacked = await savePackedPiece(torsoMasks, `assets/suits/${b.id}`);
    catalog.suits.push({
      id: b.id.replace('_hq', '_torso'), label: `Ombros ${b.label}`, gender: b.gender, tags: [], frequency: 1,
      fit: { x: 0, y: 0, scale: 1 },
      svgRefBytes: fileSizeSafe(path.join(PORTRAITS, b.svgDir, 'torso.svg')),
      ...torsoPacked,
    });
  }

  // ==================== 2. OLHOS (coords em 540×720!) ====================
  const EYE_MAP = [['open', 0], ['narrow', 5], ['wide', 6]];
  for (const sheet of [eyeSheetData, femEyeSheetData]) {
    const poses = {};
    for (const [role, idx] of EYE_MAP) {
      const p = sheet.poses[idx] || sheet.poses[0];
      const lMasks = await rasterizePartToMaskMap(p.left, ['sclera', 'shade', 'shine', 'ink']);
      const lUp = await rasterizePathsToMask(p.left.upperShadow);
      if (lUp) lMasks.upperShadow = lUp;

      const rMasks = await rasterizePartToMaskMap(p.right, ['sclera', 'shade', 'shine', 'ink']);
      const rUp = await rasterizePathsToMask(p.right.upperShadow);
      if (rUp) rMasks.upperShadow = rUp;

      poses[role] = {
        left: { cx: p.left.cx * 0.5, cy: p.left.cy * 0.5, ...(await savePackedPiece(lMasks, `assets/eyes/${sheet.id}/${role}_L`, CANONICAL_EYE_ORDER)) },
        right: { cx: p.right.cx * 0.5, cy: p.right.cy * 0.5, ...(await savePackedPiece(rMasks, `assets/eyes/${sheet.id}/${role}_R`, CANONICAL_EYE_ORDER)) },
      };
    }
    // Piscada
    const cxL = sheet.poses[0].left.cx, cyL = sheet.poses[0].left.cy;
    const cxR = sheet.poses[0].right.cx, cyR = sheet.poses[0].right.cy;
    const lash = sheet.gender === 'F' ? 'M-77 -9L-115 -28L-95 -6L-109 -9L-82 6Z' : '';
    const blinkD = 'M-99 -18Q-16 13 87 -3Q-16 32 -99 -18Z' + lash;
    const blL = { ink: await rasterizePathsToMask([[blinkD, '']], `translate(${cxL} ${cyL})`) };
    const blR = { ink: await rasterizePathsToMask([[blinkD, '']], `translate(${cxR} ${cyR}) scale(-1 1)`) };
    poses.blink = {
      left: { cx: cxL * 0.5, cy: cyL * 0.5, ...(await savePackedPiece(blL, `assets/eyes/${sheet.id}/blink_L`, CANONICAL_EYE_ORDER)) },
      right: { cx: cxR * 0.5, cy: cyR * 0.5, ...(await savePackedPiece(blR, `assets/eyes/${sheet.id}/blink_R`, CANONICAL_EYE_ORDER)) },
    };

    catalog.eyes.push({
      id: sheet.id, label: sheet.label, gender: sheet.gender, tags: [], frequency: 1,
      fit: { x: 0, y: 0, scale: 1 },
      irisRadius: (sheet.irisRadius || 21) * 0.5,
      leftCenter: [cxL * 0.5, cyL * 0.5],
      rightCenter: [cxR * 0.5, cyR * 0.5],
      svgRefBytes: fileSizeSafe(path.join(PORTRAITS, `assets/eyes_sheet/${sheet.id}/eyesData.js`)),
      poses,
    });
  }

  // ==================== 3. SOBRANCELHAS ====================
  const BROW_MAP = [['neutral', 0], ['sad', 1], ['angry', 3], ['raised', 5]];
  for (const sheet of [...Object.values(browSheets), ...Object.values(femBrowSheets)]) {
    const poses = {};
    for (const [role, idx] of BROW_MAP) {
      const p = sheet.poses[idx] || sheet.poses[0];
      const lMask = await rasterizePathsToMask(p.left);
      const rMask = await rasterizePathsToMask(p.right);
      poses[role] = {
        left: lMask ? await savePackedPiece({ ink: lMask }, `assets/brows/${sheet.id}/${role}_L`) : null,
        right: rMask ? await savePackedPiece({ ink: rMask }, `assets/brows/${sheet.id}/${role}_R`) : null,
      };
    }
    catalog.brows.push({
      id: sheet.id, label: sheet.label, gender: sheet.gender, tags: [], frequency: 1,
      fit: { x: 0, y: 0, scale: 1 },
      svgRefBytes: fileSizeSafe(path.join(PORTRAITS, `assets/brows_sheet/${sheet.id}.svg`)),
      poses,
    });
  }

  // ==================== 4. NARIZES (1 ÚNICO PACK RGB POR NARIZ!) ====================
  for (const sheet of [...Object.values(noseSheets), ...Object.values(femNoseSheets)]) {
    const masks = await rasterizePartToMaskMap(sheet, ['shade', 'shine', 'ink']);
    const packed = await savePackedPiece(masks, `assets/noses/${sheet.id}`);
    catalog.noses.push({
      id: sheet.id, label: sheet.label, gender: sheet.gender, tags: [], frequency: 1,
      fit: { x: 0, y: 0, scale: 1 },
      svgRefBytes: fileSizeSafe(path.join(PORTRAITS, `assets/noses_sheet/${sheet.id}.svg`)),
      ...packed,
    });
  }

  // ==================== 5. BOCAS (6 POSES) ====================
  const MOUTH_ROLES = ['neutral', 'surprise', 'sad', 'angry', 'happy', 'insane'];
  for (const [sheet, naturalLip] of [[mouthSheetData, null], [femMouthSheetData, '#b85c4a']]) {
    const poses = {};
    for (let i = 0; i < MOUTH_ROLES.length; i++) {
      const role = MOUTH_ROLES[i];
      const p = sheet.poses[i] || sheet.poses[0];
      const masks = await rasterizePartToMaskMap(p, ['lip', 'cavity', 'teeth', 'tongue', 'shade', 'shine', 'hatch', 'ink']);
      poses[role] = {
        top: (p.top || 876) * 0.5,
        ...(await savePackedPiece(masks, `assets/mouths/${sheet.id}/${role}`, CANONICAL_MOUTH_ORDER)),
      };
    }
    catalog.mouths.push({
      id: sheet.id, label: sheet.label, gender: sheet.gender, tags: [], frequency: 1,
      fit: { x: 0, y: 0, scale: 1 },
      naturalLip,
      svgRefBytes: fileSizeSafe(path.join(PORTRAITS, `assets/mouths_sheet/${sheet.id}/mouthsData.js`)),
      poses,
    });
  }

  // ==================== 6. CABELOS (pieces[] ordenáveis por plano front/back!) ====================
  catalog.hair.push({
    id: 'bald', label: 'Sem cabelo (Careca)', gender: 'U', source: 'none',
    tags: [], frequency: 1, allowed: {}, fit: { x: 0, y: 0, scale: 1 },
    svgRefBytes: 0, pieces: [], motion: null,
  });

  // 6A. Cabelo em pixels puros (hair_09_wolfcut_dual)
  {
    const pieces = [];
    for (const [plane, order] of [['back', 0], ['front', 0]]) {
      const masks = await extractHair09Masks(plane);
      const packed = await savePackedPiece(masks, `assets/hair/hair_09_wolfcut_dual/${plane}`);
      if (packed) pieces.push({ id: plane, plane, order, fit: { x: 0, y: 0, scale: 1 }, ...packed });
    }
    catalog.hair.push({
      id: 'hair_09_wolfcut_dual',
      label: 'Desfiado Duas Cores (Pixels Puros)',
      gender: 'F',
      source: 'pixel_native',
      tags: ['punk'],
      frequency: 1,
      allowed: {},
      fit: { x: 0, y: 0, scale: 1 },
      svgRefBytes: 0,
      pieces,
      motion: {
        version: 1,
        space: '540x720',
        rigs: [
          { id: 'nuca', piece: 'back', type: 'grid', guide: [[270, 140], [270, 380], [270, 620]], pin: 0.34, reach: 14, frequencyHz: 2.4, dampingRatio: 0.78 },
          { id: 'franja', piece: 'front', type: 'grid', guide: [[270, 120], [270, 290], [270, 465]], pin: 0.48, reach: 8, frequencyHz: 2.9, dampingRatio: 0.82 },
        ],
      },
    });
  }

  const DEFAULT_HAIR_MOTION = {
    longo_trancas_01: {
      version: 1,
      space: '540x720',
      rigs: [
        { id: 'massa', piece: 'back', type: 'grid', guide: [[176, 181], [122, 420], [160, 678]], pin: 0.28, reach: 14, frequencyHz: 2.1, dampingRatio: 0.88 },
        { id: 'trancas', piece: 'back', type: 'grid', guide: [[398, 245], [408, 425], [412, 600]], pin: 0.16, reach: 18, frequencyHz: 2.9, dampingRatio: 0.72 },
        { id: 'franja', piece: 'front', type: 'grid', guide: [[220, 130], [135, 310], [105, 520]], pin: 0.44, reach: 9, frequencyHz: 2.6, dampingRatio: 0.84 },
      ],
    },
    dreads_gp_01: {
      version: 1,
      space: '540x720',
      rigs: [
        { id: 'dreads_back', piece: 'back', type: 'grid', guide: [[270, 150], [270, 360], [270, 580]], pin: 0.36, reach: 14, frequencyHz: 2.5, dampingRatio: 0.78 },
      ],
    },
    coques_turquesa_01: {
      version: 1,
      space: '540x720',
      rigs: [
        { id: 'pontas_frente', piece: 'front', type: 'grid', guide: [[270, 160], [270, 365], [270, 560]], pin: 0.56, reach: 9, frequencyHz: 3.1, dampingRatio: 0.78 },
      ],
    },
  };

  // 6B. Cabelos SVG existentes convertidos em RGB packed WebP
  const hairPackages = [
    { id: 'hair_01_punk', label: 'Punk Espetado #01', gender: 'U', tags: ['punk'], allowed: {}, dir: path.join(REFS, 'hair_01_punk/svg') },
    { id: 'coques_turquesa_01', label: 'Coques Duplos + Presilhas', gender: 'F', tags: ['punk'], allowed: { material1: ['silver', 'steel', 'gold', 'white', 'black'] }, dir: path.join(REFS, 'coques_turquesa_01/pacote/svg') },
    { id: 'dreads_gp_01', label: 'Dreads GP + Óculos', gender: 'U', tags: ['racer'], allowed: { material1: ['gold', 'bronze', 'silver'], material2: ['silver', 'steel', 'black'] }, dir: path.join(REFS, 'dreads_gp_01/pacote/svg') },
    { id: 'longo_trancas_01', label: 'Longo com Tranças Laterais', gender: 'F', tags: ['punk'], allowed: { material1: ['gold', 'bronze', 'silver'], material2: ['silver', 'steel', 'gold'] }, dir: path.join(REFS, 'longo_trancas_01/pacote/svg') },
  ];

  for (const hp of hairPackages) {
    if (!fs.existsSync(hp.dir)) continue;
    const pieces = [];
    let svgRefBytes = 0;
    for (const plane of ['back', 'front']) {
      const sp = path.join(hp.dir, `${plane}.svg`);
      if (!fs.existsSync(sp)) continue;
      svgRefBytes += fs.statSync(sp).size;
      const groups = extractGroupsFromSvgFile(sp);
      const masks = await rasterizePartToMaskMap(groups, CANONICAL_MASK_ORDER);
      const packed = await savePackedPiece(masks, `assets/hair/${hp.id}/${plane}`);
      if (packed) pieces.push({ id: plane, plane, order: 0, fit: { x: 0, y: 0, scale: 1 }, ...packed });
    }
    catalog.hair.push({
      id: hp.id,
      label: hp.label,
      gender: hp.gender,
      source: 'svg_packed',
      tags: hp.tags,
      frequency: 1,
      allowed: hp.allowed,
      fit: { x: 0, y: 0, scale: 1 },
      svgRefBytes,
      pieces,
      motion: DEFAULT_HAIR_MOTION[hp.id] || null,
    });
  }

  const outCatalog = path.join(OUT_ROOT, 'catalog.json');
  fs.writeFileSync(outCatalog, JSON.stringify(catalog, null, 2), 'utf-8');

  console.log(`\n=== PASS! 100% Bit-Exact Round-Trip Verified (maxDiff = 0, Alpha = 255) ===`);
  console.log(`Generated ${totalVerifiedPacks} RGB packed WebP files (${(totalWebpBytes / 1024).toFixed(1)} KB total — was 310 files / 737.8 KB in v1!).`);
  console.log(`Catalog JSON v2: ${outCatalog} (${(fs.statSync(outCatalog).size / 1024).toFixed(1)} KB)`);

  console.log('\n=== Hair Channel-Packed WebP vs SVG ===');
  for (const h of catalog.hair) {
    const packs = h.pieces.flatMap((p) => p.packs);
    const bytes = packs.reduce((acc, x) => acc + x.bytes, 0);
    console.log(`  ${h.id.padEnd(22)} | ${String(packs.length).padStart(2)} packs | WebP=${(bytes / 1024).toFixed(1).padStart(6)} KB | SVG=${(h.svgRefBytes / 1024).toFixed(1).padStart(6)} KB`);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
