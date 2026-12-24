/**
 * Gera o catálogo WebP recortado (`game/public/portraits-pixel/catalog.json` + `assets/**\/*.webp`)
 * reaproveitando TODOS os assets vetoriais existentes (rasterizados em máscaras brancas recoloríveis
 * + shade/shine/rim/ink) e incorporando o cabelo em pixels puros `hair_09_wolfcut_dual`.
 *
 * Uso: node portraits_refs/scripts/build_pixel_catalog.mjs [scale=0.5]
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const require = createRequire(
  'D:/Users/81358067/.gemini/antigravity/brain/6a2eb8c1-c82c-43e9-a496-a02f6aa94ca0/scratch/resvg_tool/package.json'
);
const { Resvg } = require('@resvg/resvg-js');
const sharp = require('sharp');

const SCALE = Number(process.argv[2] || 0.5);
const W = Math.round(1080 * SCALE);
const H = Math.round(1440 * SCALE);

const ROOT = 'd:/Users/81358067/Desktop/Mad Earth/Mad-Earth';
const PORTRAITS = path.join(ROOT, 'game/public/portraits');
const REFS = path.join(ROOT, 'portraits_refs');
const OUT_ROOT = path.join(ROOT, 'game/public/portraits-pixel');
const OUT_ASSETS = path.join(OUT_ROOT, 'assets');
fs.mkdirSync(OUT_ASSETS, { recursive: true });

// Cores canônicas de rasterização por função de camada:
// Camadas recoloríveis (base, secondary, material1, material2, lip, rim) são rasterizadas em BRANCO PURO (#ffffff)!
const LAYER_FILL = {
  base: '#ffffff',
  secondary: '#ffffff',
  material1: '#ffffff',
  material2: '#ffffff',
  lip: '#ffffff',
  rim: '#ffffff',
  shade: '#000000',
  socket: '#000000',
  shine: '#ffffff',
  ink: '#100b13',
  hatch: '#100b13',
  lash: '#100b13',
  sclera: '#fcf6ea',
  cavity: '#421625',
  teeth: '#fff2d6',
  tongue: '#b5483d',
};

const LAYER_ALIAS = { black: 'ink', edge: 'rim', line: 'ink' };
const VALID_LAYERS = new Set(Object.keys(LAYER_FILL));

function canonicalLayer(idOrClass) {
  const token = String(idOrClass || '').toLowerCase().split('_').pop();
  const mapped = LAYER_ALIAS[token] || token;
  return VALID_LAYERS.has(mapped) ? mapped : null;
}

function pathsToSvg(paths, fillHex, extraTransform = '') {
  if (!paths || !paths.length) return '';
  let body = '';
  for (const [d, tr] of paths) {
    const trAttr = tr ? ` transform="${tr}"` : '';
    body += `<path d="${d}" fill="${fillHex}"${trAttr}/>`;
  }
  const inner = extraTransform ? `<g transform="${extraTransform}">${body}</g>` : body;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1440" width="${W}" height="${H}">${inner}</svg>`;
}

/**
 * Rasteriza uma string SVG 1080x1440 em WxH via resvg, recorta exatamente no bounding box (+2px)
 * e salva em WebP de alta fidelidade com alpha lossless.
 */
async function rasterizeAndSave(svgText, relPath) {
  if (!svgText) return null;
  const resvg = new Resvg(svgText, {
    fitTo: { mode: 'width', value: W },
    background: 'rgba(0,0,0,0)',
  });
  const rendered = resvg.render();
  const pngBuf = rendered.asPng();
  const { data, info } = await sharp(pngBuf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });

  const pw = info.width;
  const ph = info.height;
  let minX = pw, minY = ph, maxX = -1, maxY = -1;
  for (let y = 0; y < ph; y++) {
    const rowOff = y * pw * 4;
    for (let x = 0; x < pw; x++) {
      if (data[rowOff + x * 4 + 3] > 4) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX) return null;

  const x0 = Math.max(0, minX - 2);
  const y0 = Math.max(0, minY - 2);
  const x1 = Math.min(pw, maxX + 3);
  const y1 = Math.min(ph, maxY + 3);
  const cw = x1 - x0;
  const ch = y1 - y0;

  const outFull = path.join(OUT_ROOT, relPath);
  fs.mkdirSync(path.dirname(outFull), { recursive: true });
  await sharp(pngBuf)
    .extract({ left: x0, top: y0, width: cw, height: ch })
    .webp({ quality: 86, alphaQuality: 90, effort: 5 })
    .toFile(outFull);

  const bytes = fs.statSync(outFull).size;
  return {
    f: relPath.replaceAll('\\', '/'),
    x: Number((x0 / SCALE).toFixed(1)),
    y: Number((y0 / SCALE).toFixed(1)),
    w: Number((cw / SCALE).toFixed(1)),
    h: Number((ch / SCALE).toFixed(1)),
    pw: cw,
    ph: ch,
    bytes,
  };
}

