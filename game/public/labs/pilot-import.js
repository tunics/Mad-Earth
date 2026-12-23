import { artCSS } from '../portraits/engine/art-css.js';
import { categories, roleNames, maxSvg, maxZip, validId, decodeFile, readPackage } from './pilot-package.js';
import { validateLayers, classifyDrawing } from './pilot-svg.js';

const $ = id => document.getElementById(id);
const crops = {
  head_base: '0 115 1080 1040', ear_left: '50 440 380 500', ear_right: '650 440 380 500',
  neck: '140 730 800 675', torso: '0 880 1080 560', nose: '300 550 480 320',
  mouth: '260 760 560 340', eyes: '165 420 750 450', brows: '180 355 720 420',
};

// A imagem isolada mantém os IDs e estilos do SVG fora do documento do Lab.
export function draftImage(entry, category) {
  const { drawing:root } = classifyDrawing(entry.svg, category);
  const style = root.ownerDocument.createElementNS(root.namespaceURI, 'style');
  style.textContent = artCSS;
  root.prepend(style);
  const box = crops[entry.pose] || crops[category];
  if (box) root.setAttribute('viewBox', box);
  root.removeAttribute('width');
  root.removeAttribute('height');
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(root)], { type: 'image/svg+xml' }));
  const image = document.createElement('img');
  image.className = 'draft-img';
  if (['eyes', 'brows', 'mouth', 'nose'].includes(category)) image.classList.add('skin');
  image.alt = roleNames[entry.pose];
  image.onload = image.onerror = () => URL.revokeObjectURL(url);
  image.src = url;
  return image;
}

export function draftDetails(item) {
  $('draftDetails').hidden = !item.draft;
  if (!item.draft) return;
  const select = $('draftFile');
  select.replaceChildren(...item.entries.map((entry, i) => new Option(entry.path, i)));
  select.onchange = () => {
    const entry = item.entries[select.selectedIndex];
    $('pieceImage').replaceChildren(draftImage(entry, item.type));
    $('draftLayers').textContent = 'Camadas · ' + entry.layers.join(', ');
    $('draftReview').textContent = [entry.qa, entry.notes, ...item.warnings].filter(Boolean).join(' · ');
  };
  select.onchange();
}

function suggest(stem) {
  const prefix = Object.keys(categories).find(key => stem.startsWith(key + '_'));
  for (const [type, { roles }] of Object.entries(categories)) {
    if (prefix && prefix !== type) continue;
    if (!prefix && type === 'head' && stem !== 'head_base') continue;
    const pose = roles.find(role => stem === role || stem.endsWith('_' + role));
    if (pose) return { type, pose };
  }
  return { type: prefix || 'head' };
}

