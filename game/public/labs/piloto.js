import {
  createPortrait,
  palette,
  layers,
  effects,
  reacts,
  presets,
  mouthLabels,
  browPoseLabels,
  presetBrowPose,
  eyePoseLabels,
  presetEyePose,
  catalog,
  getPart,
  characterPresets,
  generatePilotDNA,
  serializeDNA,
  parseDNA,
} from '../portraits/driver.js';

const $ = (id) => document.getElementById(id);
const val = (id) => +$(id).value;
const ck = (id) => $(id).checked;

const defaults = {};
const ranges = {};

function slider(group, id, label, min, max, v) {
  ranges[id] = defaults[id] = v;
  $(group).insertAdjacentHTML(
    'beforeend',
    `<label for="${id}">${label}<output id="${id}V">${v}</output></label><input type="range" id="${id}" min="${min}" max="${max}" value="${v}">`
  );
}

function check(group, id, label, v = true) {
  defaults[id] = v;
  $(group).insertAdjacentHTML(
    'beforeend',
    `<label><input id="${id}" type="checkbox" ${v ? 'checked' : ''}>${label}</label>`
  );
}

// ==================== CONTROLES DE POSE, CORES, LUZ, CAMADAS E FX ====================
slider('motion', 'amp', 'Amplitude', 0, 125, 88);
slider('motion', 'delay', 'Suavização', 0, 100, 42);
check('flags', 'idle', 'Respirar');
check('flags', 'blink', 'Piscar');
check('flags', 'auto', 'Passeio', false);
check('flags', 'sacc', 'Olhar vivo', false);
slider('face', 'b1', 'Sobrancelha E · ângulo', -16, 12, 0);
slider('face', 'b2', 'Sobrancelha D · ângulo', -16, 12, 0);
slider('face', 'h1', 'Altura E', -16, 50, 0);
slider('face', 'h2', 'Altura D', -16, 50, 0);
slider('face', 'open', 'Abertura dos olhos', 0, 160, 100);

for (const [id, [name, c]] of Object.entries(palette)) {
  defaults[id] = c;
  $('colors').insertAdjacentHTML('beforeend', `<label><input type="color" value="${c}" id="${id}">${name}</label>`);
}

slider('ink', 'power', 'Intensidade da luz', 0, 100, 95);
slider('ink', 'density', 'Hachuras', 0, 100, 76);
slider('ink', 'contrast', 'Sombras', 0, 140, 100);
slider('ink', 'gloss', 'Brilho', 0, 140, 90);

for (const [key, title] of Object.entries(layers)) check('layers', key, title);
check('bind', 'bindFx', 'Vincular à expressão');
check('mustache', 'joint', 'Bigode articulado');
check('mustache', 'visible', 'Exibir');
for (const [k, name] of Object.entries(effects)) check('fx', k, name, false);
for (const lbl of mouthLabels) {
  const opt = document.createElement('option');
  opt.textContent = lbl;
  $('mouth').append(opt);
}
for (const lbl of browPoseLabels) {
  const opt = document.createElement('option');
  opt.textContent = lbl;
  $('browPose').append(opt);
}
for (const lbl of eyePoseLabels) {
  const opt = document.createElement('option');
  opt.textContent = lbl;
  $('eyePose').append(opt);
}

slider('food', 'nutrition', 'Reserva alimentar', 0, 100, 100);
for (const [label, value] of [
  ['Zerada', 0],
  ['Metade', 50],
  ['Cheia', 100],
]) {
  const b = document.createElement('button');
  b.textContent = label;
  b.onclick = () => {
    $('nutrition').value = value;
    refresh();
  };
  $('diets').append(b);
}

const lights = { Paris: '#ff28b6', Atacama: '#ff8624', Garagem: '#38eaff', Mercado: '#b0ff43' };
for (const [name, c] of Object.entries(lights)) {
  const b = document.createElement('button');
  b.textContent = '● ' + name;
  b.style.color = c;
  b.onclick = () => {
    $('rim').value = c;
    refresh();
  };
  $('light').append(b);
}

// ==================== ABAS DA COLUNA ESQUERDA ====================
function setTab(which) {
  const isBuilder = which === 'builder';
  $('tabBuilder').classList.toggle('on', isBuilder);
  $('tabPose').classList.toggle('on', !isBuilder);
  $('panelBuilder').classList.toggle('active', isBuilder);
  $('panelPose').classList.toggle('active', !isBuilder);
}
$('tabBuilder').onclick = () => setTab('builder');
$('tabPose').onclick = () => setTab('pose');

