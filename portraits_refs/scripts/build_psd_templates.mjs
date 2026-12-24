/**
 * Mad Earth — Gerador de Templates PSD (540×720 RGBA) para Affinity Photo / Photoshop
 *
 * Gera 9 arquivos `.psd` prontos em `portraits_refs/templates_psd/` com:
 * - Dimensão canônica 540×720 (1:1 com o motor WebGL 2.5D).
 * - Camadas já nomeadas exatamente no padrão do importador do Lab (`front_base`, `front_shade`, etc.)
 *   para funcionar direto com macro / Export Persona (exportar camadas como `<nome>.png`).
 * - Modos de mesclagem e opacidades reais (`overlay` 56%/62%/85%, `multiply` 50%) para prévia fiel ao pintar.
 * - Pasta `_GUIAS_NAO_EXPORTAR` contendo os 3 dummies oficiais (`valkyrie`, `nara`, `brawler`) + linhas de eixo
 *   (no cabelo, posicionada ENTRE `back` e `front`, igual ao Z-order do jogo!) + réguas PSD nativas.
 *
 * Uso: node portraits_refs/scripts/build_psd_templates.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(
  'D:/Users/81358067/.gemini/antigravity/brain/6a2eb8c1-c82c-43e9-a496-a02f6aa94ca0/scratch/resvg_tool/package.json'
);
const { writePsd, readPsd } = require('ag-psd');
const sharp = require('sharp');

const W = 540;
const H = 720;
const ROOT = 'd:/Users/81358067/Desktop/Mad Earth/Mad-Earth';
const DUMMIES_DIR = path.join(ROOT, 'portraits_refs/dummies');
const OUT_DIR = path.join(ROOT, 'portraits_refs/templates_psd');
fs.mkdirSync(OUT_DIR, { recursive: true });

async function loadDummyImageData(filename) {
  const full = path.join(DUMMIES_DIR, filename);
  const { data } = await sharp(full)
    .resize(W, H, { kernel: sharp.kernel.lanczos3 })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { width: W, height: H, data: new Uint8ClampedArray(data) };
}

/** Cria uma imagem RGBA 540×720 com linhas-guia anatômicas nítidas (eixo central, olhos, sobrancelhas, nariz, boca, queixo). */
function createAxesGuideImageData() {
  const data = new Uint8ClampedArray(W * H * 4);
  const put = (x, y, r, g, b, a) => {
    if (x < 0 || x >= W || y < 0 || y >= H) return;
    const i = (y * W + x) * 4;
    data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = a;
  };
  const hLine = (y, x0, x1, r, g, b, a, dashed = false) => {
    for (let x = x0; x <= x1; x++) {
      if (dashed && Math.floor(x / 6) % 2 === 1) continue;
      put(x, y, r, g, b, a);
    }
  };
  const vLine = (x, y0, y1, r, g, b, a, dashed = false) => {
    for (let y = y0; y <= y1; y++) {
      if (dashed && Math.floor(y / 6) % 2 === 1) continue;
      put(x, y, r, g, b, a);
    }
  };
  const cross = (cx, cy, r, g, b, a) => {
    hLine(cy, cx - 8, cx + 8, r, g, b, a);
    vLine(cx, cy - 8, cy + 8, r, g, b, a);
  };

  // Eixo central (x=270) em ciano
  vLine(270, 0, H - 1, 56, 232, 255, 160, true);
  // Topo da cabeça (y=90) e Queixo (y=540)
  hLine(90, 90, 450, 255, 181, 54, 150, true);
  hLine(540, 120, 420, 255, 181, 54, 150, true);
  // Linha das sobrancelhas (y=283) e Pupilas (y=313)
  hLine(283, 120, 420, 126, 231, 135, 140, true);
  hLine(313, 120, 420, 56, 232, 255, 180, false);
  cross(202, 313, 255, 40, 182, 220);
  cross(338, 313, 255, 40, 182, 220);
  // Âncora da boca (270, 438) e base do nariz (y=418)
  hLine(418, 190, 350, 255, 181, 54, 130, true);
  hLine(438, 160, 380, 255, 40, 182, 170, true);
  cross(270, 438, 255, 40, 182, 220);
  // Zona das orelhas (x=125 e x=415)
  vLine(125, 270, 425, 255, 181, 54, 120, true);
  vLine(415, 270, 425, 255, 181, 54, 120, true);

  return { width: W, height: H, data };
}

/** Cria uma camada vazia 540×720 (sem pixels, 100% pronta para pintar no Affinity/Photoshop). */
function emptyLayer(name, opts = {}) {
  return {
    name,
    top: 0,
    left: 0,
    bottom: 0,
    right: 0,
    blendMode: opts.blendMode || 'normal',
    opacity: opts.opacity ?? 1,
    hidden: Boolean(opts.hidden),
  };
}

