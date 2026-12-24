import {
  createWebGLStage,
  PIXEL_PRESETS,
  LIGHT_PRESETS,
  DEFAULT_STATE,
} from '../portraits-pixel/engine/rig-webgl.js';
import {
  CANVAS_W,
  CANVAS_H,
  CANONICAL_MASK_ORDER,
  CANONICAL_EYE_ORDER,
  CANONICAL_MOUTH_ORDER,
  extractMaskFromRGBA,
} from '../portraits-pixel/engine/packer.js';
import { finishes } from '../portraits/engine/materials.js';
import { createPixelStore } from './pixel-lab-store.js';
import {
  LAYER_NAMES,
  VALID_ID_RE,
  sanitizeId,
  guessLayerFromFilename,
  decodeImageTo540x720,
  packAndEncodePiece,
  importPixelZip,
  replaceSingleLayerInPiece,
  parsePsdFile,
  packParsedPsd,
} from './pixel-lab-import.js';

const $ = (id) => document.getElementById(id);

const CHAR_PRESETS = [
  {
    id: 'valkyrie_wolfcut',
    label: 'Valkyrie • Desfiado 2 Cores',
    badge: 'PIXELS PUROS',
    state: {
      face: 'valkyrie_hq', hair: 'hair_09_wolfcut_dual', eyes: 'hq_fem_expressive',
      brows: 'fem_arched', nose: 'hq_fem_delicate', mouth: 'hq_fem_expressive',
      ears: 'valkyrie_ears', neck: 'valkyrie_neck', suit: 'macacao_gp_01',
      skin: '#dc925f', hairColor: '#5c3324', secondary: '#f2dec0',
      suitColor: '#ffae0e', suitSecondary: '#1e4fd8',
      material1Finish: 'gold', material2Finish: 'silver', material3Finish: 'steel',
      iris: '#8a4a24', lipEnabled: false, lipColor: '#c81d4e', rim: '#ff28b6', bg: '#291332',
    },
  },
  {
    id: 'brawler_punk',
    label: 'Brawler • Punk Espetado #01',
    badge: 'PACK RGB',
    state: {
      face: 'brawler_hq', hair: 'hair_01_punk', eyes: 'hq_expressive',
      brows: 'hq_thick', nose: 'hq_broad', mouth: 'hq_expressive',
      ears: 'brawler_ears', neck: 'brawler_neck', suit: 'macacao_gp_01',
      skin: '#cc683b', hairColor: '#9e1c3b', secondary: '#f0e2c8',
      suitColor: '#d92638', suitSecondary: '#1c202b',
      material1Finish: 'gold', material2Finish: 'silver', material3Finish: 'steel',
      iris: '#f59821', lipEnabled: false, lipColor: '#c81d4e', rim: '#ff28b6', bg: '#291332',
    },
  },
  {
    id: 'nara_coques',
    label: 'Nara • Coques + Mechas Turquesa',
    badge: 'PACK RGB',
    state: {
      face: 'nara_hq', hair: 'coques_turquesa_01', eyes: 'hq_fem_expressive',
      brows: 'fem_soft_curve', nose: 'hq_fem_soft', mouth: 'hq_fem_expressive',
      ears: 'nara_ears', neck: 'nara_neck', suit: 'macacao_gp_01',
      skin: '#d99a70', hairColor: '#4a2b20', secondary: '#19d4c6',
      suitColor: '#12a8b8', suitSecondary: '#161f2e',
      material1Finish: 'silver', material2Finish: 'gold', material3Finish: 'steel',
      iris: '#2bb8a8', lipEnabled: true, lipColor: '#b5284c', rim: '#38e8ff', bg: '#0f1c24',
    },
  },
  {
    id: 'valkyrie_dreads',
    label: 'Valkyrie • Dreads GP + Óculos',
    badge: 'PACK RGB',
    state: {
      face: 'valkyrie_hq', hair: 'dreads_gp_01', eyes: 'hq_fem_expressive',
      brows: 'fem_arched', nose: 'hq_fem_sculpted', mouth: 'hq_fem_expressive',
      ears: 'valkyrie_ears', neck: 'valkyrie_neck', suit: 'macacao_gp_01',
      skin: '#8c4f31', hairColor: '#2d1c17', secondary: '#ff9500',
      suitColor: '#f27816', suitSecondary: '#231b18',
      material1Finish: 'gold', material2Finish: 'silver', material3Finish: 'glass',
      iris: '#f5b027', lipEnabled: false, lipColor: '#99223d', rim: '#ff9a1f', bg: '#261710',
    },
  },
  {
    id: 'nara_trancas',
    label: 'Nara • Longo com Tranças',
    badge: 'PACK RGB',
    state: {
      face: 'nara_hq', hair: 'longo_trancas_01', eyes: 'hq_fem_expressive',
      brows: 'fem_thin', nose: 'hq_fem_delicate', mouth: 'hq_fem_expressive',
      ears: 'nara_ears', neck: 'nara_neck', suit: 'macacao_gp_01',
      skin: '#c47b4d', hairColor: '#3a221d', secondary: '#e8d2b0',
      suitColor: '#2c8c42', suitSecondary: '#18241c',
      material1Finish: 'gold', material2Finish: 'silver', material3Finish: 'steel',
      iris: '#679933', lipEnabled: true, lipColor: '#a62639', rim: '#8cff4d', bg: '#152414',
    },
  },
];

const SLOTS = [
  ['face',  'faces',  'Rosto'],
  ['hair',  'hair',   'Cabelo'],
  ['eyes',  'eyes',   'Olhos'],
  ['brows', 'brows',  'Sobrancelhas'],
  ['nose',  'noses',  'Nariz'],
  ['mouth', 'mouths', 'Boca'],
  ['ears',  'ears',   'Orelhas'],
  ['neck',  'necks',  'Pescoço / Ombros'],
  ['suit',  'suits',  'Macacão'],
];

const SKIN_POOL = ['#f0be96', '#dc925f', '#cc683b', '#a85f3c', '#7c452b', '#e6ad86'];
const HAIR_POOL = ['#231a1c', '#5c3324', '#8f243b', '#273859', '#9c6b2d', '#49254c', '#204d46'];
const SEC_POOL  = ['#f2dec0', '#19d4c6', '#ff28b6', '#ffae0e', '#8cff4d', '#d6e4f0'];
const IRIS_POOL = ['#8a4a24', '#f59821', '#2bb8a8', '#52a33d', '#3e78d6', '#b53848'];
const EXPR_KEYS = Object.keys(PIXEL_PRESETS);

const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const fmtKB = (b) => `${(b / 1024).toFixed(1)} KB`;
const fmtMB = (b) => `${(b / (1024 * 1024)).toFixed(2)} MB`;

function sumPacks(packs) {
  let bytes = 0, files = 0;
  for (const p of packs || []) { bytes += p.bytes || 0; files++; }
  return { bytes, files };
}

function itemStats(item) {
  let bytes = 0, files = 0;
  const add = (p) => { const s = sumPacks(p); bytes += s.bytes; files += s.files; };
  add(item.packs);
  add(item.left?.packs);
  add(item.right?.packs);
  for (const pc of item.pieces || []) add(pc.packs);
  for (const ps of Object.values(item.poses || {})) { add(ps.packs); add(ps.left?.packs); add(ps.right?.packs); }
  return { bytes, files };
}

function computePilotMetrics(catalog, st) {
  const find = (k, id) => (catalog[k] || []).find((x) => x.id === id) || (catalog[k] || [])[0];
  const face = find('faces', st.face);
  const hair = find('hair', st.hair);
  const eyes = find('eyes', st.eyes);
  const brows = find('brows', st.brows);
  const nose = find('noses', st.nose);
  const mouth = find('mouths', st.mouth);
  const ears = find('ears', st.ears);
  const neck = find('necks', st.neck);
  const suit = find('suits', st.suit);

  const add = (a, b) => ({ bytes: a.bytes + b.bytes, files: a.files + b.files });
  let body = sumPacks(face?.packs);
  body = add(body, sumPacks(ears?.left?.packs));
  body = add(body, sumPacks(ears?.right?.packs));
  body = add(body, sumPacks(neck?.packs));
  body = add(body, sumPacks(suit?.packs));

  const hairStat = itemStats(hair || {});
  const eyeStat = itemStats(eyes || {});
  const browStat = itemStats(brows || {});
  const noseStat = itemStats(nose || {});
  const mouthStat = itemStats(mouth || {});

  const breakdown = { body, hair: hairStat, eyes: eyeStat, brows: browStat, nose: noseStat, mouth: mouthStat };
  const totalWebpBytes = Object.values(breakdown).reduce((acc, x) => acc + x.bytes, 0);
  const totalFiles = Object.values(breakdown).reduce((acc, x) => acc + x.files, 0);
  const svgRefBytes =
    (face?.svgRefBytes || 0) + (ears?.svgRefBytes || 0) + (neck?.svgRefBytes || 0) +
    (suit?.svgRefBytes || 0) + (hair?.svgRefBytes || 0) + (eyes?.svgRefBytes || 0) +
    (brows?.svgRefBytes || 0) + (nose?.svgRefBytes || 0) + (mouth?.svgRefBytes || 0);

  return { totalWebpBytes, totalFiles, svgRefBytes, breakdown, hairSource: hair?.source || 'none' };
}