// ==================== MONTADOR DE PEÇAS & DNA ====================
const SLOT_DEFS = [
  ['face', 'Rosto', 'faces'],
  ['hair', 'Cabelo', 'hair'],
  ['eyes', 'Olhos', 'eyes'],
  ['brows', 'Sobrancelhas', 'brows'],
  ['nose', 'Nariz', 'noses'],
  ['mouth', 'Boca (estilo)', 'mouths'],
  ['facialHair', 'Barba / Bigode', 'facialHair'],
  ['headgear', 'Headgear', 'headgear'],
  ['neck', 'Pescoço', 'necks'],
  ['suit', 'Uniforme / Tronco', 'suits'],
];

for (const preset of characterPresets) {
  const opt = document.createElement('option');
  opt.value = preset.id;
  opt.textContent = preset.label;
  $('charPreset').append(opt);
}
const customOpt = document.createElement('option');
customOpt.value = '__custom__';
customOpt.textContent = 'Personalizado / Seed';
$('charPreset').append(customOpt);

for (const [slotKey, label, catKey] of SLOT_DEFS) {
  const row = document.createElement('div');
  row.className = 'row';
  const span = document.createElement('span');
  span.textContent = label;
  const sel = document.createElement('select');
  sel.id = `slot_${slotKey}`;
  for (const item of catalog[catKey]) {
    const opt = document.createElement('option');
    opt.value = item.id;
    opt.textContent = item.label;
    sel.append(opt);
  }
  sel.addEventListener('change', () => {
    $('charPreset').value = '__custom__';
    currentDNA.parts[slotKey] = sel.value;
    if (slotKey === 'brows' && getPart('brows', sel.value)?.hasPoses) {
      ['b1', 'b2', 'h1', 'h2'].forEach((id) => ($(id).value = 0));
    }
    if (slotKey === 'eyes' && getPart('eyes', sel.value)?.hasPoses) {
      $('open').value = 100;
    }
    applyDNA(currentDNA, false);
  });
  row.append(span, sel);
  $('slotList').append(row);
}

for (const m of catalog.marks) {
  $('marksGrid').insertAdjacentHTML(
    'beforeend',
    `<label><input type="checkbox" id="mark_${m.key}">${m.label}</label>`
  );
  $(`mark_${m.key}`).addEventListener('change', () => {
    $('charPreset').value = '__custom__';
    currentDNA.marks[m.key] = ck(`mark_${m.key}`);
    applyDNA(currentDNA, false);
  });
}

let activeGender = 'M';
let currentDNA = structuredClone(characterPresets[0].dna);

function setGenderUI(g) {
  activeGender = g;
  [...$('genderBar').children].forEach((b) => b.classList.toggle('on', b.dataset.gender === g));
}
[...$('genderBar').children].forEach((b) => {
  b.onclick = () => {
    setGenderUI(b.dataset.gender);
    currentDNA.gender = activeGender;
  };
});

// ==================== INSTÂNCIA PRINCIPAL 2.4D ====================
const portrait = createPortrait($('stage'), { dna: currentDNA });
let scale = 1;

function syncMiniUse() {
  $('mini').innerHTML = `<svg viewBox="0 0 1080 1440"><use href="#${portrait.rootId}" width="1080" height="1440"/></svg>`;
}
syncMiniUse();

function syncBuilderUI(dna) {
  setGenderUI(dna.gender || 'U');
  $('seedInput').value = dna.seed || 1;
  $('pilotNameInput').value = dna.name || 'PILOTO';
  $('pilotOriginInput').value = dna.origin || '00 / Terra';
  $('cardName').textContent = dna.name || 'PILOTO';
  $('cardOrigin').textContent = dna.origin || '00 / Terra';
  for (const [slotKey] of SLOT_DEFS) {
    $(`slot_${slotKey}`).value = dna.parts[slotKey];
  }
  for (const m of catalog.marks) {
    $(`mark_${m.key}`).checked = Boolean(dna.marks[m.key]);
  }
  $('lipEnabled').checked = Boolean(dna.colors.lip);
  if (dna.colors.lip) $('lipColor').value = dna.colors.lip;
  for (const k in palette) {
    if (dna.colors[k]) $(k).value = dna.colors[k];
  }
}