function group(name, children, opts = {}) {
  return {
    name,
    opened: opts.opened ?? !opts.hidden,
    hidden: Boolean(opts.hidden),
    children, // No ag-psd: ordem bottom -> top (índice 0 = camada mais de baixo!)
  };
}

/** Constrói a lista padrão de camadas por função (ordem bottom -> top: base embaixo, ink no topo!). */
function standardLayers(prefix, names) {
  const pre = prefix ? `${prefix}_` : '';
  const styleOf = (n) => {
    if (n === 'shade') return { blendMode: 'overlay', opacity: 0.56 };
    if (n === 'shine') return { blendMode: 'overlay', opacity: 0.62 };
    if (n === 'rim')   return { blendMode: 'overlay', opacity: 0.85 };
    if (n === 'lip')   return { blendMode: 'multiply', opacity: 0.50 };
    if (n === 'upperShadow') return { blendMode: 'normal', opacity: 0.38 };
    return {};
  };
  return names.map((n) => emptyLayer(`${pre}${n}`, styleOf(n)));
}

async function main() {
  const dummyValkyrie = await loadDummyImageData('valkyrie.png');
  const dummyNara     = await loadDummyImageData('nara.png');
  const dummyBrawler  = await loadDummyImageData('brawler.png');
  const axesGuide     = createAxesGuideImageData();

  function makeGuidesFolder(visible = true) {
    return group('_GUIAS_NAO_EXPORTAR', [
      { name: '_dummy_brawler',  top: 0, left: 0, imageData: dummyBrawler,  opacity: 0.85, hidden: true,  protected: { position: true } },
      { name: '_dummy_nara',     top: 0, left: 0, imageData: dummyNara,     opacity: 0.85, hidden: true,  protected: { position: true } },
      { name: '_dummy_valkyrie', top: 0, left: 0, imageData: dummyValkyrie, opacity: 0.85, hidden: false, protected: { position: true } },
      { name: '_eixos_540x720',  top: 0, left: 0, imageData: axesGuide,     opacity: 0.75, hidden: false, protected: { position: true } },
    ], { opened: false, hidden: !visible });
  }

  // Réguas nativas PSD (snapping automático no Affinity/Photoshop!)
  const nativeGuides = {
    gridAndGuidesInformation: {
      guides: [
        { location: 270, direction: 'vertical' },   // Eixo central
        { location: 90,  direction: 'horizontal' }, // Topo crânio
        { location: 283, direction: 'horizontal' }, // Sobrancelhas
        { location: 313, direction: 'horizontal' }, // Pupilas
        { location: 418, direction: 'horizontal' }, // Base nariz
        { location: 438, direction: 'horizontal' }, // Âncora boca
        { location: 540, direction: 'horizontal' }, // Queixo
      ],
    },
  };

  const HAIR_LAYERS = ['base', 'secondary', 'tertiary', 'material1', 'material2', 'material3', 'shade', 'shine', 'rim', 'hatch', 'ink'];
  const EYE_LAYERS  = ['sclera', 'upperShadow', 'shade', 'shine', 'ink'];
  const MOUTH_LAYERS = ['lip', 'shade', 'shine', 'cavity', 'teeth', 'tongue', 'hatch', 'ink'];

  const templates = [
    {
      file: '01_cabelo.psd',
      // No cabelo, _GUIAS_NAO_EXPORTAR fica ENTRE `back` (embaixo) e `front` (em cima) — exatamente como no jogo!
      children: [
        group('back', standardLayers('back', HAIR_LAYERS), { opened: true }),
        makeGuidesFolder(true),
        group('front', standardLayers('front', HAIR_LAYERS), { opened: true }),
      ],
    },
    {
      file: '02_rosto.psd',
      children: [
        makeGuidesFolder(true),
        ...standardLayers('', ['base', 'shade', 'shine', 'rim', 'hatch', 'ink']),
      ],
    },
    {
      file: '03_macacao.psd',
      // Unificado Pescoço + Ombros + Macacão (com malha 2.5D de torção no pescoço!):
      // base = pele do pescoço, secondary = cor principal do macacão, tertiary = faixas/detalhes do macacão!
      children: [
        makeGuidesFolder(true),
        ...standardLayers('', ['base', 'secondary', 'tertiary', 'material1', 'material2', 'shade', 'shine', 'rim', 'ink']),
      ],
    },
    {
      file: '04_pescoco.psd',
      children: [
        makeGuidesFolder(true),
        ...standardLayers('', ['base', 'shade', 'shine', 'rim', 'hatch', 'ink']),
      ],
    },
    {
      file: '05_orelhas.psd',
      children: [
        makeGuidesFolder(true),
        group('left',  standardLayers('left',  ['base', 'material1', 'shade', 'shine', 'hatch', 'ink']), { opened: true }),
        group('right', standardLayers('right', ['base', 'material1', 'shade', 'shine', 'rim', 'hatch', 'ink']), { opened: true }),
      ],
    },
    {
      file: '06_nariz.psd',
      children: [
        makeGuidesFolder(true),
        ...standardLayers('', ['shade', 'shine', 'material1', 'ink']),
      ],
    },
    {
      file: '07_olhos_com_sobrancelha.psd',
      // Novo padrão integrado: desenhe os dois olhos + sobrancelhas juntos por expressão!
      // O importador do Lab fatia automaticamente em x = 270 (left/right) e desliga sobrancelha separada.
      children: [
        makeGuidesFolder(true),
        group('blink',    standardLayers('blink',    ['ink']), { hidden: true }),
        group('insane',   standardLayers('insane',   EYE_LAYERS), { hidden: true }),
        group('happy',    standardLayers('happy',    EYE_LAYERS), { hidden: true }),
        group('angry',    standardLayers('angry',    EYE_LAYERS), { hidden: true }),
        group('sad',      standardLayers('sad',      EYE_LAYERS), { hidden: true }),
        group('surprise', standardLayers('surprise', EYE_LAYERS), { hidden: true }),
        group('neutral',  standardLayers('neutral',  EYE_LAYERS), { opened: true }),
      ],
    },
    {
      file: '07_olhos.psd',
      children: [
        makeGuidesFolder(true),
        group('blink', [
          ...standardLayers('blink_left', ['ink']),
          ...standardLayers('blink_right', ['ink']),
        ], { hidden: true }),
        group('wide', [
          ...standardLayers('wide_left', EYE_LAYERS),
          ...standardLayers('wide_right', EYE_LAYERS),
        ], { hidden: true }),
        group('narrow', [
          ...standardLayers('narrow_left', EYE_LAYERS),
          ...standardLayers('narrow_right', EYE_LAYERS),
        ], { hidden: true }),
        group('open', [
          ...standardLayers('open_left', EYE_LAYERS),
          ...standardLayers('open_right', EYE_LAYERS),
        ], { opened: true }),
      ],
    },
    {
      file: '08_sobrancelhas.psd',
      children: [
        makeGuidesFolder(true),
        group('angry',   standardLayers('angry',   ['left_ink', 'right_ink']), { hidden: true }),
        group('sad',     standardLayers('sad',     ['left_ink', 'right_ink']), { hidden: true }),
        group('raised',  standardLayers('raised',  ['left_ink', 'right_ink']), { hidden: true }),
        group('neutral', standardLayers('neutral', ['left_ink', 'right_ink']), { opened: true }),
      ],
    },
    {
      file: '09_boca.psd',
      children: [
        makeGuidesFolder(true),
        group('insane',   standardLayers('insane',   MOUTH_LAYERS), { hidden: true }),
        group('happy',    standardLayers('happy',    MOUTH_LAYERS), { hidden: true }),
        group('angry',    standardLayers('angry',    MOUTH_LAYERS), { hidden: true }),
        group('sad',      standardLayers('sad',      MOUTH_LAYERS), { hidden: true }),
        group('surprise', standardLayers('surprise', MOUTH_LAYERS), { hidden: true }),
        group('neutral',  standardLayers('neutral',  MOUTH_LAYERS), { opened: true }),
      ],
    },
  ];

  for (const tpl of templates) {
    const psd = {
      width: W,
      height: H,
      channels: 4,
      bitsPerChannel: 8,
      colorMode: 3, // RGB
      imageResources: nativeGuides,
      children: tpl.children,
    };
    const arrBuf = writePsd(psd, { generateThumbnail: false });
    const outPath = path.join(OUT_DIR, tpl.file);
    fs.writeFileSync(outPath, Buffer.from(arrBuf));

    // Validação de leitura de volta (garante PSD 100% válido para Affinity/Photoshop!)
    const check = readPsd(fs.readFileSync(outPath), { skipLayerImageData: true, skipCompositeImageData: true });
    const countLayers = (nodes) => nodes.reduce((acc, n) => acc + 1 + (n.children ? countLayers(n.children) : 0), 0);
    console.log(`✓ ${tpl.file.padEnd(20)} | ${check.width}×${check.height} | ${String(countLayers(check.children)).padStart(2)} layers/groups | ${(fs.statSync(outPath).size / 1024).toFixed(1)} KB`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