function hslToHex(h, s, l) {
  const a = s * Math.min(l, 1 - l);
  const f = (n) => {
    const k = (n + h / 30) % 12;
    const col = l - a * Math.max(Math.min(k - 3, 9 - k, 1), -1);
    return Math.round(255 * col).toString(16).padStart(2, '0');
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}

async function boot() {
  const store = await createPixelStore();
  const res = await fetch('../portraits-pixel/catalog.json', { cache: 'no-store' });
  const catalog = await store.hydrateLocalOverrides(await res.json());

  const pill = $('storeStatusPill');
  if (store.isProjectOnline()) {
    pill.textContent = '● Projeto (Vite)';
    pill.className = 'pill';
    $('edSaveBtn').textContent = '💾 Salvar no Projeto';
    $('impTargetHint').textContent = 'Grava WebP lossless + catalog.json direto em game/public/portraits-pixel/';
  } else {
    pill.textContent = '● Local (IndexedDB)';
    pill.className = 'pill warn';
    $('edSaveBtn').textContent = '💾 Salvar Localmente';
    $('impTargetHint').textContent = 'Salva no IndexedDB local (rode `npm run dev` no Vite para gravar no disco do jogo).';
  }

  let activeTab = 'Char'; // 'Char' | 'Anim' | 'Lib' | 'Bench'
  let stressCount = 1;    // 1 | 2 | 4 | 12
  let activePresetId = 'valkyrie_wolfcut';
  let currentState = { ...DEFAULT_STATE, ...CHAR_PRESETS[0].state };

  // Palco WebGL principal (540×720)
  const mainCanvas = document.createElement('canvas');
  mainCanvas.width = catalog.canvas?.[0] || CANVAS_W;
  mainCanvas.height = catalog.canvas?.[1] || CANVAS_H;
  mainCanvas.style.cssText = 'display:block;width:100%;height:auto;aspect-ratio:3/4;';
  $('stageHost').appendChild(mainCanvas);

  const mainStage = createWebGLStage(mainCanvas, catalog, '../portraits-pixel/');
  mainStage.setPilots([currentState]);
  let stressStage = null;

  // ==================== ABAS PRINCIPAIS ====================
  function setTab(name) {
    activeTab = name;
    for (const t of ['Char', 'Anim', 'Lib', 'Bench']) {
      $(`tab${t}`).classList.toggle('on', t === name);
      $(`left${t}`).classList.toggle('active', t === name);
      $(`right${t}`).classList.toggle('active', t === name);
    }
    $('inspectBar').classList.toggle('show', name === 'Lib');

    // Sai do grid de benchmark automaticamente ao voltar para edição
    if (name !== 'Bench' && stressCount > 1) buildStressGrid(1);
    if (name !== 'Lib') {
      currentState.viewMode = 'full';
      currentState.bgMode = 'normal';
      currentState.inspectChannel = null;
      $('inspectChanSel').value = '';
      syncInspectButtons();
      $('edDragGuides').checked = false;
      syncGuideOverlay();
      applyStateToStages();
    } else {
      renderLibList();
    }
  }
  for (const t of ['Char', 'Anim', 'Lib', 'Bench']) {
    $(`tab${t}`).addEventListener('click', () => setTab(t));
  }

  // ==================== PRESETS & SLOTS MODULARES ====================
  const presetEl = $('charPresets');
  CHAR_PRESETS.forEach((p) => {
    const btn = document.createElement('button');
    btn.dataset.id = p.id;
    btn.innerHTML = `<span>${p.label}</span><span class="badge">${p.badge}</span>`;
    btn.addEventListener('click', () => {
      activePresetId = p.id;
      Object.assign(currentState, p.state);
      applyStateToStages();
      syncControlsFromState();
    });
    presetEl.appendChild(btn);
  });

  const slotList = $('slotList');
  const slotSelects = {};
  function rebuildSlotSelects() {
    slotList.innerHTML = '';
    for (const [stateKey, catKey, label] of SLOTS) {
      const row = document.createElement('div');
      row.className = 'row';
      const span = document.createElement('span');
      span.textContent = label;
      const sel = document.createElement('select');
      for (const item of catalog[catKey] || []) {
        sel.add(new Option(item.label, item.id));
      }
      sel.value = currentState[stateKey];
      sel.addEventListener('change', () => {
        activePresetId = '';
        currentState[stateKey] = sel.value;
        applyStateToStages();
        syncControlsFromState();
      });
      slotSelects[stateKey] = sel;
      row.append(span, sel);
      slotList.appendChild(row);
    }
  }
  rebuildSlotSelects();

  $('jumpEditHair').addEventListener('click', () => {
    setTab('Lib');
    libFilterGroup = 'hair';
    renderLibChips();
    renderLibList();
    selectPieceForEdit('hair', currentState.hair);
  });

  // ==================== EXPRESSÕES ====================
  const exprGrid = $('exprGrid');
  EXPR_KEYS.forEach((name) => {
    const btn = document.createElement('button');
    btn.className = 'small';
    btn.textContent = name;
    btn.dataset.expr = name;
    btn.addEventListener('click', () => {
      currentState.expression = name;
      Object.assign(currentState, {
        mouthPose: PIXEL_PRESETS[name].mouth,
        eyePose: PIXEL_PRESETS[name].eye,
        browL: PIXEL_PRESETS[name].browL,
        browR: PIXEL_PRESETS[name].browR,
        pupilRadius: PIXEL_PRESETS[name].pupilRadius,
      });
      applyStateToStages();
      syncExprButtons();
    });
    exprGrid.appendChild(btn);
  });
  function syncExprButtons() {
    for (const b of exprGrid.querySelectorAll('button')) b.classList.toggle('on', b.dataset.expr === currentState.expression);
  }

  // ==================== PALETA, MATERIAIS E LUZ ====================
  const colorKeys = ['skin', 'hairColor', 'secondary', 'tertiary', 'iris', 'suitColor', 'suitSecondary', 'rim', 'bg', 'lipColor'];
  for (const k of colorKeys) {
    $(`col_${k}`).addEventListener('input', (e) => { currentState[k] = e.target.value; applyStateToStages(); });
  }
  $('lipEnabled').addEventListener('change', (e) => { currentState.lipEnabled = e.target.checked; applyStateToStages(); });

  for (const [selId, key] of [['mat1Sel', 'material1Finish'], ['mat2Sel', 'material2Finish'], ['mat3Sel', 'material3Finish']]) {
    const sel = $(selId);
    for (const [fid, [flabel]] of Object.entries(finishes)) sel.add(new Option(flabel, fid));
    sel.addEventListener('change', () => { currentState[key] = sel.value; applyStateToStages(); });
  }

  const lightEl = $('lightPresets');
  LIGHT_PRESETS.forEach((lp) => {
    const btn = document.createElement('button');
    btn.className = 'small';
    btn.textContent = lp.label;
    btn.addEventListener('click', () => {
      currentState.rim = lp.rim; currentState.bg = lp.bg;
      $('col_rim').value = lp.rim; $('col_bg').value = lp.bg;
      applyStateToStages();
    });
    lightEl.appendChild(btn);
  });

  $('sideSel').addEventListener('change', (e) => { currentState.side = Number(e.target.value); applyStateToStages(); });
  for (const k of ['contrast', 'gloss', 'power', 'amp']) {
    $(`rng_${k}`).addEventListener('input', (e) => {
      currentState[k] = Number(e.target.value);
      $(`out_${k}`).textContent = `${e.target.value}%`;
      applyStateToStages();
    });
  }
  for (const k of ['showBg', 'showShade', 'showShine', 'showRim', 'showInk']) {
    $(`vis_${k}`).addEventListener('change', (e) => { currentState[k] = e.target.checked; applyStateToStages(); });
  }
  for (const [id, key] of [
    ['idleCk', 'idle'], ['blinkCk', 'blink'], ['saccCk', 'sacc'],
    ['hairPhysicsCk', 'hairPhysics'], ['meshDebugCk', 'showMeshDebug'],
  ]) {
    $(id).addEventListener('change', (e) => {
      currentState[key] = e.target.checked;
      if (id === 'hairPhysicsCk') $('benchHairPhys').checked = e.target.checked;
      applyStateToStages();
    });
  }

  // Sincroniza checkboxes de Benchmark <-> Animação
  $('autoTurnCk').addEventListener('change', (e) => { $('benchAutoTurn').checked = e.target.checked; $('quickTurnBtn').classList.toggle('on', e.target.checked); });
  $('benchAutoTurn').addEventListener('change', (e) => { $('autoTurnCk').checked = e.target.checked; $('quickTurnBtn').classList.toggle('on', e.target.checked); });
  $('quickTurnBtn').addEventListener('click', () => {
    const next = !$('autoTurnCk').checked;
    $('autoTurnCk').checked = next; $('benchAutoTurn').checked = next;
    $('quickTurnBtn').classList.toggle('on', next);
  });
  $('dynRimCk').addEventListener('change', (e) => { $('benchDynRim').checked = e.target.checked; });
  $('benchDynRim').addEventListener('change', (e) => { $('dynRimCk').checked = e.target.checked; });
  $('benchHairPhys').addEventListener('change', (e) => {
    $('hairPhysicsCk').checked = e.target.checked;
    currentState.hairPhysics = e.target.checked;
    applyStateToStages();
  });

  // ==================== INSPEÇÃO (4 VISTAS + FUNDO + CANAL RGB) ====================
  function syncInspectButtons() {
    for (const b of $('viewModeSeg').querySelectorAll('button')) b.classList.toggle('on', b.dataset.v === currentState.viewMode);
    for (const b of $('bgModeSeg').querySelectorAll('button')) b.classList.toggle('on', b.dataset.b === currentState.bgMode);
  }
  for (const b of $('viewModeSeg').querySelectorAll('button')) {
    b.addEventListener('click', () => { currentState.viewMode = b.dataset.v; syncInspectButtons(); applyStateToStages(); });
  }
  for (const b of $('bgModeSeg').querySelectorAll('button')) {
    b.addEventListener('click', () => { currentState.bgMode = b.dataset.b; syncInspectButtons(); applyStateToStages(); });
  }
  $('inspectChanSel').addEventListener('change', (e) => {
    currentState.inspectChannel = e.target.value || null;
    applyStateToStages();
  });

  // ==================== BIBLIOTECA & EDITOR DE PEÇA PUBLICADA ====================
  let libFilterGroup = 'hair';
  let selectedEdit = null; // { group, id, originalBackup, pendingFilesMap }
  let activeRigIndex = 0;

  const LIB_CATS = [
    ['all', 'Todos'],
    ['hair', 'Cabelo'],
    ['faces', 'Rosto'],
    ['eyes', 'Olhos'],
    ['brows', 'Sobranc.'],
    ['noses', 'Nariz'],
    ['mouths', 'Boca'],
    ['ears', 'Orelhas'],
    ['necks', 'Pescoço'],
    ['suits', 'Ombros'],
  ];

  function renderLibChips() {
    const el = $('libCatChips');
    el.innerHTML = '';
    for (const [key, label] of LIB_CATS) {
      const btn = document.createElement('button');
      btn.textContent = label;
      btn.classList.toggle('on', libFilterGroup === key);
      btn.addEventListener('click', () => { libFilterGroup = key; renderLibChips(); renderLibList(); });
      el.appendChild(btn);
    }
  }
  renderLibChips();

  $('libSearch').addEventListener('input', () => renderLibList());

  function groupToStateSlot(group) {
    const found = SLOTS.find(([, catKey]) => catKey === group);
    return found ? found[0] : null;
  }

  function renderLibList() {
    const q = $('libSearch').value.trim().toLowerCase();
    const groups = libFilterGroup === 'all' ? SLOTS.map(([, g]) => g) : [libFilterGroup];
    const items = [];
    for (const g of groups) {
      for (const item of catalog[g] || []) {
        if (q) {
          const hay = `${item.label} ${item.id} ${(item.tags || []).join(' ')}`.toLowerCase();
          if (!hay.includes(q)) continue;
        }
        items.push({ group: g, item });
      }
    }
    $('libCountOut').textContent = `${items.length}`;
    const list = $('libList');
    list.innerHTML = '';
    for (const { group, item } of items) {
      const st = itemStats(item);
      const isSelected = selectedEdit && selectedEdit.group === group && selectedEdit.id === item.id;
      const btn = document.createElement('button');
      btn.className = 'lib-card' + (isSelected ? ' on' : '');
      const hasMotion = Boolean(item.motion?.rigs?.length);
      btn.innerHTML = `
        <div class="top">
          <strong>${item.label}</strong>
          <span class="pill ${hasMotion ? '' : 'svg'}" style="font-size:9px;padding:1px 5px">${hasMotion ? '⚡ Malha' : item.gender || 'U'}</span>
        </div>
        <div class="sub">
          <span>${group}/${item.id}</span>
          <span>${st.files}p · ${fmtKB(st.bytes)}</span>
        </div>`;
      btn.addEventListener('click', () => selectPieceForEdit(group, item.id));
      list.appendChild(btn);
    }
  }

  function setEdStatus(msg, isErr = false) {
    const el = $('edStatus');
    el.textContent = msg;
    el.classList.toggle('err', isErr);
  }

  function getSelectedItem() {
    if (!selectedEdit) return null;
    return (catalog[selectedEdit.group] || []).find((x) => x.id === selectedEdit.id) || null;
  }

  function selectPieceForEdit(group, id) {
    const item = (catalog[group] || []).find((x) => x.id === id);
    if (!item) return;

    // Equipa a peça no piloto imediatamente para edição ao vivo!
    const slotKey = groupToStateSlot(group);
    if (slotKey) {
      currentState[slotKey] = id;
      applyStateToStages();
      syncControlsFromState();
    }

    selectedEdit = {
      group,
      id,
      originalBackup: structuredClone(item),
      pendingFilesMap: {},
    };
    activeRigIndex = 0;
    renderLibList();
    populateEditorPanel(item);
    setEdStatus('');
  }

  function populateEditorPanel(item) {
    $('edEmpty').hidden = true;
    $('edBody').hidden = false;
    $('edIdBadge').textContent = item.id;
    $('edName').value = item.label || item.id;
    $('edGender').value = item.gender || 'U';
    $('edFreq').value = item.frequency ?? 1;
    $('edTags').value = (item.tags || []).join(', ');
    $('edDeleteBtn').disabled = selectedEdit.group === 'hair' && item.id === 'bald';

    // Alvo de Fit (Estilo inteiro ou peça individual no cabelo)
    const fitTargetSel = $('edFitTarget');
    fitTargetSel.innerHTML = '';
    fitTargetSel.add(new Option('Estilo inteiro', '__style__'));
    if (selectedEdit.group === 'hair' && item.pieces?.length) {
      for (const pc of item.pieces) fitTargetSel.add(new Option(`Peça: ${pc.plane} / ${pc.id}`, pc.id));
      $('edFitTargetRow').hidden = false;
    } else {
      $('edFitTargetRow').hidden = true;
    }
    syncFitInputsFromTarget();

    // Substituir 1 camada (suporta hair pieces, faces, noses, necks, suits, ears)
    const repPiece = $('edRepPiece');
    const repLayer = $('edRepLayer');
    repPiece.innerHTML = '';
    repLayer.innerHTML = '';
    for (const l of LAYER_NAMES) repLayer.add(new Option(l, l));

    const canReplace = ['hair', 'faces', 'noses', 'necks', 'suits', 'ears'].includes(selectedEdit.group) && item.id !== 'bald';
    $('edReplaceBox').hidden = !canReplace;
    if (canReplace) {
      if (selectedEdit.group === 'hair') {
        for (const pc of item.pieces || []) repPiece.add(new Option(`${pc.plane}/${pc.id}`, pc.id));
      } else if (selectedEdit.group === 'ears') {
        repPiece.add(new Option('Orelha esquerda', 'left'));
        repPiece.add(new Option('Orelha direita', 'right'));
      } else {
        repPiece.add(new Option('Peça principal', '__self__'));
      }
    }

    // Editor de guias de malha (para cabelos)
    const isHair = selectedEdit.group === 'hair' && item.id !== 'bald' && item.pieces?.length;
    $('edMotionBox').hidden = !isHair;
    if (isHair) syncMotionEditor(item);
    else {
      $('edDragGuides').checked = false;
      syncGuideOverlay();
    }
  }

  function getActiveFitObj(item) {
    const target = $('edFitTarget').value;
    if (target && target !== '__style__' && item.pieces) {
      const pc = item.pieces.find((p) => p.id === target);
      if (pc) { pc.fit ||= { x: 0, y: 0, scale: 1 }; return pc.fit; }
    }
    item.fit ||= { x: 0, y: 0, scale: 1 };
    return item.fit;
  }

  function syncFitInputsFromTarget() {
    const item = getSelectedItem();
    if (!item) return;
    const f = getActiveFitObj(item);
    $('edFitX').value = $('edFitXNum').value = f.x || 0;
    $('edFitY').value = $('edFitYNum').value = f.y || 0;
    $('edFitS').value = $('edFitSNum').value = f.scale || 1;
    $('edFitXOut').textContent = `${f.x || 0} px`;
    $('edFitYOut').textContent = `${f.y || 0} px`;
    $('edFitSOut').textContent = `${Number(f.scale || 1).toFixed(2)}×`;
  }
  $('edFitTarget').addEventListener('change', syncFitInputsFromTarget);

  function bindFitPair(rngId, numId, prop, outId, fmt) {
    const update = (val) => {
      const item = getSelectedItem();
      if (!item) return;
      const n = Number(val);
      const f = getActiveFitObj(item);
      f[prop] = n;
      $(rngId).value = n;
      $(numId).value = n;
      $(outId).textContent = fmt(n);
      setEdStatus('Alteração pendente (clique Salvar para gravar).');
    };
    $(rngId).addEventListener('input', (e) => update(e.target.value));
    $(numId).addEventListener('input', (e) => update(e.target.value));
  }
  bindFitPair('edFitX', 'edFitXNum', 'x', 'edFitXOut', (v) => `${v} px`);
  bindFitPair('edFitY', 'edFitYNum', 'y', 'edFitYOut', (v) => `${v} px`);
  bindFitPair('edFitS', 'edFitSNum', 'scale', 'edFitSOut', (v) => `${Number(v).toFixed(2)}×`);

  $('edFitReset').addEventListener('click', () => {
    const item = getSelectedItem();
    if (!item) return;
    const f = getActiveFitObj(item);
    f.x = 0; f.y = 0; f.scale = 1;
    syncFitInputsFromTarget();
    setEdStatus('Encaixe zerado (pendente salvar).');
  });

  // Metadados (Nome, Gênero, Tags, Peso)
  $('edName').addEventListener('input', (e) => {
    const item = getSelectedItem();
    if (!item) return;
    item.label = e.target.value.trim() || item.id;
    updateHeaderLabels();
    rebuildSlotSelects();
    renderLibList();
    setEdStatus('Nome alterado (pendente salvar).');
  });
  $('edGender').addEventListener('change', (e) => { const it = getSelectedItem(); if (it) { it.gender = e.target.value; renderLibList(); } });
  $('edFreq').addEventListener('input', (e) => { const it = getSelectedItem(); if (it) it.frequency = Math.max(0.1, Math.min(5, Number(e.target.value) || 1)); });
  $('edTags').addEventListener('input', (e) => {
    const it = getSelectedItem();
    if (!it) return;
    it.tags = e.target.value.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean).slice(0, 8);
  });

  // Substituir 1 camada isolada (desempacota -> troca -> re-empacota RGB lossless!)
  $('edRepBtn').addEventListener('click', () => { $('edRepFile').value = ''; $('edRepFile').click(); });
  $('edRepFile').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    const item = getSelectedItem();
    if (!file || !item) return;
    try {
      setEdStatus('Desempacotando e re-empacotando camada RGB…');
      const pieceKey = $('edRepPiece').value;
      const layerName = $('edRepLayer').value;
      let targetObj = item;
      let relPrefix = `assets/${selectedEdit.group}/${item.id}`;
      if (selectedEdit.group === 'hair') {
        targetObj = item.pieces.find((p) => p.id === pieceKey);
        relPrefix = `assets/hair/${item.id}/${targetObj.plane}_${targetObj.id}`;
      } else if (selectedEdit.group === 'ears') {
        targetObj = item[pieceKey];
        relPrefix = `assets/ears/${item.id}_${pieceKey === 'left' ? 'L' : 'R'}`;
      }
      if (!targetObj) throw new Error('Peça alvo não encontrada.');

      // Libera texturas GPU antigas antes de substituir
      for (const pk of targetObj.packs || []) mainStage.releaseTexture(pk.f);

      const packed = await replaceSingleLayerInPiece(targetObj, layerName, file, relPrefix);
      if (!packed) throw new Error('Imagem vazia após conversão.');

      // Cria Blob URLs temporários para prévia imediata no WebGL + guarda arquivos base64 para o Salvar!
      const previewPacks = packed.pieceData.packs.map((pk) => {
        const enc = packed.filesMap[pk.f];
        selectedEdit.pendingFilesMap[pk.f] = enc;
        return { ...pk, f: URL.createObjectURL(enc.blob), _savePath: pk.f };
      });
      targetObj.rect = packed.pieceData.rect;
      targetObj.layers = packed.pieceData.layers;
      targetObj.packs = previewPacks;
      mainStage.clearMeshCache();
      setEdStatus(`Camada "${layerName}" atualizada (bit-a-bit OK)! Clique Salvar para gravar.`);
    } catch (err) {
      setEdStatus(err.message, true);
    }
  });

  // ==================== EDITOR VISUAL DE GUIAS (`motion.json`) ====================
  function syncMotionEditor(item) {
    const rigs = item.motion?.rigs || [];
    const sel = $('edRigSel');
    sel.innerHTML = '';
    rigs.forEach((r, i) => sel.add(new Option(`${r.id || 'guia_' + (i + 1)} (${r.piece} · ${r.type})`, i)));

    const pieceSel = $('edRigPiece');
    pieceSel.innerHTML = '';
    for (const pc of item.pieces || []) pieceSel.add(new Option(`${pc.plane} / ${pc.id}`, pc.id));

    $('edRigControls').hidden = !rigs.length;
    if (rigs.length) {
      activeRigIndex = Math.min(activeRigIndex, rigs.length - 1);
      sel.value = String(activeRigIndex);
      const r = rigs[activeRigIndex];
      pieceSel.value = r.piece;
      $('edRigType').value = r.type || 'grid';
      $('edRigPin').value = r.pin ?? 0.3;
      $('edRigPinOut').textContent = `${Math.round((r.pin ?? 0.3) * 100)}%`;
      $('edRigReach').value = r.reach ?? 14;
      $('edRigReachOut').textContent = `${r.reach ?? 14} px`;
      $('edRigHz').value = r.frequencyHz ?? 2.5;
      $('edRigHzOut').textContent = `${Number(r.frequencyHz ?? 2.5).toFixed(1)} Hz`;
      $('edRigDamp').value = r.dampingRatio ?? 0.8;
      $('edRigDampOut').textContent = Number(r.dampingRatio ?? 0.8).toFixed(2);
    }
    syncGuideOverlay();
  }

  $('edRigSel').addEventListener('change', (e) => {
    activeRigIndex = Number(e.target.value);
    const it = getSelectedItem();
    if (it) syncMotionEditor(it);
  });

  $('edAddRig').addEventListener('click', () => {
    const item = getSelectedItem();
    if (!item || !item.pieces?.length) return;
    item.motion ||= { version: 1, space: '540x720', rigs: [] };
    const pc = item.pieces[0];
    const [rx, ry, rw, rh] = pc.rect;
    const cx = Math.round(rx + rw * 0.5);
    item.motion.rigs.push({
      id: `guia_${item.motion.rigs.length + 1}`,
      piece: pc.id,
      type: 'grid',
      guide: [[cx, Math.round(ry + rh * 0.15)], [cx, Math.round(ry + rh * 0.55)], [cx, Math.round(ry + rh * 0.92)]],
      pin: 0.3,
      reach: 14,
      frequencyHz: 2.5,
      dampingRatio: 0.8,
    });
    activeRigIndex = item.motion.rigs.length - 1;
    mainStage.clearMeshCache();
    $('edDragGuides').checked = true;
    currentState.showMeshDebug = true;
    $('meshDebugCk').checked = true;
    applyStateToStages();
    syncMotionEditor(item);
    setEdStatus('Nova guia criada — arraste os pontos no palco e salve.');
  });

  $('edDelRig').addEventListener('click', () => {
    const item = getSelectedItem();
    if (!item?.motion?.rigs?.length) return;
    item.motion.rigs.splice(activeRigIndex, 1);
    if (!item.motion.rigs.length) item.motion = null;
    mainStage.clearMeshCache();
    syncMotionEditor(item);
    setEdStatus('Guia removida (pendente salvar).');
  });

  function updateActiveRig(mutator) {
    const item = getSelectedItem();
    const rig = item?.motion?.rigs?.[activeRigIndex];
    if (!rig) return;
    mutator(rig);
    mainStage.clearMeshCache();
    syncMotionEditor(item);
    setEdStatus('Guia ajustada (pendente salvar).');
  }
  $('edRigPiece').addEventListener('change', (e) => updateActiveRig((r) => { r.piece = e.target.value; }));
  $('edRigType').addEventListener('change', (e) => updateActiveRig((r) => { r.type = e.target.value; }));
  $('edRigPin').addEventListener('input', (e) => updateActiveRig((r) => { r.pin = Number(e.target.value); }));
  $('edRigReach').addEventListener('input', (e) => updateActiveRig((r) => { r.reach = Number(e.target.value); }));
  $('edRigHz').addEventListener('input', (e) => updateActiveRig((r) => { r.frequencyHz = Number(e.target.value); }));
  $('edRigDamp').addEventListener('input', (e) => updateActiveRig((r) => { r.dampingRatio = Number(e.target.value); }));

  // Arrastar pontos da guia diretamente sobre o palco WebGL (coordenadas exatas 540×720!)
  const guideSvg = $('guideOverlay');
  let dragPt = null; // { rigIdx, ptIdx }

  function syncGuideOverlay() {
    const interactive = activeTab === 'Lib' && $('edDragGuides').checked;
    guideSvg.classList.toggle('interactive', interactive);
    guideSvg.innerHTML = '';
    if (!interactive) return;

    const item = getSelectedItem();
    const rigs = item?.motion?.rigs || [];
    if (!rigs.length) return;

    const ns = 'http://www.w3.org/2000/svg';
    rigs.forEach((rig, rIdx) => {
      const pts = rig.guide || [];
      if (pts.length < 2) return;
      const isActive = rIdx === activeRigIndex;
      const poly = document.createElementNS(ns, 'polyline');
      poly.setAttribute('points', pts.map(([x, y]) => `${x},${y}`).join(' '));
      poly.setAttribute('fill', 'none');
      poly.setAttribute('stroke', isActive ? '#ffb536' : '#ffb53666');
      poly.setAttribute('stroke-width', isActive ? '3' : '2');
      poly.setAttribute('stroke-dasharray', '6 4');
      guideSvg.appendChild(poly);

      pts.forEach(([x, y], pIdx) => {
        const c = document.createElementNS(ns, 'circle');
        c.setAttribute('cx', x);
        c.setAttribute('cy', y);
        c.setAttribute('r', isActive ? '10' : '7');
        c.setAttribute('fill', pIdx === 0 ? '#7ee787' : pIdx === pts.length - 1 ? '#38e8ff' : '#ffb536');
        c.setAttribute('stroke', '#090f13');
        c.setAttribute('stroke-width', '2.5');
        c.style.cursor = 'grab';
        c.addEventListener('pointerdown', (ev) => {
          ev.stopPropagation();
          activeRigIndex = rIdx;
          dragPt = { rigIdx: rIdx, ptIdx: pIdx };
          guideSvg.setPointerCapture(ev.pointerId);
          $('autoTurnCk').checked = false;
          aim = { X: 0, Y: 0, U: 0, V: 0 };
          syncKnob();
        });
        guideSvg.appendChild(c);
      });
    });
  }

  $('edDragGuides').addEventListener('change', (e) => {
    currentState.showMeshDebug = e.target.checked;
    $('meshDebugCk').checked = e.target.checked;
    applyStateToStages();
    syncGuideOverlay();
  });

  guideSvg.addEventListener('pointermove', (ev) => {
    if (!dragPt) return;
    const item = getSelectedItem();
    const rig = item?.motion?.rigs?.[dragPt.rigIdx];
    if (!rig) return;
    const r = guideSvg.getBoundingClientRect();
    const x = Math.round(Math.max(0, Math.min(CANVAS_W, ((ev.clientX - r.left) / r.width) * CANVAS_W)));
    const y = Math.round(Math.max(0, Math.min(CANVAS_H, ((ev.clientY - r.top) / r.height) * CANVAS_H)));
    rig.guide[dragPt.ptIdx] = [x, y];
    mainStage.clearMeshCache();
    syncGuideOverlay();
  });
  const endGuideDrag = () => {
    if (!dragPt) return;
    dragPt = null;
    setEdStatus('Pontos da guia atualizados (clique Salvar para gravar).');
  };
  guideSvg.addEventListener('pointerup', endGuideDrag);
  guideSvg.addEventListener('pointercancel', endGuideDrag);

  // Salvar / Desfazer / Excluir peça
  $('edSaveBtn').addEventListener('click', async () => {
    const item = getSelectedItem();
    if (!item || !selectedEdit) return;
    try {
      setEdStatus('Salvando alterações…');
      // Restaura caminhos relativos originais `_savePath` antes de enviar ao servidor
      const toSave = structuredClone(item);
      const restorePaths = (packs) => {
        for (const pk of packs || []) {
          if (pk._savePath) { pk.f = pk._savePath; delete pk._savePath; }
        }
      };
      restorePaths(toSave.packs);
      restorePaths(toSave.left?.packs);
      restorePaths(toSave.right?.packs);
      for (const pc of toSave.pieces || []) restorePaths(pc.packs);

      const saved = await store.saveItem(selectedEdit.group, toSave, selectedEdit.pendingFilesMap);
      const list = catalog[selectedEdit.group];
      const idx = list.findIndex((x) => x.id === item.id);
      if (idx >= 0) list[idx] = saved.item;

      // Atualiza texturas caso tenham sido convertidas para .webp no disco
      for (const rel of Object.keys(selectedEdit.pendingFilesMap)) mainStage.releaseTexture(rel);
      selectedEdit.originalBackup = structuredClone(saved.item);
      selectedEdit.pendingFilesMap = {};
      mainStage.clearMeshCache();
      rebuildSlotSelects();
      renderLibList();
      setEdStatus(saved.target === 'project'
        ? `✓ Salvo no projeto (game/public/portraits-pixel/catalog.json)!`
        : `✓ Salvo no IndexedDB local!`);
    } catch (err) {
      setEdStatus(err.message, true);
    }
  });

  $('edUndoBtn').addEventListener('click', () => {
    if (!selectedEdit) return;
    const list = catalog[selectedEdit.group];
    const idx = list.findIndex((x) => x.id === selectedEdit.id);
    if (idx >= 0) list[idx] = structuredClone(selectedEdit.originalBackup);
    selectedEdit.pendingFilesMap = {};
    mainStage.clearMeshCache();
    rebuildSlotSelects();
    populateEditorPanel(list[idx]);
    renderLibList();
    setEdStatus('Alterações revertidas.');
  });

  $('edDeleteBtn').addEventListener('click', async () => {
    const item = getSelectedItem();
    if (!item || !selectedEdit) return;
    if (!confirm(`Excluir "${item.label}" (${item.id}) do catálogo?`)) return;
    try {
      await store.deleteItem(selectedEdit.group, item.id);
      catalog[selectedEdit.group] = catalog[selectedEdit.group].filter((x) => x.id !== item.id);
      const slotKey = groupToStateSlot(selectedEdit.group);
      if (slotKey && currentState[slotKey] === item.id) {
        currentState[slotKey] = catalog[selectedEdit.group][0]?.id || 'bald';
      }
      selectedEdit = null;
      $('edEmpty').hidden = false;
      $('edBody').hidden = true;
      rebuildSlotSelects();
      renderLibList();
      applyStateToStages();
      syncControlsFromState();
    } catch (err) {
      setEdStatus(err.message, true);
    }
  });

  // ==================== MODAL IMPORTADOR (PSD / ZIP / PNG / WEBP) ====================
  const impModal = $('importDialog');
  let impQueue = []; // [{ file, plane, layer }] ou { zipFile }
  let impIsZip = false;
  let impParsedPsd = null;

  function setImpStatus(msg, isErr = false) {
    $('impStatus').textContent = msg;
    $('impStatus').classList.toggle('err', isErr);
  }

  function resetImporter() {
    impQueue = [];
    impIsZip = false;
    impParsedPsd = null;
    $('impFiles').value = '';
    $('impConfig').hidden = true;
    $('impFileRows').innerHTML = '';
    $('impCommit').disabled = true;
    setImpStatus('');
  }

  $('openImportBtn').addEventListener('click', () => { resetImporter(); impModal.showModal(); });
  $('impClose').addEventListener('click', () => impModal.close());
  $('impChoose').addEventListener('click', () => $('impFiles').click());

  async function handleImportFiles(fileList) {
    resetImporter();
    const files = [...fileList];
    if (!files.length) return;

    // 1. PSD DIRETO DO AFFINITY / PHOTOSHOP (ZERO MACRO!)
    if (files.length === 1 && /\.psd$/i.test(files[0].name)) {
      try {
        setImpStatus('Lendo camadas do PSD…');
        const parsed = await parsePsdFile(files[0]);
        impParsedPsd = parsed;
        const stem = sanitizeId(files[0].name.replace(/\.psd$/i, ''));
        $('impId').value = stem || 'novo_asset_01';
        $('impName').value = ($('impId').value || 'Novo Asset').replaceAll('_', ' ');
        $('impGroup').value = parsed.detectedGroup;
        $('impConfig').hidden = false;

        const rowsEl = $('impFileRows');
        if (!parsed.layers.length) {
          rowsEl.innerHTML = `<div class="imp-file-row"><strong>Nenhuma camada pintada encontrada</strong><span>${parsed.psdW}×${parsed.psdH}</span><span>0 camadas</span></div>`;
          setImpStatus('O PSD está vazio (camadas dentro de _GUIAS_NAO_EXPORTAR são ignoradas).', true);
          return;
        }
        rowsEl.innerHTML = parsed.layers
          .map((l) => {
            const folder = l.parents.length ? l.parents.join('/') : 'raiz';
            return `<div class="imp-file-row"><strong>${l.name}</strong><span style="color:#9eb3b5">${folder}</span><span>${l.layer.imageData.width}×${l.layer.imageData.height}</span></div>`;
          })
          .join('');
        $('impCommit').disabled = false;
        setImpStatus(`PSD ${parsed.psdW}×${parsed.psdH} lido: ${parsed.layers.length} camada(s) com desenho detectada(s)!`);
      } catch (err) {
        setImpStatus('Erro ao ler PSD: ' + err.message, true);
      }
      return;
    }

    if (files.length === 1 && /\.zip$/i.test(files[0].name)) {
      impIsZip = true;
      impQueue = [{ zipFile: files[0] }];
      $('impConfig').hidden = false;
      const stem = sanitizeId(files[0].name.replace(/\.pixel\.zip$|\.zip$/i, ''));
      $('impId').value = stem;
      $('impName').value = stem.replaceAll('_', ' ');
      $('impFileRows').innerHTML = `<div class="imp-file-row"><strong>${files[0].name}</strong><span>ZIP Pixel</span><span>${fmtKB(files[0].size)}</span></div>`;
      $('impCommit').disabled = false;
      setImpStatus('ZIP pronto para empacotar e salvar.');
      return;
    }

    const imgs = files.filter((f) => /\.(png|webp)$/i.test(f.name));
    if (!imgs.length) return setImpStatus('Escolha um .zip ou imagens .png / .webp.', true);

    const firstStem = sanitizeId(imgs[0].name.replace(/\.(png|webp)$/i, '').replace(/_(front|back|base|secondary|material1|material2|shade|shine|rim|ink|hatch)+$/i, ''));
    $('impId').value = firstStem || 'novo_cabelo_01';
    $('impName').value = ($('impId').value || 'Novo Asset').replaceAll('_', ' ');
    $('impConfig').hidden = false;

    const rowsEl = $('impFileRows');
    impQueue = imgs.map((file) => {
      const g = guessLayerFromFilename(file.name);
      return { file, plane: g.plane, layer: g.layer };
    });

    impQueue.forEach((entry) => {
      const row = document.createElement('div');
      row.className = 'imp-file-row';
      const nameSpan = document.createElement('span');
      nameSpan.textContent = entry.file.name;
      nameSpan.style.overflow = 'hidden';
      nameSpan.style.textOverflow = 'ellipsis';

      const planeSel = document.createElement('select');
      planeSel.style.padding = '3px 5px';
      planeSel.add(new Option('front', 'front'));
      planeSel.add(new Option('back', 'back'));
      planeSel.value = entry.plane;
      planeSel.addEventListener('change', () => { entry.plane = planeSel.value; });

      const layerSel = document.createElement('select');
      layerSel.style.padding = '3px 5px';
      for (const l of LAYER_NAMES) layerSel.add(new Option(l, l));
      layerSel.value = entry.layer;
      layerSel.addEventListener('change', () => { entry.layer = layerSel.value; });

      row.append(nameSpan, planeSel, layerSel);
      rowsEl.appendChild(row);
    });

    $('impCommit').disabled = false;
    setImpStatus(`${imgs.length} imagem(ns) pronta(s) para empacotamento RGB 540×720.`);
  }

  $('impFiles').addEventListener('change', (e) => handleImportFiles(e.target.files));
  const impDrop = $('impDrop');
  impDrop.addEventListener('dragover', (e) => { e.preventDefault(); impDrop.classList.add('over'); });
  impDrop.addEventListener('dragleave', () => impDrop.classList.remove('over'));
  impDrop.addEventListener('drop', (e) => { e.preventDefault(); impDrop.classList.remove('over'); handleImportFiles(e.dataTransfer.files); });

  $('impCommit').addEventListener('click', async () => {
    const id = sanitizeId($('impId').value);
    const label = $('impName').value.trim() || id.replaceAll('_', ' ');
    const group = $('impGroup').value;
    const gender = $('impGender').value;
    const maskMode = $('impMaskMode').value;

    if (!VALID_ID_RE.test(id)) return setImpStatus('ID inválido (use letras minúsculas, números e _).', true);
    $('impCommit').disabled = true;

    try {
      setImpStatus('Convertendo para 540×720, empacotando canais RGB e validando bit-a-bit…');
      let result;

      if (impParsedPsd) {
        result = await packParsedPsd(impParsedPsd, { id, label, group, gender, maskMode });
      } else if (impIsZip) {
        result = await importPixelZip(impQueue[0].zipFile);
        result.item.id = id;
        result.item.label = label;
        result.item.gender = gender;
      } else if (group === 'hair') {
        const byPlane = { back: {}, front: {} };
        for (const entry of impQueue) {
          const { rgba } = await decodeImageTo540x720(entry.file);
          byPlane[entry.plane][entry.layer] = extractMaskFromRGBA(rgba, CANVAS_W, CANVAS_H, maskMode);
        }
        const pieces = [];
        const filesMap = {};
        for (const plane of ['back', 'front']) {
          if (!Object.keys(byPlane[plane]).length) continue;
          const packed = await packAndEncodePiece(byPlane[plane], `assets/hair/${id}/${plane}`);
          if (packed) {
            pieces.push({ id: plane, plane, order: 0, fit: { x: 0, y: 0, scale: 1 }, ...packed.pieceData });
            Object.assign(filesMap, packed.filesMap);
          }
        }
        if (!pieces.length) throw new Error('Nenhuma máscara visível nas imagens enviadas.');
        result = {
          group: 'hair',
          item: {
            id, label, gender, source: 'pixel_native', tags: [], frequency: 1,
            allowed: {}, fit: { x: 0, y: 0, scale: 1 }, svgRefBytes: 0, pieces, motion: null,
          },
          filesMap,
        };
      } else if (group === 'ears') {
        const bySide = { left: {}, right: {} };
        for (const entry of impQueue) {
          const low = entry.file.name.toLowerCase();
          const side = low.includes('right') ? 'right' : 'left';
          const { rgba } = await decodeImageTo540x720(entry.file);
          bySide[side][entry.layer] = extractMaskFromRGBA(rgba, CANVAS_W, CANVAS_H, maskMode);
        }
        const filesMap = {};
        const leftP = Object.keys(bySide.left).length ? await packAndEncodePiece(bySide.left, `assets/ears/${id}_L`) : null;
        const rightP = Object.keys(bySide.right).length ? await packAndEncodePiece(bySide.right, `assets/ears/${id}_R`) : null;
        if (!leftP && !rightP) throw new Error('Nenhuma máscara válida em left/right.');
        if (leftP) Object.assign(filesMap, leftP.filesMap);
        if (rightP) Object.assign(filesMap, rightP.filesMap);
        result = {
          group: 'ears',
          item: {
            id, label, gender, tags: [], frequency: 1, fit: { x: 0, y: 0, scale: 1 }, svgRefBytes: 0,
            left: leftP?.pieceData || null, right: rightP?.pieceData || null,
          },
          filesMap,
        };
      } else if (group === 'eyes' || group === 'brows' || group === 'mouths') {
        const poseKeys = group === 'eyes'
          ? ['open', 'narrow', 'wide', 'blink']
          : group === 'brows'
            ? ['neutral', 'raised', 'sad', 'angry']
            : ['neutral', 'surprise', 'sad', 'angry', 'happy', 'insane'];
        const layerPool = group === 'eyes' ? CANONICAL_EYE_ORDER : group === 'mouths' ? CANONICAL_MOUTH_ORDER : ['ink'];
        const byPose = {};
        for (const entry of impQueue) {
          const stem = entry.file.name.replace(/\.(png|webp)$/i, '').toLowerCase();
          const pose = poseKeys.find((p) => stem.startsWith(p + '_') || stem === p) || poseKeys[0];
          const layer = layerPool.find((l) => stem.endsWith('_' + l.toLowerCase()) || stem === l.toLowerCase()) || entry.layer;
          const { rgba } = await decodeImageTo540x720(entry.file);
          const mask = extractMaskFromRGBA(rgba, CANVAS_W, CANVAS_H, maskMode);
          if (group === 'mouths') {
            (byPose[pose] ||= {})[layer] = mask;
          } else {
            const side = stem.includes('_right') ? 'right' : 'left';
            ((byPose[pose] ||= { left: {}, right: {} })[side])[layer] = mask;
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
        if (!Object.keys(poses).length) throw new Error('Nenhuma pose válida encontrada nos arquivos enviados.');
        result = {
          group,
          item: {
            id, label, gender, tags: [], frequency: 1, fit: { x: 0, y: 0, scale: 1 }, svgRefBytes: 0,
            ...(group === 'eyes' ? { irisRadius: 10.5, leftCenter: [202.5, 313], rightCenter: [337.5, 313] } : {}),
            ...(group === 'mouths' ? { naturalLip: gender === 'F' ? '#b85c4a' : null } : {}),
            poses,
          },
          filesMap,
        };
      } else {
        const maskMap = {};
        for (const entry of impQueue) {
          const { rgba } = await decodeImageTo540x720(entry.file);
          maskMap[entry.layer] = extractMaskFromRGBA(rgba, CANVAS_W, CANVAS_H, maskMode);
        }
        const packed = await packAndEncodePiece(maskMap, `assets/${group}/${id}`);
        if (!packed) throw new Error('Nenhuma máscara visível nas imagens enviadas.');
        result = {
          group,
          item: { id, label, gender, tags: [], frequency: 1, fit: { x: 0, y: 0, scale: 1 }, svgRefBytes: 0, ...packed.pieceData },
          filesMap: packed.filesMap,
        };
      }

      const saved = await store.saveItem(result.group, result.item, result.filesMap);
      const list = catalog[result.group];
      const idx = list.findIndex((x) => x.id === saved.item.id);
      if (idx >= 0) list[idx] = saved.item;
      else list.push(saved.item);

      rebuildSlotSelects();
      libFilterGroup = result.group;
      renderLibChips();
      selectPieceForEdit(result.group, saved.item.id);
      impModal.close();
      setEdStatus(`✓ "${saved.item.label}" importado e empacotado em RGB lossless!`);
    } catch (err) {
      setImpStatus(err.message, true);
      $('impCommit').disabled = false;
    }
  });

  // ==================== BENCHMARK 1× / 2× / 4× / 12× ====================
  function buildStressStates(count) {
    const out = [];
    for (let i = 0; i < count; i++) {
      const basePreset = CHAR_PRESETS[i % CHAR_PRESETS.length];
      const expr = EXPR_KEYS[i % EXPR_KEYS.length];
      const st = i === 0
        ? { ...currentState }
        : {
            ...DEFAULT_STATE,
            ...basePreset.state,
            hair: catalog.hair[(i % Math.max(1, catalog.hair.length - 1)) + 1]?.id || basePreset.state.hair,
            skin: SKIN_POOL[i % SKIN_POOL.length],
            hairColor: HAIR_POOL[i % HAIR_POOL.length],
            secondary: SEC_POOL[i % SEC_POOL.length],
            iris: IRIS_POOL[i % IRIS_POOL.length],
            rim: LIGHT_PRESETS[i % LIGHT_PRESETS.length].rim,
            bg: LIGHT_PRESETS[i % LIGHT_PRESETS.length].bg,
            expression: expr,
            mouthPose: PIXEL_PRESETS[expr].mouth,
            eyePose: PIXEL_PRESETS[expr].eye,
            browL: PIXEL_PRESETS[expr].browL,
            browR: PIXEL_PRESETS[expr].browR,
            pupilRadius: PIXEL_PRESETS[expr].pupilRadius,
            idle: currentState.idle,
            blink: currentState.blink,
            sacc: currentState.sacc,
            hairPhysics: currentState.hairPhysics,
            showMeshDebug: false,
            amp: currentState.amp,
          };
      out.push({ st, expr });
    }
    return out;
  }

  function buildStressGrid(count) {
    stressCount = count;
    for (const n of [1, 2, 4, 12]) $(`stress${n}`).classList.toggle('on', count === n);
    if (stressStage) { stressStage.destroy(); stressStage = null; }
    const grid = $('stressGrid');
    grid.innerHTML = '';

    if (count === 1) {
      $('stageWrap').style.display = 'block';
      grid.style.display = 'none';
      $('zoomBtn').disabled = false;
      updateBenchmarkInfo();
      return;
    }

    $('stageWrap').style.display = 'none';
    grid.style.display = 'block';
    $('zoomBtn').disabled = true;

    const cols = count === 2 ? 2 : count === 4 ? 2 : 4;
    const rows = count === 2 ? 1 : count === 4 ? 2 : 3;
    const cellW = count === 2 ? 480 : count === 4 ? 420 : 270;
    const cellH = Math.round(cellW * (4 / 3));

    const items = buildStressStates(count);
    const wrap = document.createElement('div');
    wrap.style.cssText = `position:relative;width:100%;aspect-ratio:${cols * 3}/${rows * 4};border-radius:7px;overflow:hidden;outline:3px solid #090c10;background:#090c10;`;
    const c = document.createElement('canvas');
    c.width = cols * cellW;
    c.height = rows * cellH;
    c.style.cssText = 'display:block;width:100%;height:100%;';
    wrap.appendChild(c);

    const overlay = document.createElement('div');
    overlay.style.cssText = `position:absolute;inset:0;display:grid;grid-template-columns:repeat(${cols},1fr);grid-template-rows:repeat(${rows},1fr);pointer-events:none;`;
    items.forEach(({ expr }, i) => {
      const cell = document.createElement('div');
      cell.style.cssText = 'position:relative;box-shadow:inset 0 0 0 1px rgba(255,255,255,0.08);';
      cell.innerHTML = `<span class="cell-tag">#${String(i + 1).padStart(2, '0')} · ${expr}</span>`;
      overlay.appendChild(cell);
    });
    wrap.appendChild(overlay);
    grid.appendChild(wrap);

    stressStage = createWebGLStage(c, catalog, '../portraits-pixel/');
    stressStage.setPilots(items.map((x) => x.st));

    if (!$('autoTurnCk').checked) {
      $('autoTurnCk').checked = true;
      $('benchAutoTurn').checked = true;
      $('quickTurnBtn').classList.add('on');
    }
    updateBenchmarkInfo();
  }
  for (const n of [1, 2, 4, 12]) $(`stress${n}`).addEventListener('click', () => buildStressGrid(n));

  // Zoom / Sortear / Restaurar
  let zoomed = false;
  $('zoomBtn').addEventListener('click', () => {
    zoomed = !zoomed;
    $('stageWrap').classList.toggle('zoom2', zoomed);
    $('zoomBtn').textContent = zoomed ? 'Zoom 2×' : 'Zoom 1×';
    $('zoomBtn').classList.toggle('on', zoomed);
  });

  $('rollBtn').addEventListener('click', () => {
    activePresetId = '';
    const face = pick(catalog.faces);
    const g = face.gender;
    const matchG = (list) => { const m = list.filter((x) => x.gender === g || x.gender === 'U'); return pick(m.length ? m : list); };
    const bodyBase = face.id.replace('_hq', '');
    const expr = pick(EXPR_KEYS);
    const finKeys = Object.keys(finishes);
    Object.assign(currentState, {
      face: face.id, ears: `${bodyBase}_ears`, neck: `${bodyBase}_neck`, suit: `${bodyBase}_torso`,
      hair: pick(catalog.hair.filter((h) => h.id !== 'bald')).id,
      eyes: matchG(catalog.eyes).id, brows: matchG(catalog.brows).id, nose: matchG(catalog.noses).id, mouth: matchG(catalog.mouths).id,
      skin: pick(SKIN_POOL), hairColor: pick(HAIR_POOL), secondary: pick(SEC_POOL), iris: pick(IRIS_POOL),
      material1Finish: pick(finKeys), material2Finish: pick(finKeys),
      lipEnabled: g === 'F' && Math.random() > 0.45,
      expression: expr, mouthPose: PIXEL_PRESETS[expr].mouth, eyePose: PIXEL_PRESETS[expr].eye,
      browL: PIXEL_PRESETS[expr].browL, browR: PIXEL_PRESETS[expr].browR, pupilRadius: PIXEL_PRESETS[expr].pupilRadius,
    });
    applyStateToStages();
    syncControlsFromState();
  });

  $('resetBtn').addEventListener('click', () => {
    currentState = { ...DEFAULT_STATE, ...CHAR_PRESETS[0].state };
    activePresetId = 'valkyrie_wolfcut';
    aim = { X: 0, Y: 0, U: 0, V: 0 };
    syncKnob();
    applyStateToStages();
    syncControlsFromState();
  });

  // ==================== JOYSTICK 2.5D ====================
  let aimMode = 'head';
  let aim = { X: 0, Y: 0, U: 0, V: 0 };
  $('aimHead').addEventListener('click', () => { aimMode = 'head'; $('aimHead').classList.add('on'); $('aimEyes').classList.remove('on'); });
  $('aimEyes').addEventListener('click', () => { aimMode = 'eyes'; $('aimEyes').classList.add('on'); $('aimHead').classList.remove('on'); });
  $('homeBtn').addEventListener('click', () => {
    aim = { X: 0, Y: 0, U: 0, V: 0 };
    $('autoTurnCk').checked = false; $('benchAutoTurn').checked = false; $('quickTurnBtn').classList.remove('on');
    syncKnob();
  });

  function setAimNorm(nx, ny) {
    const len = Math.hypot(nx, ny);
    if (len > 1) { nx /= len; ny /= len; }
    aim.X = nx; aim.Y = ny;
    if (aimMode === 'head') { aim.U = nx; aim.V = ny; }
    syncKnob();
  }
  function syncKnob() {
    const px = aimMode === 'head' ? aim.U : aim.X;
    const py = aimMode === 'head' ? aim.V : aim.Y;
    $('knob').style.left = `${50 + px * 42}%`;
    $('knob').style.top = `${50 + py * 42}%`;
    $('xyOut').textContent = `${Math.round(px * 100)}, ${Math.round(py * 100)}`;
  }

  function bindPointerPad(el) {
    let dragging = false;
    const upd = (e) => {
      if (el === $('stageWrap') && $('edDragGuides').checked) return;
      const r = el.getBoundingClientRect();
      $('autoTurnCk').checked = false; $('benchAutoTurn').checked = false; $('quickTurnBtn').classList.remove('on');
      setAimNorm(((e.clientX - r.left) / r.width) * 2 - 1, ((e.clientY - r.top) / r.height) * 2 - 1);
    };
    el.addEventListener('pointerdown', (e) => {
      if (el === $('stageWrap') && $('edDragGuides').checked) return;
      dragging = true; el.setPointerCapture(e.pointerId); upd(e);
    });
    el.addEventListener('pointermove', (e) => { if (dragging) upd(e); });
    const end = () => {
      if (!dragging) return;
      dragging = false;
      if ($('springCk').checked) { aim = { X: 0, Y: 0, U: 0, V: 0 }; syncKnob(); }
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
  }
  bindPointerPad($('pad'));
  bindPointerPad($('stageWrap'));

  // ==================== SYNC & BENCHMARK ====================
  function applyStateToStages() {
    const p0 = mainStage.getPilots()[0];
    if (p0) p0.configure(currentState);
    if (stressStage) {
      const ps = stressStage.getPilots();
      if (ps[0]) ps[0].configure(currentState);
      const shared = {
        idle: currentState.idle, blink: currentState.blink, sacc: currentState.sacc,
        hairPhysics: currentState.hairPhysics, amp: currentState.amp,
        contrast: currentState.contrast, gloss: currentState.gloss, power: currentState.power,
        showBg: currentState.showBg, showShade: currentState.showShade, showShine: currentState.showShine,
        showRim: currentState.showRim, showInk: currentState.showInk,
      };
      for (let i = 1; i < ps.length; i++) ps[i].configure(shared);
    }
    updateHeaderLabels();
    updateBenchmarkInfo();
  }

  function syncControlsFromState() {
    for (const btn of presetEl.querySelectorAll('button')) btn.classList.toggle('on', btn.dataset.id === activePresetId);
    syncExprButtons();
    for (const [k] of SLOTS) if (slotSelects[k]) slotSelects[k].value = currentState[k];
    for (const k of colorKeys) { const inp = $(`col_${k}`); if (inp && currentState[k]) inp.value = currentState[k]; }
    $('lipEnabled').checked = Boolean(currentState.lipEnabled);
    $('mat1Sel').value = currentState.material1Finish || 'gold';
    $('mat2Sel').value = currentState.material2Finish || 'silver';
    $('mat3Sel').value = currentState.material3Finish || 'steel';
    $('sideSel').value = String(currentState.side);
    for (const k of ['contrast', 'gloss', 'power', 'amp']) {
      $(`rng_${k}`).value = currentState[k];
      $(`out_${k}`).textContent = `${currentState[k]}%`;
    }
    updateHeaderLabels();
    updateBenchmarkInfo();
  }

  function updateHeaderLabels() {
    const faceObj = catalog.faces.find((x) => x.id === currentState.face);
    const hairObj = catalog.hair.find((x) => x.id === currentState.hair);
    $('pilotSubtitle').textContent = `${(faceObj?.label || '').toUpperCase()} · 540×720`;
    $('pilotTitle').textContent = hairObj?.label || 'Piloto WebGL';
    const hp = $('hairSourcePill');
    if (hairObj?.source === 'pixel_native') { hp.textContent = 'PIXELS PUROS · PACK RGB'; hp.className = 'pill'; }
    else if (hairObj?.source === 'svg_packed') { hp.textContent = 'PACK RGB LOSSLESS'; hp.className = 'pill svg'; }
    else { hp.textContent = 'SEM CABELO'; hp.className = 'pill svg'; }
  }

  function updateBenchmarkInfo() {
    const m = computePilotMetrics(catalog, currentState);
    $('benchModeOut').textContent = `WEBGL · ${stressCount}×`;

    const webpKB = m.totalWebpBytes;
    const svgKB = m.svgRefBytes;
    const hairIsPurePixel = m.hairSource === 'pixel_native';
    const webpComparable = hairIsPurePixel ? (webpKB - (m.breakdown.hair?.bytes || 0)) : webpKB;

    $('webpTotalOut').textContent = `${fmtKB(webpKB)} (${m.totalFiles} packs)`;
    $('svgTotalOut').textContent = svgKB > 0 ? (hairIsPurePixel ? `${fmtKB(svgKB)} (só corpo+rosto)` : fmtKB(svgKB)) : 'N/A';

    const maxRef = Math.max(webpKB, svgKB, 1);
    $('webpBar').style.width = `${Math.max(4, (webpKB / maxRef) * 100).toFixed(1)}%`;
    $('svgBar').style.width = svgKB > 0 ? `${Math.max(4, (svgKB / maxRef) * 100).toFixed(1)}%` : '0%';

    if (svgKB > 0) {
      const pct = ((webpComparable - svgKB) / svgKB) * 100;
      const sign = pct <= 0 ? '' : '+';
      $('deltaOut').textContent = hairIsPurePixel
        ? `Peças equivalentes (sem cabelo): ${sign}${pct.toFixed(0)}% (${fmtKB(webpComparable)} vs ${fmtKB(svgKB)})`
        : `RGB Lossless WebP vs SVG: ${sign}${pct.toFixed(0)}% (${pct <= 0 ? 'MENOR QUE SVG!' : 'maior que SVG'})`;
      $('deltaOut').style.color = pct <= 0 ? 'var(--ok)' : 'var(--warn)';
    }

    const activeStage = stressCount > 1 ? stressStage : mainStage;
    const ws = activeStage?.getStats();
    if (ws) {
      $('vramVal').textContent = fmtMB(ws.totalVramBytes);
      $('cacheGlobalVal').textContent = `GPU: ${ws.texCount} texturas · 1 ctx`;
    }

    const catLabels = { body: 'Corpo (4 pçs)', hair: 'Cabelo (F+B)', eyes: 'Olhos (4 poses)', brows: 'Sobrancelhas', nose: 'Nariz', mouth: 'Bocas (6 poses)' };
    $('catBreakdown').innerHTML = Object.entries(catLabels)
      .map(([k, lbl]) => `<div><span>${lbl}</span><b>${fmtKB(m.breakdown[k]?.bytes || 0)} (${m.breakdown[k]?.files || 0})</b></div>`)
      .join('');
  }

  $('footerInfo').textContent =
    `Catálogo v2 (540×720): ${catalog.faces.length} corpos · ${catalog.hair.length} cabelos · ${catalog.eyes.length} olhos · ${catalog.brows.length} sobrancelhas · ${catalog.noses.length} narizes · ${catalog.mouths.length} bocas`;

  syncControlsFromState();

  // ==================== LOOP 60 FPS ====================
  let frames = 0;
  let lastSample = performance.now();
  let renderTimeAcc = 0;

  function tick(now) {
    const t0 = performance.now();
    let curAim = aim;
    if ($('autoTurnCk').checked) {
      const th = now * 0.0014;
      const ax = Math.sin(th) * 0.85;
      const ay = Math.sin(th * 0.63) * 0.42;
      curAim = { X: ax, Y: ay, U: ax, V: ay };
      $('knob').style.left = `${50 + ax * 42}%`;
      $('knob').style.top = `${50 + ay * 42}%`;
      $('xyOut').textContent = `${Math.round(ax * 100)}, ${Math.round(ay * 100)}`;
    }

    const activeStage = stressCount > 1 ? stressStage : mainStage;
    if ($('dynRimCk').checked && activeStage) {
      const hue = (now * 0.06) % 360;
      const dynPow = Math.round(75 + 45 * Math.sin(now * 0.005));
      activeStage.getPilots().forEach((p, idx) => {
        p.state.rim = hslToHex((hue + idx * 32) % 360, 0.95, 0.56);
        p.state.power = dynPow;
      });
    }

    if (stressCount === 1) {
      mainStage.renderGrid(1, 1, now, curAim);
    } else if (stressStage) {
      const cols = stressCount === 2 ? 2 : countCols(stressCount);
      const rows = stressCount === 2 ? 1 : countRows(stressCount);
      stressStage.renderGrid(cols, rows, now, (i) => {
        if (!$('autoTurnCk').checked) return curAim;
        const phase = i * 0.55;
        return {
          X: Math.sin(now * 0.0014 + phase) * 0.85,
          Y: Math.sin(now * 0.0009 + phase) * 0.4,
          U: Math.sin(now * 0.0014 + phase) * 0.85,
          V: Math.sin(now * 0.0009 + phase) * 0.4,
        };
      });
    }

    renderTimeAcc += performance.now() - t0;
    frames++;

    if (now - lastSample >= 500) {
      const elapsed = now - lastSample;
      const fps = Math.round((frames * 1000) / elapsed);
      const avgMs = renderTimeAcc / Math.max(1, frames);

      const fpsEl = $('fpsVal');
      fpsEl.textContent = `${fps} FPS`;
      fpsEl.className = 'k-val ' + (fps >= 52 ? 'ok' : fps >= 35 ? 'warn' : 'bad');
      $('frameMsVal').textContent = `${avgMs.toFixed(2)} ms JS/frame`;

      const ws = activeStage?.getStats();
      if (ws) {
        $('vramVal').textContent = fmtMB(ws.totalVramBytes);
        $('cacheGlobalVal').textContent = `GPU: ${ws.texCount} texturas · 1 ctx`;
      }

      frames = 0;
      renderTimeAcc = 0;
      lastSample = now;
    }
    requestAnimationFrame(tick);
  }
  const countCols = (n) => (n === 4 ? 2 : 4);
  const countRows = (n) => (n === 4 ? 2 : 3);
  requestAnimationFrame(tick);
}

boot().catch((err) => {
  console.error(err);
  $('footerInfo').textContent = `Erro ao iniciar Lab WebGL: ${err.message}`;
});
