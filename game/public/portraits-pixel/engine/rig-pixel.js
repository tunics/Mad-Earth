/**
 * Mad Earth — Motor 2.5D Pixel/WebP Paralelo (Canvas 2D pré-composto + DOM CSS mask-image)
 *
 * - 100% independente do motor vetorial SVG (`game/public/portraits/engine/rig.js`).
 * - Espelha a física 2.5D exata (pivôs 1080×1440, paralaxe, hair-motion, piscada, olhar, 6 expressões).
 * - Recolorização EXATA por hex via máscaras brancas (`source-in` no Canvas 2D / `mask-image` no DOM).
 * - Cache global de imagens WebP compartilhado entre instâncias (ideal para Stress Test 4× / 12×).
 */

export const PIXEL_PRESETS = {
  Padrão:   { mouth: 'neutral',  eye: 'open',   browL: 'neutral', browR: 'neutral', pupilRadius: 14 },
  Surpreso: { mouth: 'surprise', eye: 'wide',   browL: 'raised',  browR: 'raised',  pupilRadius: 6  },
  Triste:   { mouth: 'sad',      eye: 'narrow', browL: 'sad',     browR: 'sad',     pupilRadius: 14 },
  Furioso:  { mouth: 'angry',    eye: 'narrow', browL: 'angry',   browR: 'angry',   pupilRadius: 14 },
  Feliz:    { mouth: 'happy',    eye: 'narrow', browL: 'neutral', browR: 'neutral', pupilRadius: 14 },
  Insano:   { mouth: 'insane',   eye: 'wide',   browL: 'raised',  browR: 'angry',   pupilRadius: 19 },
};

export const LIGHT_PRESETS = [
  { id: 'paris',   label: 'Paris Neon',  rim: '#ff28b6', bg: '#291332' },
  { id: 'atacama', label: 'Atacama Sol', rim: '#ff9a1f', bg: '#261710' },
  { id: 'garage',  label: 'Garagem',     rim: '#38e8ff', bg: '#0f1c24' },
  { id: 'market',  label: 'Mercado',     rim: '#8cff4d', bg: '#152414' },
];

export const DEFAULT_STATE = {
  // Peças
  face: 'valkyrie_hq',
  hair: 'hair_09_wolfcut_dual',
  eyes: 'hq_fem_expressive',
  brows: 'fem_arched',
  nose: 'hq_fem_delicate',
  mouth: 'hq_fem_expressive',
  ears: 'valkyrie_ears',
  neck: 'valkyrie_neck',
  suit: 'valkyrie_torso',

  // Cores exatas (hex)
  skin: '#dc925f',
  hairColor: '#5c3324',
  secondary: '#f2dec0',
  material1: '#edb747',
  material2: '#d4dbe1',
  iris: '#8a4a24',
  lipEnabled: false,
  lipColor: '#c81d4e',
  rim: '#ff28b6',
  bg: '#291332',

  // Iluminação & camadas
  side: 0, // 0 = direita, 1 = esquerda
  contrast: 100, // shade
  gloss: 90,     // shine
  power: 95,     // rim
  density: 85,   // hatch
  showBg: true,
  showShade: true,
  showShine: true,
  showRim: true,
  showInk: true,

  // Expressão e movimento
  expression: 'Padrão',
  mouthPose: 'neutral',
  eyePose: 'open',
  browL: 'neutral',
  browR: 'neutral',
  pupilRadius: 14,
  amp: 88,
  delay: 42,
  idle: true,
  blink: true,
  sacc: true,
};

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const DEG = Math.PI / 180;

// ==================== CACHE GLOBAL DE IMAGENS WEBP ====================
const imageCache = new Map(); // fullUrl -> { promise, img, loaded, bytes, pw, ph }