function applyDNA(dna, syncColors = true) {
  currentDNA = structuredClone(dna);
  if (!syncColors) {
    for (const k in palette) currentDNA.colors[k] = $(k).value;
    currentDNA.colors.lip = ck('lipEnabled') ? $('lipColor').value : '';
  }
  syncBuilderUI(currentDNA);
  portrait.rebuild(currentDNA, syncColors);
  syncMiniUse();
  zoom(scale);
  refresh();
}

$('charPreset').onchange = () => {
  const found = characterPresets.find((p) => p.id === $('charPreset').value);
  if (found) applyDNA(found.dna, true);
};

$('rollBtn').onclick = () => {
  const nextSeed = Math.floor(Math.random() * 99999) + 1;
  $('seedInput').value = nextSeed;
  $('charPreset').value = '__custom__';
  applyDNA(generatePilotDNA(nextSeed, { gender: activeGender }), true);
};

$('seedInput').onchange = () => {
  $('charPreset').value = '__custom__';
  applyDNA(generatePilotDNA(val('seedInput'), { gender: activeGender }), true);
};

$('pilotNameInput').oninput = () => {
  currentDNA.name = $('pilotNameInput').value || 'PILOTO';
  $('cardName').textContent = currentDNA.name;
};
$('pilotOriginInput').oninput = () => {
  currentDNA.origin = $('pilotOriginInput').value || '';
  $('cardOrigin').textContent = currentDNA.origin;
};

$('lipEnabled').onchange = () => {
  $('charPreset').value = '__custom__';
  currentDNA.colors.lip = ck('lipEnabled') ? $('lipColor').value : '';
  applyDNA(currentDNA, false);
};
$('lipColor').oninput = () => {
  $('lipEnabled').checked = true;
  $('charPreset').value = '__custom__';
  currentDNA.colors.lip = $('lipColor').value;
  applyDNA(currentDNA, false);
};

function toast(msg) {
  $('dnaToast').textContent = msg;
  setTimeout(() => {
    if ($('dnaToast').textContent === msg) $('dnaToast').textContent = '';
  }, 2600);
}

$('copyDna').onclick = async () => {
  const json = serializeDNA(portrait.getDNA());
  try {
    await navigator.clipboard.writeText(json);
    toast('DNA copiado para a área de transferência!');
  } catch {
    prompt('Copie o DNA JSON:', json);
  }
};

$('pasteDna').onclick = () => {
  const raw = prompt('Cole o JSON de DNA do piloto:');
  if (!raw) return;
  try {
    const parsed = parseDNA(raw);
    $('charPreset').value = '__custom__';
    applyDNA(parsed, true);
    toast('DNA importado com sucesso!');
  } catch {
    toast('JSON inválido.');
  }
};

// ==================== EXPRESSÕES, FX E POSE ====================
function setFx(list = []) {
  for (const k in effects) $(k).checked = list.includes(k);
}
$('clearFx').onclick = () => {
  setFx();
  refresh();
};
$('fx').addEventListener('input', (e) => {
  if (e.target.checked && ['pin', 'dilate'].includes(e.target.id)) {
    $(e.target.id === 'pin' ? 'dilate' : 'pin').checked = false;
  }
});

let activeExpr = 4;
$('bindFx').oninput = () => {
  if (ck('bindFx')) setFx(reacts[Object.keys(presets)[activeExpr]]);
};

function selectIn(group, n) {
  [...$(group).children].forEach((b, i) => b.classList.toggle('on', i === n));
}

function expression(i) {
  activeExpr = i;
  const presetName = Object.keys(presets)[i];
  if (ck('bindFx')) setFx(reacts[presetName]);
  const vals = Object.values(presets)[i];
  $('mouth').selectedIndex = vals[0];
  const activeBrowPart = getPart('brows', currentDNA.parts.brows);
  const activeEyePart = getPart('eyes', currentDNA.parts.eyes);
  const bp = presetBrowPose[presetName] ?? 0;
  const ep = presetEyePose[presetName] ?? 0;
  $('browPose').selectedIndex = bp;
  $('eyePose').selectedIndex = ep;

  if (activeBrowPart?.hasPoses) {
    ['b1', 'b2', 'h1', 'h2'].forEach((id) => ($(id).value = 0));
  } else {
    ['b1', 'b2', 'h1', 'h2'].forEach((id, j) => ($(id).value = vals[j + 1]));
  }
  // Quando os olhos já têm as 8 expressões vetoriais desenhadas, mantém abertura 100% (sem esticar artificialmente!)
  $('open').value = activeEyePart?.hasPoses ? 100 : vals[5];
  selectIn('presets', i);
  refresh();
}