export function setupImport({ exists, save }) {
  const modal = $('importDialog');
  const fileInput = $('importFile');
  const type = $('importCategory');
  const role = $('importRole');
  const id = $('importId');
  const submit = $('importSave');
  const status = $('importStatus');
  const drop = $('importDrop');
  let source, draft;
  let generation = 0;
  let saving = false;
  for (const [key, category] of Object.entries(categories)) type.add(new Option(category.label, key));

  function message(text, error = false) {
    status.textContent = text;
    status.classList.toggle('error', error);
  }

  function reset() {
    generation++;
    source = draft = null;
    fileInput.value = '';
    $('importBody').hidden = true;
    $('importFiles').replaceChildren();
    submit.disabled = true;
    message('');
  }

  function pickRole(pose) {
    const roles = categories[type.value].roles;
    role.replaceChildren(...roles.map(key => new Option(roleNames[key], key)));
    if (roles.includes(pose)) role.value = pose;
    role.parentElement.hidden = source.zip || roles.length === 1;
  }

  function updateId() {
    submit.disabled = true;
    if (!draft) return;
    if (!validId(id.value)) return message('Use letras minúsculas sem acentos, números e _.', true);
    draft.id = id.value;
    draft.name = id.value.replaceAll('_', ' ');
    draft.label = draft.name + ' ' + draft.id;
    draft.key = 'draft/' + draft.type + '/' + draft.id;
    if (exists(draft.key)) return message('Já existe um rascunho com esse ID na categoria. Escolha outro ID.', true);
    submit.disabled = false;
    message('Validação concluída · ' + draft.entries.length + (draft.entries.length === 1 ? ' SVG' : ' SVGs'));
  }

  function validate() {
    draft = null;
    submit.disabled = true;
    const category = categories[type.value];
    const entries = [];
    const warnings = [...source.warnings];
    if (!source.zip && category.roles.length > 1 && type.value !== 'hair') {
      warnings.push('Peça avulsa. O rascunho contém somente este SVG.');
    }
    const files = $('importFiles');
    files.replaceChildren();
    for (const original of source.entries) {
      const entry = source.zip ? { ...original, native:false } : { ...original, pose: role.value };
      const row = document.createElement('div');
      const name = document.createElement('strong');
      const detail = document.createElement('p');
      name.textContent = entry.path;
      row.append(name, detail);
      files.append(row);
      try {
        const validated = validateLayers(entry, type.value);
        entries.push(validated);
        row.prepend(draftImage(validated, type.value));
        detail.textContent = roleNames[entry.pose] + ' · ' + validated.layers.join(', ');
        if (entry.qa === 'regenerar') warnings.push(entry.path + ' marcado para regeneração.');
      } catch (error) {
        row.classList.add('invalid');
        detail.textContent = error.message;
      }
    }
    $('importWarnings').textContent = warnings.join(' ');
    if (entries.length !== source.entries.length) return message('Corrija os arquivos indicados e selecione novamente.', true);
    draft = { draft: true, type: type.value, slot: category.slot, category: category.label,
      entries, warnings, tags:source.tags, frequency:source.frequency, allowed:source.allowed, sourceId: source.id, createdAt: Date.now() };
    updateId();
  }

  async function read(files) {
    if (saving) return;
    const [file] = files;
    const count = files.length;
    reset();
    if (count !== 1) return message('Escolha um SVG ou um ZIP por vez.', true);
    const token = generation;
    try {
      const zip = /\.zip$/i.test(file.name);
      if (!zip && !/\.svg$/i.test(file.name)) throw new Error('Escolha um arquivo .svg ou .zip.');
      if (file.size > (zip ? maxZip : maxSvg)) throw new Error(zip ? 'O ZIP ultrapassa 10 MB.' : 'O SVG ultrapassa 2 MB.');
      message('Validando arquivos…');
      const bytes = new Uint8Array(await file.arrayBuffer());
      if (token !== generation) return;
      const stem = file.name.slice(0, -4).normalize('NFD').toLowerCase()
        .replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9_]+/g, '_').slice(0, 64);
      const hint = suggest(stem);
      source = zip ? readPackage(bytes) : {
        id: stem, category: hint.type, entries: [{ path: file.name, svg: decodeFile(bytes), qa: 'revisar' }], warnings: [],
      };
      source.zip = zip;
      id.value = source.id;
      type.value = source.category;
      type.disabled = zip;
      pickRole(hint.pose);
      $('importBody').hidden = false;
      validate();
    } catch (error) { message(error.message, true); }
  }

  id.oninput = updateId;
  type.onchange = () => { pickRole(); validate(); };
  role.onchange = validate;
  $('libImport').onclick = () => { reset(); modal.showModal(); };
  $('importChoose').onclick = () => fileInput.click();
  fileInput.onchange = () => read(fileInput.files);
  $('importClose').onclick = () => modal.close();
  modal.oncancel = event => { if (saving) event.preventDefault(); };
  modal.onclose = reset;
  drop.ondragover = event => { event.preventDefault(); drop.classList.add('over'); };
  drop.ondragleave = () => drop.classList.remove('over');
  drop.ondrop = event => {
    event.preventDefault();
    drop.classList.remove('over');
    read(event.dataTransfer.files);
  };
  submit.onclick = async () => {
    if (saving || submit.disabled || !draft) return;
    saving = true;
    for (const el of modal.querySelectorAll('input,select,button')) el.disabled = true;
    try {
      await save(draft);
      modal.close();
    } catch (error) {
      message(error.name === 'ConstraintError' ? 'ID já cadastrado. Escolha outro.' : 'Não foi possível salvar. Confira o espaço disponível no navegador.', true);
    } finally {
      saving = false;
      for (const el of modal.querySelectorAll('input,select,button')) el.disabled = false;
      type.disabled = !!source?.zip;
    }
  };
}