function loadImage(baseUrl, entry) {
  if (!entry || !entry.f) return Promise.resolve(null);
  const url = baseUrl + entry.f;
  const cached = imageCache.get(url);
  if (cached) return cached.promise;

  const rec = {
    url,
    img: null,
    loaded: false,
    bytes: entry.bytes || 0,
    pw: entry.pw || 0,
    ph: entry.ph || 0,
    promise: null,
  };
  rec.promise = new Promise((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      rec.img = img;
      rec.loaded = true;
      resolve(img);
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
  imageCache.set(url, rec);
  return rec.promise;
}

function getCachedImg(baseUrl, entry) {
  if (!entry || !entry.f) return null;
  const rec = imageCache.get(baseUrl + entry.f);
  return rec && rec.loaded ? rec.img : null;
}

export function getGlobalCacheStats() {
  let files = 0, bytes = 0, vram = 0;
  for (const rec of imageCache.values()) {
    if (rec.loaded) {
      files++;
      bytes += rec.bytes;
      vram += rec.pw * rec.ph * 4;
    }
  }
  return { files, bytes, vram };
}

// ==================== HELPERS DE CANVAS 2D ====================
function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

// Cache de tintagem individual (reutilizado no rebuild de peças)
const tintScratch = makeCanvas(540, 720);
const tintCtx = tintScratch.getContext('2d');

function drawTinted(ctx, img, color, dx, dy, dw, dh, mirrorAroundX = null) {
  if (!img) return;
  const tw = Math.max(1, img.naturalWidth || img.width);
  const th = Math.max(1, img.naturalHeight || img.height);
  if (tintScratch.width < tw || tintScratch.height < th) {
    tintScratch.width = Math.max(tintScratch.width, tw);
    tintScratch.height = Math.max(tintScratch.height, th);
  }
  tintCtx.globalCompositeOperation = 'source-over';
  tintCtx.clearRect(0, 0, tw, th);
  tintCtx.drawImage(img, 0, 0, tw, th);
  tintCtx.globalCompositeOperation = 'source-in';
  tintCtx.fillStyle = color;
  tintCtx.fillRect(0, 0, tw, th);
  tintCtx.globalCompositeOperation = 'source-over';

  if (mirrorAroundX !== null) {
    ctx.save();
    ctx.translate(mirrorAroundX * 2, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(tintScratch, 0, 0, tw, th, dx, dy, dw, dh);
    ctx.restore();
  } else {
    ctx.drawImage(tintScratch, 0, 0, tw, th, dx, dy, dw, dh);
  }
}

// Padrão de pontilhado do fundo (igual ao SVG Lab)
let dotPatternCanvas = null;
function getDotPatternCanvas() {
  if (dotPatternCanvas) return dotPatternCanvas;
  dotPatternCanvas = makeCanvas(13, 13);
  const c = dotPatternCanvas.getContext('2d');
  c.fillStyle = 'rgba(0,0,0,0.23)';
  c.beginPath();
  c.arc(4, 4, 2, 0, Math.PI * 2);
  c.fill();
  return dotPatternCanvas;
}

function unionBox(entries, mirrorRim = false) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [k, e] of entries) {
    if (!e) continue;
    let ex = e.x;
    if (k === 'rim' && mirrorRim) ex = 1080 - (e.x + e.w);
    x0 = Math.min(x0, ex);
    y0 = Math.min(y0, e.y);
    x1 = Math.max(x1, ex + e.w);
    y1 = Math.max(y1, e.y + e.h);
  }
  if (!isFinite(x0)) return null;
  return { x: x0, y: y0, w: Math.max(1, x1 - x0), h: Math.max(1, y1 - y0) };
}

/**
 * Pré-compõe uma peça rígida (base + secondary + material1 + material2 + shade/shine/rim overlay
 * mascarados na silhueta + hatch + ink) em um único OffscreenCanvas recortado!
 * Rodado SOMENTE quando troca peça/cor/slider — custo ZERO no loop de 60 FPS.
 */
function composeRigidPart(baseUrl, layers, opts) {
  if (!layers) return null;
  const {
    scale = 0.5,
    baseColor = '#dc925f',
    secondaryColor = '#f2dec0',
    material1Color = '#edb747',
    material2Color = '#d4dbe1',
    rimColor = '#ff28b6',
    side = 0,
    contrast = 1,
    gloss = 0.9,
    power = 0.95,
    density = 0.85,
    showShade = true,
    showShine = true,
    showRim = true,
    showInk = true,
    includeRim = true,
    rimOverride = null, // permite usar rim da orelha direita espelhado na esquerda!
    mirrorRim = false,
  } = opts;

  const effRim = includeRim ? (rimOverride || layers.rim || null) : null;
  const entries = [
    ['base', layers.base],
    ['secondary', layers.secondary],
    ['material1', layers.material1],
    ['material2', layers.material2],
    ['shade', layers.shade],
    ['shine', layers.shine],
    ['rim', effRim],
    ['hatch', layers.hatch],
    ['ink', layers.ink],
  ].filter(([, e]) => Boolean(e));

  if (!entries.length) return null;
  const box = unionBox(entries, mirrorRim);
  if (!box) return null;

  const pw = Math.max(1, Math.ceil(box.w * scale));
  const ph = Math.max(1, Math.ceil(box.h * scale));
  const canvas = makeCanvas(pw, ph);
  const ctx = canvas.getContext('2d');
  ctx.scale(scale, scale);
  ctx.translate(-box.x, -box.y);

  // 1. Camadas de cor base (silhueta opaca)
  const silCanvas = makeCanvas(pw, ph);
  const sctx = silCanvas.getContext('2d');
  sctx.scale(scale, scale);
  sctx.translate(-box.x, -box.y);

  const colorSlots = [
    ['base', baseColor],
    ['secondary', secondaryColor],
    ['material1', material1Color],
    ['material2', material2Color],
  ];
  let hasSilhouette = false;
  for (const [k, col] of colorSlots) {
    const e = layers[k];
    const img = getCachedImg(baseUrl, e);
    if (!img) continue;
    drawTinted(ctx, img, col, e.x, e.y, e.w, e.h);
    sctx.drawImage(img, e.x, e.y, e.w, e.h);
    hasSilhouette = true;
  }

  // 2. Iluminação Overlay (shade, shine, rim) mascarada na silhueta para ZERO vazamento!
  if (hasSilhouette) {
    if (showShade && layers.shade && contrast > 0) {
      const img = getCachedImg(baseUrl, layers.shade);
      if (img) {
        ctx.save();
        ctx.globalCompositeOperation = 'overlay';
        ctx.globalAlpha = clamp(0.56 * contrast, 0, 1);
        ctx.drawImage(img, layers.shade.x, layers.shade.y, layers.shade.w, layers.shade.h);
        ctx.restore();
      }
    }
    if (showShine && layers.shine && gloss > 0) {
      const img = getCachedImg(baseUrl, layers.shine);
      if (img) {
        ctx.save();
        ctx.globalCompositeOperation = 'overlay';
        ctx.globalAlpha = clamp(0.62 * gloss, 0, 1);
        ctx.drawImage(img, layers.shine.x, layers.shine.y, layers.shine.w, layers.shine.h);
        ctx.restore();
      }
    }
    if (showRim && effRim && power > 0) {
      const img = getCachedImg(baseUrl, effRim);
      if (img) {
        ctx.save();
        ctx.globalCompositeOperation = 'overlay';
        ctx.globalAlpha = clamp(0.85 * power, 0, 1);
        drawTinted(ctx, img, rimColor, effRim.x, effRim.y, effRim.w, effRim.h, mirrorRim ? 540 : null);
        ctx.restore();
      }
    }
    // Recorta o overlay exatamente no alpha da silhueta
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'destination-in';
    ctx.drawImage(silCanvas, 0, 0);
    ctx.restore();
  }

  // 3. Hachura e traço preto por cima de tudo
  if (showInk && layers.hatch && density > 0) {
    const img = getCachedImg(baseUrl, layers.hatch);
    if (img) {
      ctx.save();
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = clamp(density, 0, 1);
      ctx.drawImage(img, layers.hatch.x, layers.hatch.y, layers.hatch.w, layers.hatch.h);
      ctx.restore();
    }
  }
  if (showInk && layers.ink) {
    const img = getCachedImg(baseUrl, layers.ink);
    if (img) {
      ctx.save();
      ctx.globalCompositeOperation = 'source-over';
      ctx.drawImage(img, layers.ink.x, layers.ink.y, layers.ink.w, layers.ink.h);
      ctx.restore();
    }
  }

  return { canvas, x: box.x, y: box.y, w: box.w, h: box.h, pw, ph };
}

// Aplica transformações 2D no Canvas com a mesma convenção do SVG `around(cx, cy, ...)`
function applyAround(ctx, cx, cy, fn) {
  ctx.translate(cx, cy);
  fn();
  ctx.translate(-cx, -cy);
}

function applySkewX(ctx, deg) {
  if (!deg) return;
  ctx.transform(1, 0, Math.tan(deg * DEG), 1, 0, 0);
}

function applyHairMatrix(ctx, shear, stretch) {
  const rootY = 180;
  ctx.transform(1, 0, shear, 1 + stretch, -rootY * shear, -rootY * stretch);
}

// ==================== INSTÂNCIA DO RETRATO PIXEL 2.5D ====================
export function createPixelPortrait(host, catalog, initial = {}) {
  const baseUrl = initial.baseUrl || '../portraits-pixel/';
  const scale = catalog.scale || 0.5;
  const W = Math.round(1080 * scale);
  const H = Math.round(1440 * scale);

  const state = { ...DEFAULT_STATE, ...initial };
  delete state.baseUrl;
  delete state.mode;

  let mode = initial.mode === 'dom' ? 'dom' : 'canvas'; // 'canvas' | 'dom'
  let destroyed = false;
  let dirtyCache = true;
  let domDirty = true;
  let loadGeneration = 0;

  // Lookup rápido no catálogo
  const find = (catKey, id) => {
    const list = catalog[catKey] || [];
    return list.find((item) => item.id === id) || list[0] || null;
  };

  function resolveParts() {
    return {
      face: find('faces', state.face),
      hair: find('hair', state.hair),
      eyes: find('eyes', state.eyes),
      brows: find('brows', state.brows),
      nose: find('noses', state.nose),
      mouth: find('mouths', state.mouth),
      ears: find('ears', state.ears),
      neck: find('necks', state.neck),
      suit: find('suits', state.suit),
    };
  }

  // Coleta as entradas WebP: `priorityOnly=true` pega só a pose atual (~25 arqs) para 1º frame instantâneo!
  function collectActiveEntries(parts, priorityOnly = false) {
    const byCat = {
      body: [],
      hair: [],
      eyes: [],
      brows: [],
      nose: [],
      mouth: [],
    };
    const pushObj = (arr, obj) => {
      if (!obj) return;
      for (const v of Object.values(obj)) {
        if (v && v.f) arr.push(v);
      }
    };
    pushObj(byCat.body, parts.face?.layers);
    pushObj(byCat.body, parts.ears?.left);
    pushObj(byCat.body, parts.ears?.right);
    pushObj(byCat.body, parts.neck?.layers);
    pushObj(byCat.body, parts.suit?.layers);

    pushObj(byCat.hair, parts.hair?.planes?.front);
    pushObj(byCat.hair, parts.hair?.planes?.back);

    if (parts.eyes?.poses) {
      const eyeKeys = priorityOnly ? [state.eyePose, 'blink'] : Object.keys(parts.eyes.poses);
      for (const k of eyeKeys) {
        const pose = parts.eyes.poses[k];
        if (!pose) continue;
        pushObj(byCat.eyes, pose.left?.layers);
        if (pose.left?.upperShadow) byCat.eyes.push(pose.left.upperShadow);
        pushObj(byCat.eyes, pose.right?.layers);
        if (pose.right?.upperShadow) byCat.eyes.push(pose.right.upperShadow);
      }
    }
    if (parts.brows?.poses) {
      const browKeys = priorityOnly ? [state.browL, state.browR] : Object.keys(parts.brows.poses);
      for (const k of new Set(browKeys)) {
        const pose = parts.brows.poses[k];
        if (!pose) continue;
        if (pose.left) byCat.brows.push(pose.left);
        if (pose.right) byCat.brows.push(pose.right);
      }
    }
    pushObj(byCat.nose, parts.nose?.layers);
    if (parts.mouth?.poses) {
      const mouthKeys = priorityOnly ? [state.mouthPose] : Object.keys(parts.mouth.poses);
      for (const k of mouthKeys) {
        const pose = parts.mouth.poses[k];
        if (!pose) continue;
        pushObj(byCat.mouth, pose.layers);
      }
    }
    return byCat;
  }

  // Canvas principal + caches pré-compostos (Modo Canvas 2D)
  let mainCanvas = null;
  let mainCtx = null;
  const headCanvas = makeCanvas(W, H); // usado para compor rosto + facial + overlay + clip!
  const headCtx = headCanvas.getContext('2d');
  const eyeScratch = makeCanvas(Math.ceil(260 * scale), Math.ceil(160 * scale));
  const eyeCtx = eyeScratch.getContext('2d');

  let partCache = {
    torso: null,
    neck: null,
    backHair: null,
    frontHair: null,
    earL: null,
    earR: null,
    headBase: null,
    headSil: null,
  };

  // Nós do modo DOM (`mask-image`)
  let domRoot = null;
  let domScaler = null;
  let domRefs = {};
  let domResizeObserver = null;

  function mountHost() {
    if (domResizeObserver) {
      domResizeObserver.disconnect();
      domResizeObserver = null;
    }
    host.innerHTML = '';
    if (mode === 'canvas') {
      mainCanvas = document.createElement('canvas');
      mainCanvas.width = W;
      mainCanvas.height = H;
      mainCanvas.style.cssText = 'display:block;width:100%;height:auto;aspect-ratio:3/4;';
      host.appendChild(mainCanvas);
      mainCtx = mainCanvas.getContext('2d');
      domRoot = null;
      domRefs = {};
    } else {
      mainCanvas = null;
      mainCtx = null;
      const wrap = document.createElement('div');
      wrap.className = 'px-dom-wrap';
      wrap.style.cssText = 'position:relative;width:100%;aspect-ratio:3/4;overflow:hidden;user-select:none;-webkit-user-select:none;';
      const scaler = document.createElement('div');
      scaler.className = 'px-dom-stage';
      scaler.style.cssText = 'position:absolute;left:0;top:0;width:1080px;height:1440px;transform-origin:0 0;isolation:isolate;';
      wrap.appendChild(scaler);
      host.appendChild(wrap);
      domRoot = wrap;
      domScaler = scaler;

      const syncScale = () => {
        if (!domRoot || !domScaler) return;
        const rect = domRoot.getBoundingClientRect();
        const s = (rect.width || 360) / 1080;
        domScaler.style.transform = `scale(${s})`;
      };
      domResizeObserver = new ResizeObserver(syncScale);
      domResizeObserver.observe(wrap);
      syncScale();
      domDirty = true;
    }
  }

  // ==================== PRELOAD ASSÍNCRONO (2 FASES: POSE ATUAL INSTANTÂNEA + RESTO EM BACKGROUND) ====================
  async function ensureLoaded() {
    const gen = ++loadGeneration;
    const parts = resolveParts();
    // Fase 1: só a pose ativa (~28 WebPs) -> pinta instantaneamente!
    const prio = Object.values(collectActiveEntries(parts, true)).flat();
    await Promise.all(prio.map((e) => loadImage(baseUrl, e)));
    if (destroyed || gen !== loadGeneration) return;
    dirtyCache = true;
    domDirty = true;
    if (mode === 'canvas') rebuildPartCache();
    else rebuildDomTree();
    render(prev || 0, lastAim);

    // Fase 2: aquece as demais poses de expressão em background para trocas sem piscar
    const rest = Object.values(collectActiveEntries(parts, false)).flat();
    await Promise.all(rest.map((e) => loadImage(baseUrl, e)));
  }

  // ==================== REBUILD DO CACHE CANVAS 2D ====================
  function rebuildPartCache() {
    const parts = resolveParts();
    const contrast = state.contrast / 100;
    const gloss = state.gloss / 100;
    const power = state.power / 100;
    const density = state.density / 100;
    const leftSide = Boolean(Number(state.side));

    const common = {
      scale,
      rimColor: state.rim,
      side: state.side,
      contrast,
      gloss,
      power,
      density,
      showShade: state.showShade,
      showShine: state.showShine,
      showRim: state.showRim,
      showInk: state.showInk,
    };

    partCache.torso = composeRigidPart(baseUrl, parts.suit?.layers, {
      ...common,
      baseColor: state.skin,
      mirrorRim: leftSide,
    });

    partCache.neck = composeRigidPart(baseUrl, parts.neck?.layers, {
      ...common,
      baseColor: state.skin,
      mirrorRim: leftSide,
    });

    partCache.backHair = composeRigidPart(baseUrl, parts.hair?.planes?.back, {
      ...common,
      baseColor: state.hairColor,
      secondaryColor: state.secondary,
      material1Color: state.material1,
      material2Color: state.material2,
      mirrorRim: leftSide,
    });

    partCache.frontHair = composeRigidPart(baseUrl, parts.hair?.planes?.front, {
      ...common,
      baseColor: state.hairColor,
      secondaryColor: state.secondary,
      material1Color: state.material1,
      material2Color: state.material2,
      mirrorRim: leftSide,
    });

    // Orelhas: luz lateral só na orelha do lado iluminado!
    partCache.earL = composeRigidPart(baseUrl, parts.ears?.left, {
      ...common,
      baseColor: state.skin,
      includeRim: leftSide,
      rimOverride: leftSide ? parts.ears?.right?.rim : null,
      mirrorRim: true,
    });
    partCache.earR = composeRigidPart(baseUrl, parts.ears?.right, {
      ...common,
      baseColor: state.skin,
      includeRim: !leftSide,
      mirrorRim: false,
    });

    // Cabeça base (sem rim, pois o rim vai POR CIMA do facial!)
    partCache.headBase = composeRigidPart(baseUrl, parts.face?.layers, {
      ...common,
      baseColor: state.skin,
      includeRim: false,
    });

    // Silhueta da cabeça (base + ink) para clipar `facial` sem cortar a borda preta!
    const fLayers = parts.face?.layers;
    if (fLayers && (fLayers.base || fLayers.ink)) {
      const sil = makeCanvas(W, H);
      const sctx = sil.getContext('2d');
      sctx.scale(scale, scale);
      const bImg = getCachedImg(baseUrl, fLayers.base);
      const iImg = getCachedImg(baseUrl, fLayers.ink);
      if (bImg) sctx.drawImage(bImg, fLayers.base.x, fLayers.base.y, fLayers.base.w, fLayers.base.h);
      if (iImg) sctx.drawImage(iImg, fLayers.ink.x, fLayers.ink.y, fLayers.ink.w, fLayers.ink.h);
      partCache.headSil = sil;
    } else {
      partCache.headSil = null;
    }

    dirtyCache = false;
  }

  // ==================== REBUILD DA ÁRVORE DOM (CSS mask-image) ====================
  function makeMaskDiv(entry, color, extraStyle = '', mirrorX = false) {
    if (!entry) return '';
    const x = mirrorX ? 1080 - (entry.x + entry.w) : entry.x;
    const url = `url('${baseUrl}${entry.f}')`;
    const flip = mirrorX ? 'transform:scaleX(-1);' : '';
    return `<div style="position:absolute;left:${x}px;top:${entry.y}px;width:${entry.w}px;height:${entry.h}px;background:${color};-webkit-mask-image:${url};mask-image:${url};-webkit-mask-size:100% 100%;mask-size:100% 100%;-webkit-mask-repeat:no-repeat;mask-repeat:no-repeat;${flip}${extraStyle}"></div>`;
  }

  function makeImgEl(entry, extraStyle = '') {
    if (!entry) return '';
    return `<img src="${baseUrl}${entry.f}" alt="" draggable="false" style="position:absolute;left:${entry.x}px;top:${entry.y}px;width:${entry.w}px;height:${entry.h}px;pointer-events:none;${extraStyle}">`;
  }

  function buildDomRigidPart(layers, opts) {
    if (!layers) return '';
    const {
      baseColor,
      secondaryColor = state.secondary,
      material1Color = state.material1,
      material2Color = state.material2,
      includeRim = true,
      rimOverride = null,
      mirrorRim = false,
    } = opts;
    const contrast = clamp(0.56 * (state.contrast / 100), 0, 1);
    const gloss = clamp(0.62 * (state.gloss / 100), 0, 1);
    const power = clamp(0.85 * (state.power / 100), 0, 1);
    const density = clamp(state.density / 100, 0, 1);

    let html = '';
    if (layers.base) html += makeMaskDiv(layers.base, baseColor);
    if (layers.secondary) html += makeMaskDiv(layers.secondary, secondaryColor);
    if (layers.material1) html += makeMaskDiv(layers.material1, material1Color);
    if (layers.material2) html += makeMaskDiv(layers.material2, material2Color);

    if (state.showShade && layers.shade && contrast > 0) {
      html += makeImgEl(layers.shade, `mix-blend-mode:overlay;opacity:${contrast.toFixed(3)};`);
    }
    if (state.showShine && layers.shine && gloss > 0) {
      html += makeImgEl(layers.shine, `mix-blend-mode:overlay;opacity:${gloss.toFixed(3)};`);
    }
    const effRim = includeRim ? (rimOverride || layers.rim) : null;
    if (state.showRim && effRim && power > 0) {
      html += makeMaskDiv(effRim, state.rim, `mix-blend-mode:overlay;opacity:${power.toFixed(3)};`, mirrorRim);
    }
    if (state.showInk && layers.hatch && density > 0) {
      html += makeImgEl(layers.hatch, `opacity:${density.toFixed(3)};`);
    }
    if (state.showInk && layers.ink) {
      html += makeImgEl(layers.ink);
    }
    return html;
  }

  function rebuildDomTree() {
    if (!domScaler) return;
    const parts = resolveParts();
    const leftSide = Boolean(Number(state.side));
    const contrast = clamp(0.56 * (state.contrast / 100), 0, 1);
    const gloss = clamp(0.62 * (state.gloss / 100), 0, 1);
    const power = clamp(0.85 * (state.power / 100), 0, 1);

    const eyePoseData = parts.eyes?.poses?.[state.eyePose] || parts.eyes?.poses?.open;
    const blinkPoseData = parts.eyes?.poses?.blink;
    const browLImg = parts.brows?.poses?.[state.browL]?.left || parts.brows?.poses?.neutral?.left;
    const browRImg = parts.brows?.poses?.[state.browR]?.right || parts.brows?.poses?.neutral?.right;
    const mouthPoseData = parts.mouth?.poses?.[state.mouthPose] || parts.mouth?.poses?.neutral;

    const buildDomEye = (sideKey, sideIdx) => {
      const ed = eyePoseData?.[sideKey];
      const bd = blinkPoseData?.[sideKey];
      if (!ed) return '';
      const sc = ed.layers?.sclera;
      const irisR = parts.eyes?.irisRadius || 21;
      const pupR = state.pupilRadius || 14;
      const scUrl = sc ? `url('${baseUrl}${sc.f}')` : 'none';
      const scleraClipStyle = sc
        ? `position:absolute;left:${sc.x}px;top:${sc.y}px;width:${sc.w}px;height:${sc.h}px;-webkit-mask-image:${scUrl};mask-image:${scUrl};-webkit-mask-size:100% 100%;mask-size:100% 100%;-webkit-mask-repeat:no-repeat;mask-repeat:no-repeat;`
        : '';

      const relCx = sc ? ed.cx - sc.x : 0;
      const relCy = sc ? ed.cy - sc.y : 0;

      const pupilHtml = sc
        ? `<div style="${scleraClipStyle}">
             <img src="${baseUrl}${sc.f}" alt="" style="position:absolute;inset:0;width:100%;height:100%;">
             <div data-r="pupil${sideIdx}" style="position:absolute;left:${relCx}px;top:${relCy}px;width:0;height:0;">
               <div style="position:absolute;left:${-irisR}px;top:${-irisR}px;width:${irisR * 2}px;height:${irisR * 2}px;border-radius:50%;background:${state.iris};box-shadow:inset 0 0 0 3px #100b13;"></div>
               <div style="position:absolute;left:${-pupR}px;top:${-pupR}px;width:${pupR * 2}px;height:${pupR * 2}px;border-radius:50%;background:#100b13;"></div>
               <div style="position:absolute;left:${-irisR * 0.42}px;top:${-irisR * 0.48}px;width:${irisR * 0.44}px;height:${irisR * 0.44}px;border-radius:50%;background:#fff;"></div>
             </div>
             ${ed.upperShadow ? `<img src="${baseUrl}${ed.upperShadow.f}" alt="" style="position:absolute;left:${ed.upperShadow.x - sc.x}px;top:${ed.upperShadow.y - sc.y}px;width:${ed.upperShadow.w}px;height:${ed.upperShadow.h}px;opacity:0.38;">` : ''}
           </div>`
        : '';

      const socketHtml = (state.showShade && ed.layers?.shade)
        ? makeImgEl(ed.layers.shade, `mix-blend-mode:overlay;opacity:${contrast.toFixed(3)};`)
        : '';
      const shineHtml = (state.showShine && ed.layers?.shine)
        ? makeImgEl(ed.layers.shine, `mix-blend-mode:overlay;opacity:${gloss.toFixed(3)};`)
        : '';
      const inkHtml = (state.showInk && ed.layers?.ink) ? makeImgEl(ed.layers.ink) : '';
      const blinkHtml = (state.showInk && bd?.layers?.ink) ? makeImgEl(bd.layers.ink) : '';

      return `
        <div data-r="orb${sideIdx}" style="position:absolute;inset:0;transform-origin:${ed.cx}px ${ed.cy}px;">
          ${socketHtml}${pupilHtml}${shineHtml}${inkHtml}
        </div>
        <div data-r="closed${sideIdx}" style="position:absolute;inset:0;transform-origin:${ed.cx}px ${ed.cy}px;display:none;">
          ${blinkHtml}
        </div>`;
    };

    const mL = mouthPoseData?.layers || {};
    const lipCol = state.lipEnabled ? state.lipColor : (parts.mouth?.naturalLip || '#b85c4a');
    const lipOp = state.lipEnabled ? 0.72 : (parts.mouth?.naturalLip ? 0.36 : 0.25);
    const mouthHtml =
      (mL.lip ? makeMaskDiv(mL.lip, lipCol, `mix-blend-mode:multiply;opacity:${lipOp};`) : '') +
      (state.showShade && mL.shade ? makeImgEl(mL.shade, `mix-blend-mode:overlay;opacity:${contrast.toFixed(3)};`) : '') +
      (state.showShine && mL.shine ? makeImgEl(mL.shine, `mix-blend-mode:overlay;opacity:${gloss.toFixed(3)};`) : '') +
      (mL.cavity ? makeImgEl(mL.cavity) : '') +
      (mL.teeth ? makeImgEl(mL.teeth) : '') +
      (mL.tongue ? makeImgEl(mL.tongue) : '') +
      (state.showInk && mL.hatch ? makeImgEl(mL.hatch, `opacity:${(state.density / 100).toFixed(3)};`) : '') +
      (state.showInk && mL.ink ? makeImgEl(mL.ink) : '');

    const nL = parts.nose?.layers || {};
    const noseHtml =
      (state.showShade && nL.shade ? makeImgEl(nL.shade, `mix-blend-mode:overlay;opacity:${contrast.toFixed(3)};`) : '') +
      (state.showShine && nL.shine ? makeImgEl(nL.shine, `mix-blend-mode:overlay;opacity:${gloss.toFixed(3)};`) : '') +
      (state.showInk && nL.ink ? makeImgEl(nL.ink) : '');

    const faceRim = parts.face?.layers?.rim;
    const faceMaskUrl = parts.face?.layers?.base ? `url('${baseUrl}${parts.face.layers.base.f}')` : '';
    const faceBaseBox = parts.face?.layers?.base;

    const bgHtml = state.showBg
      ? `<div style="position:absolute;inset:0;background:${state.bg};">
           <div style="position:absolute;inset:0;clip-path:polygon(0 814px, 1080px 532px, 1080px 1440px, 0 1440px);background-image:radial-gradient(circle at 4px 4px, rgba(0,0,0,0.23) 2px, transparent 2.2px);background-size:13px 13px;"></div>
         </div>`
      : '';

    domScaler.innerHTML = `
      ${bgHtml}
      <div data-r="backHair" style="position:absolute;inset:0;isolation:isolate;transform-origin:0 0;">
        ${buildDomRigidPart(parts.hair?.planes?.back, { baseColor: state.hairColor, mirrorRim: leftSide })}
      </div>
      <div data-r="torso" style="position:absolute;inset:0;isolation:isolate;">
        ${buildDomRigidPart(parts.suit?.layers, { baseColor: state.skin, mirrorRim: leftSide })}
      </div>
      <div data-r="neck" style="position:absolute;inset:0;isolation:isolate;transform-origin:540px 1240px;">
        ${buildDomRigidPart(parts.neck?.layers, { baseColor: state.skin, mirrorRim: leftSide })}
      </div>
      <div data-r="skull" style="position:absolute;inset:0;transform-origin:0 0;">
        <div data-r="ear0" style="position:absolute;inset:0;isolation:isolate;transform-origin:283px 674px;">
          ${buildDomRigidPart(parts.ears?.left, { baseColor: state.skin, includeRim: leftSide, rimOverride: leftSide ? parts.ears?.right?.rim : null, mirrorRim: true })}
        </div>
        <div data-r="ear1" style="position:absolute;inset:0;isolation:isolate;transform-origin:797px 674px;">
          ${buildDomRigidPart(parts.ears?.right, { baseColor: state.skin, includeRim: !leftSide, mirrorRim: false })}
        </div>
        <div style="position:absolute;inset:0;isolation:isolate;">
          ${buildDomRigidPart(parts.face?.layers, { baseColor: state.skin, includeRim: false })}
          <div data-r="facial" style="position:absolute;inset:0;transform-origin:0 0;${faceBaseBox ? `-webkit-mask-image:${faceMaskUrl};mask-image:${faceMaskUrl};-webkit-mask-position:${faceBaseBox.x}px ${faceBaseBox.y}px;mask-position:${faceBaseBox.x}px ${faceBaseBox.y}px;-webkit-mask-size:${faceBaseBox.w}px ${faceBaseBox.h}px;mask-size:${faceBaseBox.w}px ${faceBaseBox.h}px;-webkit-mask-repeat:no-repeat;mask-repeat:no-repeat;` : ''}">
            ${buildDomEye('left', 0)}
            ${buildDomEye('right', 1)}
            <div data-r="brow0" style="position:absolute;inset:0;transform-origin:395px 574px;">${state.showInk && browLImg ? makeImgEl(browLImg) : ''}</div>
            <div data-r="brow1" style="position:absolute;inset:0;transform-origin:685px 574px;">${state.showInk && browRImg ? makeImgEl(browRImg) : ''}</div>
            <div data-r="snout" style="position:absolute;inset:0;transform-origin:540px 901px;">${mouthHtml}</div>
            <div data-r="nose" style="position:absolute;inset:0;transform-origin:540px 642px;">${noseHtml}</div>
          </div>
          ${state.showRim && faceRim && power > 0 ? makeMaskDiv(faceRim, state.rim, `mix-blend-mode:overlay;opacity:${power.toFixed(3)};`, leftSide) : ''}
        </div>
        <div data-r="frontHair" style="position:absolute;inset:0;isolation:isolate;transform-origin:0 0;">
          ${buildDomRigidPart(parts.hair?.planes?.front, { baseColor: state.hairColor, mirrorRim: leftSide })}
        </div>
      </div>
    `;

    domRefs = {};
    for (const el of domScaler.querySelectorAll('[data-r]')) {
      domRefs[el.dataset.r] = el;
    }
    domDirty = false;
  }

  // ==================== FÍSICA 2.5D & RENDER ====================
  let time = 0;
  let prev = 0;
  const blinkDelay = () => 2 + Math.random() * 4;
  let nextBlink = blinkDelay();
  let blinkStart = -1;
  let jitter = 0;
  let nextJitter = 0;
  let lastAim = { X: 0, Y: 0, U: 0, V: 0 };
  const a = [0, 0, 0, 0, 0, 0];

  function drawEyeOnHead(ctx, eyeData, blinkData, closed, irisR, pupR, width, gazeX, gazeY, contrast, gloss) {
    if (!eyeData) return;
    const { cx, cy, layers, upperShadow } = eyeData;
    ctx.save();
    applyAround(ctx, cx, cy, () => ctx.scale(width, 1));

    if (closed) {
      const bImg = getCachedImg(baseUrl, blinkData?.layers?.ink);
      if (state.showInk && bImg) {
        const bi = blinkData.layers.ink;
        ctx.drawImage(bImg, bi.x, bi.y, bi.w, bi.h);
      }
      ctx.restore();
      return;
    }

    // 1. Sombra da pálpebra/socket sobre a pele (overlay)
    if (state.showShade && layers.shade && contrast > 0) {
      const sImg = getCachedImg(baseUrl, layers.shade);
      if (sImg) {
        ctx.save();
        ctx.globalCompositeOperation = 'overlay';
        ctx.globalAlpha = clamp(0.56 * contrast, 0, 1);
        ctx.drawImage(sImg, layers.shade.x, layers.shade.y, layers.shade.w, layers.shade.h);
        ctx.restore();
      }
    }

    // 2. Esclera + Íris/Pupila + Sombra superior recortados via `source-atop` num scratch minúsculo!
    const sc = layers.sclera;
    const scImg = getCachedImg(baseUrl, sc);
    if (sc && scImg) {
      const pad = 8;
      const bx = sc.x - pad;
      const by = sc.y - pad;
      const bw = sc.w + pad * 2;
      const bh = sc.h + pad * 2;
      const epw = Math.max(1, Math.ceil(bw * scale));
      const eph = Math.max(1, Math.ceil(bh * scale));
      if (eyeScratch.width < epw || eyeScratch.height < eph) {
        eyeScratch.width = Math.max(eyeScratch.width, epw);
        eyeScratch.height = Math.max(eyeScratch.height, eph);
      }
      eyeCtx.setTransform(1, 0, 0, 1, 0, 0);
      eyeCtx.globalCompositeOperation = 'source-over';
      eyeCtx.globalAlpha = 1;
      eyeCtx.clearRect(0, 0, epw, eph);
      eyeCtx.scale(scale, scale);
      eyeCtx.translate(-bx, -by);

      // Base: esclera
      eyeCtx.drawImage(scImg, sc.x, sc.y, sc.w, sc.h);

      // Tudo dentro da esclera (source-atop = anti-aliasing perfeito!)
      eyeCtx.globalCompositeOperation = 'source-atop';
      eyeCtx.save();
      eyeCtx.translate(cx, cy);
      eyeCtx.scale(1 / width, 1); // contra-escala para a íris continuar redonda!
      eyeCtx.translate(gazeX, gazeY);

      // Íris
      eyeCtx.fillStyle = state.iris;
      eyeCtx.beginPath();
      eyeCtx.arc(0, 0, irisR, 0, Math.PI * 2);
      eyeCtx.fill();
      eyeCtx.strokeStyle = '#100b13';
      eyeCtx.lineWidth = 3;
      eyeCtx.stroke();

      // Pupila
      eyeCtx.fillStyle = '#100b13';
      eyeCtx.beginPath();
      eyeCtx.arc(0, 0, pupR, 0, Math.PI * 2);
      eyeCtx.fill();

      // Brilho especular branco
      eyeCtx.fillStyle = '#ffffff';
      eyeCtx.beginPath();
      eyeCtx.arc(-irisR * 0.24, -irisR * 0.28, irisR * 0.23, 0, Math.PI * 2);
      eyeCtx.fill();
      eyeCtx.restore();

      // Sombra superior da pálpebra sobre a esclera/íris
      if (upperShadow) {
        const upImg = getCachedImg(baseUrl, upperShadow);
        if (upImg) {
          eyeCtx.save();
          eyeCtx.globalAlpha = 0.38;
          eyeCtx.drawImage(upImg, upperShadow.x, upperShadow.y, upperShadow.w, upperShadow.h);
          eyeCtx.restore();
        }
      }

      eyeCtx.globalCompositeOperation = 'source-over';
      ctx.drawImage(eyeScratch, 0, 0, epw, eph, bx, by, epw / scale, eph / scale);
    }

    // 3. Brilho & Contorno preto (ink)
    if (state.showShine && layers.shine && gloss > 0) {
      const shImg = getCachedImg(baseUrl, layers.shine);
      if (shImg) {
        ctx.save();
        ctx.globalCompositeOperation = 'overlay';
        ctx.globalAlpha = clamp(0.62 * gloss, 0, 1);
        ctx.drawImage(shImg, layers.shine.x, layers.shine.y, layers.shine.w, layers.shine.h);
        ctx.restore();
      }
    }
    if (state.showInk && layers.ink) {
      const iImg = getCachedImg(baseUrl, layers.ink);
      if (iImg) ctx.drawImage(iImg, layers.ink.x, layers.ink.y, layers.ink.w, layers.ink.h);
    }

    ctx.restore();
  }

  function renderCanvas(p) {
    if (!mainCtx) return;
    if (dirtyCache) rebuildPartCache();
    const parts = resolveParts();
    const ctx = mainCtx;
    const contrast = state.contrast / 100;
    const gloss = state.gloss / 100;
    const power = state.power / 100;
    const leftSide = Boolean(Number(state.side));

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.scale(scale, scale);

    // 1. Fundo
    if (state.showBg) {
      ctx.fillStyle = state.bg;
      ctx.fillRect(0, 0, 1080, 1440);
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(0, 814);
      ctx.lineTo(1080, 532);
      ctx.lineTo(1080, 1440);
      ctx.lineTo(0, 1440);
      ctx.closePath();
      ctx.fillStyle = ctx.createPattern(getDotPatternCanvas(), 'repeat');
      ctx.fill();
      ctx.restore();
    }

    const applySkull = (c) => {
      c.translate(18 * p.x, 14 * p.y + 2 * p.breath);
      applyAround(c, 540, 630, () => {
        c.rotate(p.roll * DEG);
        applySkewX(c, 2 * p.x);
        c.scale(1 - 0.018 * p.yaw2, 1 + 0.011 * p.y - 0.014 * p.pitch2);
      });
    };

    const drawCached = (c, item) => {
      if (!item) return;
      c.drawImage(item.canvas, item.x, item.y, item.w, item.h);
    };

    // 2. Cabelo traseiro (herda matriz do crânio + inércia backHair!)
    if (partCache.backHair) {
      ctx.save();
      applySkull(ctx);
      applyHairMatrix(ctx, p.hairBackShear, p.hairBackStretch);
      drawCached(ctx, partCache.backHair);
      ctx.restore();
    }

    // 3. Tronco / Ombros
    if (partCache.torso) {
      ctx.save();
      ctx.translate(3 * p.h, 6 * p.breath);
      drawCached(ctx, partCache.torso);
      ctx.restore();
    }

    // 4. Pescoço
    if (partCache.neck) {
      ctx.save();
      ctx.translate(4 * p.h, 4.5 * p.breath + 2 * p.y);
      applyAround(ctx, 540, 1240, () => applySkewX(ctx, -2.8 * p.x));
      drawCached(ctx, partCache.neck);
      ctx.restore();
    }

    // 5. Crânio (Orelhas -> Cabeça+Facial+Rim -> Cabelo frontal)
    ctx.save();
    applySkull(ctx);

    // 5A. Orelhas atrás da face
    for (let i = 0; i < 2; i++) {
      const item = i === 0 ? partCache.earL : partCache.earR;
      if (!item) continue;
      const d = i ? -1 : 1;
      const near = d * p.x;
      ctx.save();
      ctx.translate(-11 * p.x, -18 * p.y);
      applyAround(ctx, i ? 797 : 283, 674, () => ctx.scale(1 + 0.13 * near, 1));
      drawCached(ctx, item);
      ctx.restore();
    }

    // 5B. Composição dinâmica da cabeça + facial + overlay + clip da silhueta
    headCtx.setTransform(1, 0, 0, 1, 0, 0);
    headCtx.globalCompositeOperation = 'source-over';
    headCtx.globalAlpha = 1;
    headCtx.clearRect(0, 0, W, H);
    headCtx.scale(scale, scale);

    drawCached(headCtx, partCache.headBase);

    // Facial (olhos, sobrancelhas, boca, nariz)
    headCtx.save();
    headCtx.translate(32 * p.x, 17 * p.y);
    applyAround(headCtx, 540, 630, () => {
      applySkewX(headCtx, -1.45 * p.x);
      headCtx.scale(1 - 0.054 * p.yaw2, 1 - 0.039 * p.y - 0.022 * p.pitch2);
    });

    // Olhos
    const eyePoseData = parts.eyes?.poses?.[state.eyePose] || parts.eyes?.poses?.open;
    const blinkPoseData = parts.eyes?.poses?.blink;
    const irisR = parts.eyes?.irisRadius || 21;
    for (let i = 0; i < 2; i++) {
      const sideKey = i === 0 ? 'left' : 'right';
      const d = i ? -1 : 1;
      const near = d * p.x;
      const width = 1 + 0.095 * near - 0.04 * p.yaw2;
      drawEyeOnHead(
        headCtx,
        eyePoseData?.[sideKey],
        blinkPoseData?.[sideKey],
        p.closed,
        irisR,
        state.pupilRadius || 14,
        width,
        p.gazeX,
        p.gazeY,
        contrast,
        gloss
      );
    }

    // Sobrancelhas
    if (state.showInk) {
      const browL = parts.brows?.poses?.[state.browL]?.left || parts.brows?.poses?.neutral?.left;
      const browR = parts.brows?.poses?.[state.browR]?.right || parts.brows?.poses?.neutral?.right;
      for (let i = 0; i < 2; i++) {
        const be = i === 0 ? browL : browR;
        const bImg = getCachedImg(baseUrl, be);
        if (!be || !bImg) continue;
        const d = i ? -1 : 1;
        const near = d * p.x;
        const width = 1 + 0.095 * near - 0.04 * p.yaw2;
        headCtx.save();
        applyAround(headCtx, i ? 685 : 395, 574, () => headCtx.scale(width, 1));
        headCtx.drawImage(bImg, be.x, be.y, be.w, be.h);
        headCtx.restore();
      }
    }

    // Boca (snout)
    const mPose = parts.mouth?.poses?.[state.mouthPose] || parts.mouth?.poses?.neutral;
    if (mPose?.layers) {
      const mL = mPose.layers;
      headCtx.save();
      headCtx.translate(-7 * p.x, 3 * p.y);
      applyAround(headCtx, 540, 901, () => headCtx.scale(1 - 0.043 * p.yaw2, 1 - 0.024 * p.pitch2));

      if (mL.lip) {
        const lImg = getCachedImg(baseUrl, mL.lip);
        if (lImg) {
          const lipCol = state.lipEnabled ? state.lipColor : (parts.mouth?.naturalLip || '#b85c4a');
          const lipOp = state.lipEnabled ? 0.72 : (parts.mouth?.naturalLip ? 0.36 : 0.25);
          headCtx.save();
          headCtx.globalCompositeOperation = 'multiply';
          headCtx.globalAlpha = lipOp;
          drawTinted(headCtx, lImg, lipCol, mL.lip.x, mL.lip.y, mL.lip.w, mL.lip.h);
          headCtx.restore();
        }
      }
      if (state.showShade && mL.shade && contrast > 0) {
        const sImg = getCachedImg(baseUrl, mL.shade);
        if (sImg) {
          headCtx.save();
          headCtx.globalCompositeOperation = 'overlay';
          headCtx.globalAlpha = clamp(0.56 * contrast, 0, 1);
          headCtx.drawImage(sImg, mL.shade.x, mL.shade.y, mL.shade.w, mL.shade.h);
          headCtx.restore();
        }
      }
      if (state.showShine && mL.shine && gloss > 0) {
        const shImg = getCachedImg(baseUrl, mL.shine);
        if (shImg) {
          headCtx.save();
          headCtx.globalCompositeOperation = 'overlay';
          headCtx.globalAlpha = clamp(0.62 * gloss, 0, 1);
          headCtx.drawImage(shImg, mL.shine.x, mL.shine.y, mL.shine.w, mL.shine.h);
          headCtx.restore();
        }
      }
      for (const k of ['cavity', 'teeth', 'tongue']) {
        const e = mL[k];
        const img = getCachedImg(baseUrl, e);
        if (e && img) headCtx.drawImage(img, e.x, e.y, e.w, e.h);
      }
      if (state.showInk && mL.hatch) {
        const hImg = getCachedImg(baseUrl, mL.hatch);
        if (hImg) {
          headCtx.save();
          headCtx.globalAlpha = clamp(state.density / 100, 0, 1);
          headCtx.drawImage(hImg, mL.hatch.x, mL.hatch.y, mL.hatch.w, mL.hatch.h);
          headCtx.restore();
        }
      }
      if (state.showInk && mL.ink) {
        const iImg = getCachedImg(baseUrl, mL.ink);
        if (iImg) headCtx.drawImage(iImg, mL.ink.x, mL.ink.y, mL.ink.w, mL.ink.h);
      }
      headCtx.restore();
    }

    // Nariz (nose)
    const nL = parts.nose?.layers;
    if (nL) {
      headCtx.save();
      applyAround(headCtx, 540, 642, () => {
        applySkewX(headCtx, 5.9 * p.x);
        headCtx.scale(1 - 0.025 * p.yaw2, 1 + 0.042 * p.y);
      });
      if (state.showShade && nL.shade && contrast > 0) {
        const sImg = getCachedImg(baseUrl, nL.shade);
        if (sImg) {
          headCtx.save();
          headCtx.globalCompositeOperation = 'overlay';
          headCtx.globalAlpha = clamp(0.56 * contrast, 0, 1);
          headCtx.drawImage(sImg, nL.shade.x, nL.shade.y, nL.shade.w, nL.shade.h);
          headCtx.restore();
        }
      }
      if (state.showShine && nL.shine && gloss > 0) {
        const shImg = getCachedImg(baseUrl, nL.shine);
        if (shImg) {
          headCtx.save();
          headCtx.globalCompositeOperation = 'overlay';
          headCtx.globalAlpha = clamp(0.62 * gloss, 0, 1);
          headCtx.drawImage(shImg, nL.shine.x, nL.shine.y, nL.shine.w, nL.shine.h);
          headCtx.restore();
        }
      }
      if (state.showInk && nL.ink) {
        const iImg = getCachedImg(baseUrl, nL.ink);
        if (iImg) headCtx.drawImage(iImg, nL.ink.x, nL.ink.y, nL.ink.w, nL.ink.h);
      }
      headCtx.restore();
    }

    headCtx.restore(); // fim facial

    // Luz de recorte (rim) sobre a cabeça + facial
    const headRim = parts.face?.layers?.rim;
    if (state.showRim && headRim && power > 0) {
      const rImg = getCachedImg(baseUrl, headRim);
      if (rImg) {
        headCtx.save();
        headCtx.globalCompositeOperation = 'overlay';
        headCtx.globalAlpha = clamp(0.85 * power, 0, 1);
        drawTinted(headCtx, rImg, state.rim, headRim.x, headRim.y, headRim.w, headRim.h, leftSide ? 540 : null);
        headCtx.restore();
      }
    }

    // Recorta cabeça composta pela silhueta exata (base + ink) -> ZERO vazamento de facial ou overlay!
    if (partCache.headSil) {
      headCtx.save();
      headCtx.setTransform(1, 0, 0, 1, 0, 0);
      headCtx.globalCompositeOperation = 'destination-in';
      headCtx.drawImage(partCache.headSil, 0, 0);
      headCtx.restore();
    }

    ctx.drawImage(headCanvas, 0, 0, W, H, 0, 0, 1080, 1440);

    // 5C. Cabelo frontal (herda matriz do crânio + inércia frontHair!)
    if (partCache.frontHair) {
      ctx.save();
      applyHairMatrix(ctx, p.hairFrontShear, p.hairFrontStretch);
      drawCached(ctx, partCache.frontHair);
      ctx.restore();
    }

    ctx.restore(); // fim skull
  }

  function renderDom(p) {
    if (!domScaler) return;
    if (domDirty) rebuildDomTree();
    const rootY = 180;
    const setTr = (key, str) => {
      const el = domRefs[key];
      if (el) el.style.transform = str;
    };

    const skullTr =
      `translate(${(18 * p.x).toFixed(2)}px, ${(14 * p.y + 2 * p.breath).toFixed(2)}px) ` +
      `translate(540px, 630px) rotate(${p.roll.toFixed(2)}deg) skewX(${(2 * p.x).toFixed(2)}deg) ` +
      `scale(${(1 - 0.018 * p.yaw2).toFixed(4)}, ${(1 + 0.011 * p.y - 0.014 * p.pitch2).toFixed(4)}) translate(-540px, -630px)`;

    const backM = `matrix(1, 0, ${p.hairBackShear.toFixed(5)}, ${(1 + p.hairBackStretch).toFixed(5)}, ${(-rootY * p.hairBackShear).toFixed(3)}, ${(-rootY * p.hairBackStretch).toFixed(3)})`;
    const frontM = `matrix(1, 0, ${p.hairFrontShear.toFixed(5)}, ${(1 + p.hairFrontStretch).toFixed(5)}, ${(-rootY * p.hairFrontShear).toFixed(3)}, ${(-rootY * p.hairFrontStretch).toFixed(3)})`;

    setTr('backHair', `${skullTr} ${backM}`);
    setTr('torso', `translate(${(3 * p.h).toFixed(2)}px, ${(6 * p.breath).toFixed(2)}px)`);
    setTr('neck', `translate(${(4 * p.h).toFixed(2)}px, ${(4.5 * p.breath + 2 * p.y).toFixed(2)}px) skewX(${(-2.8 * p.x).toFixed(2)}deg)`);
    setTr('skull', skullTr);
    setTr('frontHair', frontM);

    setTr('facial',
      `translate(${(32 * p.x).toFixed(2)}px, ${(17 * p.y).toFixed(2)}px) ` +
      `translate(540px, 630px) skewX(${(-1.45 * p.x).toFixed(2)}deg) ` +
      `scale(${(1 - 0.054 * p.yaw2).toFixed(4)}, ${(1 - 0.039 * p.y - 0.022 * p.pitch2).toFixed(4)}) translate(-540px, -630px)`
    );
    setTr('nose', `skewX(${(5.9 * p.x).toFixed(2)}deg) scale(${(1 - 0.025 * p.yaw2).toFixed(4)}, ${(1 + 0.042 * p.y).toFixed(4)})`);
    setTr('snout', `translate(${(-7 * p.x).toFixed(2)}px, ${(3 * p.y).toFixed(2)}px) scale(${(1 - 0.043 * p.yaw2).toFixed(4)}, ${(1 - 0.024 * p.pitch2).toFixed(4)})`);

    for (let i = 0; i < 2; i++) {
      const d = i ? -1 : 1;
      const near = d * p.x;
      const width = 1 + 0.095 * near - 0.04 * p.yaw2;
      setTr(`ear${i}`, `translate(${(-11 * p.x).toFixed(2)}px, ${(-18 * p.y).toFixed(2)}px) scale(${(1 + 0.13 * near).toFixed(4)}, 1)`);
      setTr(`orb${i}`, `scale(${width.toFixed(4)}, 1)`);
      setTr(`closed${i}`, `scale(${width.toFixed(4)}, 1)`);
      if (domRefs[`orb${i}`]) domRefs[`orb${i}`].style.display = p.closed ? 'none' : 'block';
      if (domRefs[`closed${i}`]) domRefs[`closed${i}`].style.display = p.closed ? 'block' : 'none';
      setTr(`pupil${i}`, `scale(${(1 / width).toFixed(4)}, 1) translate(${p.gazeX.toFixed(2)}px, ${p.gazeY.toFixed(2)}px)`);
      setTr(`brow${i}`, `scale(${width.toFixed(4)}, 1)`);
    }
  }

  function render(ms, aimArg = { X: 0, Y: 0, U: 0, V: 0 }) {
    if (destroyed) return;
    const { X = 0, Y = 0, U = X, V = Y } = aimArg;
    lastAim = { X, Y, U, V };

    const dt = prev ? Math.min(60, Math.max(0, ms - prev)) : 0;
    prev = ms;
    time += dt / 1000;

    const z = Number(state.delay) / 42;
    const smooth = (i, v, tau) => (a[i] += (v - a[i]) * (z ? 1 - Math.exp(-dt / (tau * z)) : 1));

    const amp = clamp(Number(state.amp) / 100, 0, 1.25);
    const headLen = Math.max(1, Math.hypot(U, V));
    const gazeLen = Math.max(1, Math.hypot(X, Y));
    const x = smooth(0, U / headLen, 116) * amp;
    const y = smooth(1, V / headLen, 116) * amp;
    const h = smooth(2, U / headLen, 173) * amp;
    const v = smooth(3, V / headLen, 173) * amp;
    const bx = smooth(4, X / gazeLen, 36) * amp;
    const by = smooth(5, Y / gazeLen, 36) * amp;

    if (state.blink && time >= nextBlink) {
      blinkStart = time;
      nextBlink = time + blinkDelay();
    }
    if (ms > nextJitter) {
      jitter = Math.random() * 3 - 1.5;
      nextJitter = ms + 620 + Math.random() * 1050;
    }

    const breath = state.idle ? Math.sin(time * 2.1) : 0;
    const closed = Boolean(state.blink) && time - blinkStart < 0.1;
    const yaw2 = x * x;
    const pitch2 = y * y;
    const roll = 0.5 * h + 0.7 * (x - h);

    const halfOpen = state.eyePose === 'narrow';
    const reachY = halfOpen ? 6 : state.eyePose === 'wide' ? 15 : 10;
    const offsetX = 22 * bx - 6 * x + (state.sacc ? jitter : 0);
    const offsetY = (halfOpen ? 7 : 11) * by - 2 * y;
    const limit = Math.max(1, Math.hypot(offsetX / 27, offsetY / reachY));

    const lagX = x - h;
    const lagY = y - v;

    const poseParams = {
      x, y, h, v, yaw2, pitch2, roll, breath, closed,
      gazeX: offsetX / limit,
      gazeY: offsetY / limit,
      hairFrontShear: 0.033 * x - 0.046 * lagX,
      hairFrontStretch: 0.027 * y - 0.025 * lagY,
      hairBackShear: -0.052 * x - 0.063 * lagX,
      hairBackStretch: -0.015 * y - 0.018 * lagY,
    };

    if (mode === 'canvas') renderCanvas(poseParams);
    else renderDom(poseParams);
  }

  function configure(patch = {}) {
    if (destroyed) return;
    const partKeys = ['face', 'hair', 'eyes', 'brows', 'nose', 'mouth', 'ears', 'neck', 'suit'];
    const partsChanged = partKeys.some((k) => k in patch && patch[k] !== state[k]);

    if (patch.expression && PIXEL_PRESETS[patch.expression]) {
      const pr = PIXEL_PRESETS[patch.expression];
      state.expression = patch.expression;
      state.mouthPose = pr.mouth;
      state.eyePose = pr.eye;
      state.browL = pr.browL;
      state.browR = pr.browR;
      state.pupilRadius = pr.pupilRadius;
    }

    Object.assign(state, patch);
    dirtyCache = true;
    domDirty = true;

    if (partsChanged) {
      ensureLoaded();
    } else {
      if (mode === 'canvas') rebuildPartCache();
      else rebuildDomTree();
      render(prev || 0, lastAim);
    }
  }

  function setMode(nextMode) {
    const m = nextMode === 'dom' ? 'dom' : 'canvas';
    if (m === mode) return;
    mode = m;
    mountHost();
    dirtyCache = true;
    domDirty = true;
    if (mode === 'canvas') rebuildPartCache();
    else rebuildDomTree();
    render(prev || 0, lastAim);
  }

  function getMetrics() {
    const parts = resolveParts();
    const byCat = collectActiveEntries(parts);
    const breakdown = {};
    let totalWebp = 0;
    let totalFiles = 0;
    let texVram = 0;

    for (const [cat, list] of Object.entries(byCat)) {
      let b = 0;
      for (const e of list) {
        b += e.bytes || 0;
        texVram += (e.pw || 0) * (e.ph || 0) * 4;
      }
      breakdown[cat] = { bytes: b, files: list.length };
      totalWebp += b;
      totalFiles += list.length;
    }

    let offscreenVram = 0;
    if (mode === 'canvas') {
      offscreenVram += W * H * 4 * 2; // mainCanvas + headCanvas
      for (const item of Object.values(partCache)) {
        if (item && item.pw && item.ph) offscreenVram += item.pw * item.ph * 4;
      }
    }

    const svgRefBytes =
      (parts.face?.svgRefBytes || 0) +
      (parts.ears?.svgRefBytes || 0) +
      (parts.neck?.svgRefBytes || 0) +
      (parts.suit?.svgRefBytes || 0) +
      (parts.hair?.svgRefBytes || 0) +
      (parts.eyes?.svgRefBytes || 0) +
      (parts.brows?.svgRefBytes || 0) +
      (parts.noses?.svgRefBytes || 0) +
      (parts.nose?.svgRefBytes || 0) +
      (parts.mouth?.svgRefBytes || 0);

    return {
      mode,
      resolution: `${W}×${H}`,
      totalWebpBytes: totalWebp,
      totalFiles,
      svgRefBytes,
      texVramBytes: texVram,
      offscreenVramBytes: offscreenVram,
      totalVramBytes: texVram + offscreenVram,
      breakdown,
      hairSource: parts.hair?.source || 'none',
    };
  }

  function getState() {
    return { ...state };
  }

  function destroy() {
    destroyed = true;
    if (domResizeObserver) domResizeObserver.disconnect();
    host.innerHTML = '';
    mainCanvas = null;
    mainCtx = null;
    domRoot = null;
    domRefs = {};
  }

  mountHost();
  ensureLoaded();

  return {
    configure,
    render,
    setMode,
    getMode: () => mode,
    getMetrics,
    getState,
    destroy,
  };
}