Object.keys(presets).forEach((p, i) => {
  const b = document.createElement('button');
  b.textContent = p;
  b.onclick = () => expression(i);
  $('presets').append(b);
});

let X = 0;
let Y = 0;
let U = 0;
let V = 0;
let only = false;
let drag = null;
let time = 0;
let prev = 0;

function refresh() {
  for (const k in ranges) $(`${k}V`).textContent = val(k);
  const n = val('nutrition');
  $('nutritionV').textContent = `${n}%`;
  $('condition').textContent = n <= 15 ? 'Chassi de grilo' : n < 40 ? 'Faminto' : n < 75 ? 'Com fome' : 'Alimentado';
  selectIn('diets', [0, 50, 100].indexOf(n));
  const options = {
    mouth: $('mouth').selectedIndex,
    browPose: $('browPose').selectedIndex,
    eyePose: $('eyePose').selectedIndex,
    side: $('side').selectedIndex,
  };
  for (const k in defaults) options[k] = typeof defaults[k] === 'boolean' ? ck(k) : $(k).value;
  portrait.configure(options);
}

function aim(x, y) {
  const q = Math.max(1, Math.hypot(x, y));
  X = x / q;
  Y = y / q;
  if (!only) {
    U = X;
    V = Y;
  }
}

function mode(v) {
  only = v;
  $('head').classList.toggle('on', !v);
  $('eyes').classList.toggle('on', v);
}
$('head').onclick = () => {
  mode(false);
  aim(X, Y);
};
$('eyes').onclick = () => mode(true);

function center() {
  $('auto').checked = false;
  X = Y = U = V = 0;
}
$('home').onclick = center;

for (const el of [$('pad'), $('stage')]) {
  function move(e) {
    if (drag !== e.pointerId) return;
    const b = el.getBoundingClientRect();
    aim(((e.clientX - b.left) / b.width - 0.5) * 2.5, ((e.clientY - b.top) / b.height - 0.5) * 2.5);
  }
  el.onpointerdown = (e) => {
    if (drag !== null) return;
    drag = e.pointerId;
    el.setPointerCapture(drag);
    $('auto').checked = false;
    move(e);
  };
  el.onpointermove = move;
  el.onlostpointercapture = (e) => {
    if (e.pointerId === drag) {
      drag = null;
      if (ck('spring')) aim(0, 0);
    }
  };
}

window.onkeydown = (e) => {
  if (e.target.matches('input,select')) return;
  if (e.key === 'Home') center();
  if (!e.key.startsWith('Arrow')) return;
  e.preventDefault();
  $('auto').checked = false;
  aim(X + 0.1 * ((e.key === 'ArrowRight') - (e.key === 'ArrowLeft')), Y + 0.1 * ((e.key === 'ArrowDown') - (e.key === 'ArrowUp')));
};

function zoom(z) {
  scale = z;
  if (portrait.svg) portrait.svg.style.transform = `scale(${z})`;
  $('zoom').textContent = `${z}×`;
}
$('zoom').onclick = () => zoom(scale === 1 ? 1.5 : scale === 1.5 ? 2 : 1);

$('all').onclick = () => {
  for (const k in layers) $(k).checked = true;
  refresh();
};

$('reset').onclick = () => {
  for (const [k, v] of Object.entries(defaults)) $(k)[typeof v === 'boolean' ? 'checked' : 'value'] = v;
  $('spring').checked = false;
  $('side').selectedIndex = 0;
  $('charPreset').value = characterPresets[0].id;
  mode(false);
  zoom(1);
  center();
  applyDNA(characterPresets[0].dna, true);
  expression(4);
};

document.addEventListener('input', (e) => {
  if (e.target.closest('#panelBuilder')) return;
  if (e.target.closest('#face,#mouth,#browPose,#eyePose')) selectIn('presets', -1);
  refresh();
});

$('save').onclick = () => {
  const a = document.createElement('a');
  const slug = (currentDNA.name || 'piloto').toLowerCase().replace(/[^a-z0-9]+/g, '_');
  a.href = URL.createObjectURL(new Blob([portrait.exportSVG()], { type: 'image/svg+xml;charset=utf-8' }));
  a.download = `${slug}.svg`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
};

// ==================== GRADE 4x (TESTE MULTI-INSTÂNCIA) ====================
let gridInstances = [];
let gridOpen = false;
let gridPointer = { x: 0, y: 0 };

