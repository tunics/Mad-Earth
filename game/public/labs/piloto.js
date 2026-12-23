import { materialControls } from './pilot-materials.js';
import { createLibrary } from './pilot-library.js';
import { slots as SLOT_DEFS } from './pilot-library-model.js';
import {
  createPortrait,
  palette,
  layers,
  effects,
  reacts,
  presets,
  catalog,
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

for (const [id, [name, c]] of Object.entries(palette)) {
  if (id === 'gear') continue;
  defaults[id] = c;
  $('colors').insertAdjacentHTML('beforeend', `<label><input type="color" value="${c}" id="${id}">${name}</label>`);
}

slider('ink', 'power', 'Intensidade da luz', 0, 100, 95);
slider('ink', 'density', 'Hachuras', 0, 100, 76);
slider('ink', 'contrast', 'Sombras', 0, 140, 100);
slider('ink', 'gloss', 'Brilho', 0, 140, 90);

for (const [key, title] of Object.entries(layers)) check('layers', key, title);
check('bind', 'bindFx', 'Vincular à expressão');
for (const [k, name] of Object.entries(effects)) check('fx', k, name, false);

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

const tabs = ['Builder', 'Pose', 'Inspect', 'Library'];
const samples = [];
function setTab(which) {
  for (const key of tabs) {
    const active = key === which;
    $('tab' + key).classList.toggle('on', active);
    $('tab' + key).setAttribute('aria-pressed', active);
    $('panel' + key).classList.toggle('active', active);
    $('tools' + key)?.classList.toggle('active', active);
  }
  document.body.classList.toggle('library-mode', which === 'Library');
  if (which === 'Library') openLibrary();
  if (which !== 'Inspect') clearSamples();
  else refresh();
}
for (const key of tabs) $('tab' + key).onclick = () => setTab(key);

function clearSamples() {
  for (const instance of samples) instance.destroy();
  samples.length = 0;
  $('sheet').replaceChildren();
}

function syncSamples(options) {
  if (!$('toolsInspect').classList.contains('active')) return;
  Object.entries(presets).forEach(([name, pose], i) => {
    if (!samples[i]) {
      const button = document.createElement('button');
      const host = document.createElement('div');
      button.append(host, name);
      button.onclick = () => expression(i);
      $('sheet').append(button);
      samples.push(createPortrait(host, { dna: portrait.getDNA() }));
    }
    const active = activeExpr === i;
    $('sheet').children[i].classList.toggle('on', active);
    $('sheet').children[i].setAttribute('aria-pressed', active);
    samples[i].configure({ ...options, ...pose, blink: false, idle: false, shake: false,
      sweat: false, ash: false, vein: ck('bindFx') && Boolean(reacts[name]?.includes('vein')) });
    samples[i].render(0);
  });
}

function previewSize(width) {
  for (const button of $('sizes').children) {
    const on = Number(button.dataset.size) === width;
    button.classList.toggle('on', on);
    button.setAttribute('aria-pressed', on);
  }
  $('racePreview').firstElementChild.style.width = width + 'px';
}
for (const button of $('sizes').children) button.onclick = () => previewSize(Number(button.dataset.size));

// ==================== MONTADOR DE PEÇAS & DNA ====================
function applyPart(slot, id) {
  $('charPreset').value = '__custom__';
  delete currentDNA.materials[slot];
  currentDNA.parts[slot] = id;
  applyDNA(currentDNA, false);
}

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
  sel.addEventListener('change', () => applyPart(slotKey, sel.value));
  row.append(span, sel);
  $('slotList').append(row);
}


let activeGender = 'M';
let currentDNA = parseDNA(characterPresets[0].dna);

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
const portrait = createPortrait($('artwork'), { dna: currentDNA });
let scale = 1;

function syncMiniUse() {
  clearSamples();
  $('mini').innerHTML = `<svg viewBox="0 0 1080 1440"><use href="#${portrait.rootId}" width="1080" height="1440"/></svg>`;
  $('racePreview').innerHTML = $('mini').innerHTML;
  previewSize(Number($('sizes').querySelector('.on').dataset.size));
}
syncMiniUse();