async function rasterizePartObj(partObj, baseRelDir, layerKeys, extraTransform = '') {
  const out = {};
  for (const key of layerKeys) {
    const paths = partObj?.[key];
    if (!paths || !paths.length) continue;
    const fill = LAYER_FILL[key] || '#ffffff';
    const svg = pathsToSvg(paths, fill, extraTransform);
    const info = await rasterizeAndSave(svg, `${baseRelDir}_${key}.webp`);
    if (info) out[key] = info;
  }
  return out;
}

/** Extrai grupos `<g id="...">...</g>` de um SVG do formato pacote (cabelos em portraits_refs). */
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

function fileSizeSafe(p) {
  return fs.existsSync(p) ? fs.statSync(p).size : 0;
}

async function main() {
  console.log(`=== Building Mad Earth Pixel/WebP Catalog (${W}x${H}, scale=${SCALE}) ===`);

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
    version: 1,
    scale: SCALE,
    resolution: [W, H],
    logicalSize: [1080, 1440],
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
    const faceLayers = await rasterizePartObj(b.data.head, `assets/faces/${b.id}`, ['base', 'shade', 'shine', 'rim', 'ink']);
    catalog.faces.push({
      id: b.id, label: b.label, gender: b.gender,
      svgRefBytes: fileSizeSafe(path.join(PORTRAITS, b.svgDir, 'head_base.svg')),
      layers: faceLayers,
    });

    const earL = await rasterizePartObj(b.data.ear_left, `assets/ears/${b.id}_L`, ['base', 'shade', 'shine', 'ink'], b.earInset ? `translate(${b.earInset} 0)` : '');
    const earR = await rasterizePartObj(b.data.ear_right, `assets/ears/${b.id}_R`, ['base', 'shade', 'shine', 'rim', 'ink'], b.earInset ? `translate(${-b.earInset} 0)` : '');
    catalog.ears.push({
      id: b.id.replace('_hq', '_ears'), label: `Orelhas ${b.label}`, gender: b.gender,
      svgRefBytes: fileSizeSafe(path.join(PORTRAITS, b.svgDir, 'ear_left.svg')) + fileSizeSafe(path.join(PORTRAITS, b.svgDir, 'ear_right.svg')),
      left: earL, right: earR,
    });

    const neckLayers = await rasterizePartObj(b.data.neck, `assets/necks/${b.id}`, ['base', 'shade', 'shine', 'rim', 'ink'], b.neckTr);
    catalog.necks.push({
      id: b.id.replace('_hq', '_neck'), label: `Pescoço ${b.label}`, gender: b.gender,
      svgRefBytes: fileSizeSafe(path.join(PORTRAITS, b.svgDir, 'neck.svg')),
      layers: neckLayers,
    });

    const torsoLayers = await rasterizePartObj(b.data.torso, `assets/suits/${b.id}`, ['base', 'shade', 'shine', 'rim', 'ink']);
    catalog.suits.push({
      id: b.id.replace('_hq', '_torso'), label: `Ombros ${b.label}`, gender: b.gender,
      svgRefBytes: fileSizeSafe(path.join(PORTRAITS, b.svgDir, 'torso.svg')),
      layers: torsoLayers,
    });
  }

  // ==================== 2. OLHOS (3 poses abertas + blink) ====================
  // Poses usadas pelos 6 presets do Lab: 0=open, 5=narrow, 6=wide
  const EYE_MAP = [['open', 0], ['narrow', 5], ['wide', 6]];
  for (const sheet of [eyeSheetData, femEyeSheetData]) {
    const poses = {};
    for (const [role, idx] of EYE_MAP) {
      const p = sheet.poses[idx] || sheet.poses[0];
      poses[role] = {
        left: {
          cx: p.left.cx, cy: p.left.cy,
          layers: await rasterizePartObj(p.left, `assets/eyes/${sheet.id}/${role}_L`, ['sclera', 'shade', 'shine', 'ink']),
          upperShadow: (await rasterizeAndSave(pathsToSvg(p.left.upperShadow, '#100b13'), `assets/eyes/${sheet.id}/${role}_L_up.webp`)),
        },
        right: {
          cx: p.right.cx, cy: p.right.cy,
          layers: await rasterizePartObj(p.right, `assets/eyes/${sheet.id}/${role}_R`, ['sclera', 'shade', 'shine', 'ink']),
          upperShadow: (await rasterizeAndSave(pathsToSvg(p.right.upperShadow, '#100b13'), `assets/eyes/${sheet.id}/${role}_R_up.webp`)),
        },
      };
    }
    // Piscada (pálpebra fechada no estilo do gênero)
    const cxL = sheet.poses[0].left.cx, cyL = sheet.poses[0].left.cy;
    const cxR = sheet.poses[0].right.cx, cyR = sheet.poses[0].right.cy;
    const lash = sheet.gender === 'F' ? 'M-77 -9L-115 -28L-95 -6L-109 -9L-82 6Z' : '';
    const blinkD = 'M-99 -18Q-16 13 87 -3Q-16 32 -99 -18Z' + lash;
    poses.blink = {
      left: { cx: cxL, cy: cyL, layers: { ink: await rasterizeAndSave(pathsToSvg([[blinkD, '']], '#100b13', `translate(${cxL} ${cyL})`), `assets/eyes/${sheet.id}/blink_L_ink.webp`) } },
      right: { cx: cxR, cy: cyR, layers: { ink: await rasterizeAndSave(pathsToSvg([[blinkD, '']], '#100b13', `translate(${cxR} ${cyR}) scale(-1 1)`), `assets/eyes/${sheet.id}/blink_R_ink.webp`) } },
    };

    catalog.eyes.push({
      id: sheet.id,
      label: sheet.label,
      gender: sheet.gender,
      irisRadius: sheet.irisRadius || 21,
      leftCenter: [cxL, cyL],
      rightCenter: [cxR, cyR],
      svgRefBytes: fileSizeSafe(path.join(PORTRAITS, `assets/eyes_sheet/${sheet.id}/eyesData.js`)),
      poses,
    });
  }

  // ==================== 3. SOBRANCELHAS (4 poses x L/R) ====================
  const BROW_MAP = [['neutral', 0], ['sad', 1], ['angry', 3], ['raised', 5]];
  for (const sheet of [...Object.values(browSheets), ...Object.values(femBrowSheets)]) {
    const poses = {};
    for (const [role, idx] of BROW_MAP) {
      const p = sheet.poses[idx] || sheet.poses[0];
      poses[role] = {
        left: await rasterizeAndSave(pathsToSvg(p.left, '#100b13'), `assets/brows/${sheet.id}/${role}_L.webp`),
        right: await rasterizeAndSave(pathsToSvg(p.right, '#100b13'), `assets/brows/${sheet.id}/${role}_R.webp`),
      };
    }
    catalog.brows.push({
      id: sheet.id,
      label: sheet.label,
      gender: sheet.gender,
      svgRefBytes: fileSizeSafe(path.join(PORTRAITS, `assets/brows_sheet/${sheet.id}.svg`)),
      poses,
    });
  }

  // ==================== 4. NARIZES (6 modelos) ====================
  for (const sheet of [...Object.values(noseSheets), ...Object.values(femNoseSheets)]) {
    const layers = await rasterizePartObj(sheet, `assets/noses/${sheet.id}`, ['shade', 'shine', 'ink']);
    catalog.noses.push({
      id: sheet.id,
      label: sheet.label,
      gender: sheet.gender,
      svgRefBytes: fileSizeSafe(path.join(PORTRAITS, `assets/noses_sheet/${sheet.id}.svg`)),
      layers,
    });
  }

  // ==================== 5. BOCAS (6 poses padronizadas) ====================
  const MOUTH_ROLES = ['neutral', 'surprise', 'sad', 'angry', 'happy', 'insane'];
  for (const [sheet, naturalLip] of [[mouthSheetData, null], [femMouthSheetData, '#b85c4a']]) {
    const poses = {};
    for (let i = 0; i < MOUTH_ROLES.length; i++) {
      const role = MOUTH_ROLES[i];
      const p = sheet.poses[i] || sheet.poses[0];
      poses[role] = {
        top: p.top,
        layers: await rasterizePartObj(p, `assets/mouths/${sheet.id}/${role}`, ['lip', 'shade', 'shine', 'cavity', 'teeth', 'tongue', 'hatch', 'ink']),
      };
    }
    catalog.mouths.push({
      id: sheet.id,
      label: sheet.label,
      gender: sheet.gender,
      naturalLip,
      svgRefBytes: fileSizeSafe(path.join(PORTRAITS, `assets/mouths_sheet/${sheet.id}/mouthsData.js`)),
      poses,
    });
  }

  // ==================== 6. CABELOS (careca + pixels puros + pacotes SVG!) ====================
  catalog.hair.push({
    id: 'bald',
    label: 'Sem cabelo (Careca)',
    gender: 'U',
    source: 'none',
    svgRefBytes: 0,
    planes: { front: {}, back: {} },
  });

  // 6A. Cabelo em pixels puros (hair_09_wolfcut_dual — ZERO vetorização!)
  const hair09MetaPath = path.join(OUT_ASSETS, 'hair/hair_09_wolfcut_dual/_meta.json');
  if (fs.existsSync(hair09MetaPath)) {
    catalog.hair.push(JSON.parse(fs.readFileSync(hair09MetaPath, 'utf-8')));
  }

  // 6B. Cabelos de pacotes SVG já existentes em portraits_refs/
  const hairPackages = [
    { id: 'hair_01_punk', label: 'Punk Espetado #01', gender: 'U', dir: path.join(REFS, 'hair_01_punk/svg') },
    { id: 'coques_turquesa_01', label: 'Coques Duplos + Presilhas', gender: 'F', dir: path.join(REFS, 'coques_turquesa_01/pacote/svg') },
    { id: 'dreads_gp_01', label: 'Dreads GP + Óculos', gender: 'U', dir: path.join(REFS, 'dreads_gp_01/pacote/svg') },
    { id: 'longo_trancas_01', label: 'Longo com Tranças Laterais', gender: 'F', dir: path.join(REFS, 'longo_trancas_01/pacote/svg') },
  ];

  for (const hp of hairPackages) {
    if (!fs.existsSync(hp.dir)) continue;
    const planes = { front: {}, back: {} };
    let svgRefBytes = 0;
    for (const plane of ['front', 'back']) {
      const sp = path.join(hp.dir, `${plane}.svg`);
      if (!fs.existsSync(sp)) continue;
      svgRefBytes += fs.statSync(sp).size;
      const groups = extractGroupsFromSvgFile(sp);
      planes[plane] = await rasterizePartObj(
        groups,
        `assets/hair/${hp.id}/${plane}`,
        ['base', 'secondary', 'material1', 'material2', 'shade', 'shine', 'rim', 'hatch', 'ink']
      );
    }
    catalog.hair.push({
      id: hp.id,
      label: hp.label,
      gender: hp.gender,
      source: 'svg_rasterized',
      svgRefBytes,
      planes,
    });
  }

  // Salva catalog.json
  const outCatalog = path.join(OUT_ROOT, 'catalog.json');
  fs.writeFileSync(outCatalog, JSON.stringify(catalog, null, 2), 'utf-8');

  // Relatório de tamanho real!
  let totalWebp = 0, fileCount = 0;
  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith('.webp')) {
        totalWebp += fs.statSync(full).size;
        fileCount++;
      }
    }
  }
  walk(OUT_ASSETS);
  console.log(`\nDONE! Generated ${fileCount} cropped WebP files (${(totalWebp / 1024).toFixed(1)} KB total across ALL ${catalog.faces.length} bodies, ${catalog.eyes.length} eye sets, ${catalog.brows.length} brows, ${catalog.noses.length} noses, ${catalog.mouths.length} mouth sets, ${catalog.hair.length} hairs).`);
  console.log(`Catalog JSON: ${outCatalog} (${(fs.statSync(outCatalog).size / 1024).toFixed(1)} KB)`);

  // Mostra resumo por cabelo!
  console.log('\n=== Hair WebP vs SVG Comparison ===');
  for (const h of catalog.hair) {
    const sumPlane = (pl) => Object.values(pl || {}).reduce((acc, x) => acc + (x?.bytes || 0), 0);
    const webpB = sumPlane(h.planes.front) + sumPlane(h.planes.back);
    console.log(`  ${h.id.padEnd(22)} | WebP=${(webpB/1024).toFixed(1).padStart(6)} KB | SVG=${(h.svgRefBytes/1024).toFixed(1).padStart(6)} KB | source=${h.source}`);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