function destroyGrid() {
  gridInstances.forEach((inst) => inst.destroy());
  gridInstances = [];
  $('grid4').innerHTML = '';
}

function populateGrid(useMarcoBase = false) {
  destroyGrid();
  const trackRims = ['#ff28b6', '#ff8624', '#38eaff', '#b0ff43'];
  const exprIndices = [4, 7, 11, 0];
  const nutritions = [100, 70, 45, 10];
  const genders = ['M', 'F', 'F', 'M'];

  for (let i = 0; i < 4; i++) {
    const dna = useMarcoBase && i === 0
      ? structuredClone(characterPresets[0].dna)
      : generatePilotDNA(Math.floor(Math.random() * 99999) + 1, { gender: genders[i] });
    dna.colors.rim = trackRims[i];

    const card = document.createElement('div');
    card.className = 'grid-card';
    const stage = document.createElement('div');
    stage.className = 'grid-stage';
    const meta = document.createElement('div');
    meta.className = 'grid-meta';
    meta.innerHTML = `<div><small>${dna.origin} · Nutrição ${nutritions[i]}%</small><br><b>${dna.name}</b></div><button class="small">Editar</button>`;

    card.append(stage, meta);
    $('grid4').append(card);

    const exprName = Object.keys(presets)[exprIndices[i]];
    const exprVals = Object.values(presets)[exprIndices[i]];
    const hasBrowPoses = Boolean(getPart('brows', dna.parts.brows)?.hasPoses);
    const hasEyePoses = Boolean(getPart('eyes', dna.parts.eyes)?.hasPoses);
    const inst = createPortrait(stage, {
      dna,
      mouth: exprVals[0],
      browPose: presetBrowPose[exprName] ?? 0,
      eyePose: presetEyePose[exprName] ?? 0,
      b1: hasBrowPoses ? 0 : exprVals[1],
      b2: hasBrowPoses ? 0 : exprVals[2],
      h1: hasBrowPoses ? 0 : exprVals[3],
      h2: hasBrowPoses ? 0 : exprVals[4],
      open: hasEyePoses ? 100 : exprVals[5],
      nutrition: nutritions[i],
      side: i % 2,
      back: i !== 3,
      sweat: i === 3,
      vein: i === 1,
    });
    gridInstances.push(inst);

    meta.querySelector('button').onclick = () => {
      closeGridMode();
      $('charPreset').value = '__custom__';
      applyDNA(dna, true);
    };
  }
}

function openGridMode() {
  gridOpen = true;
  document.body.classList.add('grid-mode');
  $('gridModal').classList.add('open');
  $('toggleGrid').classList.add('on');
  populateGrid(true);
}

function closeGridMode() {
  gridOpen = false;
  document.body.classList.remove('grid-mode');
  $('gridModal').classList.remove('open');
  $('toggleGrid').classList.remove('on');
  destroyGrid();
}

$('toggleGrid').onclick = () => (gridOpen ? closeGridMode() : openGridMode());
$('closeGrid').onclick = closeGridMode;
$('rerollGrid').onclick = () => populateGrid(false);

window.addEventListener('pointermove', (e) => {
  if (!gridOpen) return;
  gridPointer.x = (e.clientX / window.innerWidth - 0.5) * 1.8;
  gridPointer.y = (e.clientY / window.innerHeight - 0.5) * 1.8;
});

// ==================== LOOP PRINCIPAL ====================
function update(ms) {
  const dt = Math.min(60, ms - prev);
  prev = ms;
  time += dt / 1000;

  if (gridOpen) {
    gridInstances.forEach((inst, idx) => {
      const gx = Math.max(-1, Math.min(1, gridPointer.x + Math.sin(time * 0.9 + idx) * 0.12));
      const gy = Math.max(-1, Math.min(1, gridPointer.y + Math.cos(time * 1.1 + idx) * 0.1));
      inst.render(ms, { X: gx, Y: gy, U: gx, V: gy });
    });
  } else {
    if (ck('auto')) aim(0.94 * Math.sin(time * 1.31), 0.65 * Math.cos(time * 1.78));
    $('knob').style.left = `${50 + X * 40}%`;
    $('knob').style.top = `${50 + Y * 40}%`;
    $('xy').textContent = `${X.toFixed(2)} / ${(-Y).toFixed(2)}`;
    portrait.render(ms, { X, Y, U, V });
  }
  requestAnimationFrame(update);
}

syncBuilderUI(currentDNA);
expression(4);
requestAnimationFrame(update);