function syncBuilderUI(dna) {
  materialControls(dna, (slot,key,id) => {
    currentDNA.materials[slot][key] = id;
    $('charPreset').value = '__custom__';
    applyDNA(currentDNA, false);
  });
  setGenderUI(dna.gender || 'U');
  $('seedInput').value = dna.seed || 1;
  $('pilotNameInput').value = dna.name || 'PILOTO';
  $('pilotOriginInput').value = dna.origin || '00 / Terra';
  $('cardName').textContent = dna.name || 'PILOTO';
  $('cardOrigin').textContent = dna.origin || '00 / Terra';
  for (const [slotKey] of SLOT_DEFS) {
    $(`slot_${slotKey}`).value = dna.parts[slotKey];
  }
  $('lipEnabled').checked = Boolean(dna.colors.lip);
  if (dna.colors.lip) $('lipColor').value = dna.colors.lip;
  for (const k in palette) {
    if ($(k) && dna.colors[k]) $(k).value = dna.colors[k];
  }
}

function applyDNA(dna, syncColors = true) {
  currentDNA = parseDNA(dna);
  if (!syncColors) {
    for (const k in palette) if ($(k)) currentDNA.colors[k] = $(k).value;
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
  const json = serializeDNA({ ...portrait.getDNA(), name: currentDNA.name, origin: currentDNA.origin, gender: currentDNA.gender });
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

let activeExpr = 0;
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
  const options = {
    ...Object.values(presets)[activeExpr],
    side: $('side').selectedIndex,
  };
  for (const k in defaults) options[k] = typeof defaults[k] === 'boolean' ? ck(k) : $(k).value;
  portrait.configure(options);
  syncSamples(options);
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
  if (gridOpen) {
    if (e.key === 'Escape') closeGridMode();
    return;
  }
  if (e.target.matches('input,select,textarea') || document.querySelector('dialog[open]')) return;
  if (e.key === 'Home') center();
  if (!e.key.startsWith('Arrow')) return;
  e.preventDefault();
  $('auto').checked = false;
  aim(X + 0.1 * ((e.key === 'ArrowRight') - (e.key === 'ArrowLeft')), Y + 0.1 * ((e.key === 'ArrowDown') - (e.key === 'ArrowUp')));
};

function zoom(z) {
  scale = z;
  $('artwork').style.transform = `scale(${z})`;
  $('zoom').textContent = `${z}×`;
}
$('zoom').onclick = () => zoom(scale === 1 ? 1.5 : scale === 1.5 ? 2 : 1);

$('all').onclick = () => {
  for (const k in layers) $(k).checked = true;
  refresh();
};

$('reset').onclick = () => {
  for (const [k, v] of Object.entries(defaults)) if ($(k)) $(k)[typeof v === 'boolean' ? 'checked' : 'value'] = v;
  $('spring').checked = false;
  $('side').selectedIndex = 0;
  $('charPreset').value = characterPresets[0].id;
  mode(false);
  zoom(1);
  center();
  applyDNA(characterPresets[0].dna, true);
  if (document.body.classList.contains('library-mode')) openLibrary();
  expression(0);
};

document.addEventListener('input', (e) => {
  if (e.target.closest('#panelBuilder,#panelLibrary,dialog')) return;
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
  const expressions = ['Padrão', 'Furioso', 'Feliz', 'Insano'];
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
    meta.innerHTML = `<div><small>${dna.origin} · ${expressions[i]}</small><br><b>${dna.name}</b></div><button class="small">Editar</button>`;

    card.append(stage, meta);
    $('grid4').append(card);

    const inst = createPortrait(stage, {
      dna,
      ...presets[expressions[i]],
      vein: reacts[expressions[i]]?.includes("vein") ?? false,
      side: i % 2,
      back: i !== 3,
    });
    gridInstances.push(inst);

    meta.querySelector('button').onclick = () => {
      closeGridMode();
      setTab("Builder");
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

  if ($('fitDialog').open) {
    requestAnimationFrame(update);
    return;
  }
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

const openLibrary = createLibrary({
  getParts: () => currentDNA.parts,
  getDNA: () => ({ ...portrait.getDNA(), name: currentDNA.name }),
  applyPart,
  refreshCatalog() {
    for (const [slot,,group] of SLOT_DEFS) {
      $('slot_'+slot).replaceChildren(...catalog[group].map(p => new Option(p.label,p.id)));
    }
    applyDNA(currentDNA,false);
  },
});
$('libEdit').onclick = () => setTab('Builder');

setTab('Builder');
syncBuilderUI(currentDNA);
expression(0);
requestAnimationFrame(update);
