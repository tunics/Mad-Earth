import { createPortrait, presets } from '../portraits/driver.js';
import { roleNames } from './pilot-package.js';
import { anchors, limits, fitNumber, readFit, poseFor } from './pilot-fit.js';
import { prepareArt, mountDraft } from './pilot-fit-render.js';

const $ = id => document.getElementById(id);
const expressions = Object.entries(presets);
const noChanges = 'Ajustes locais · SVG original preservado';

function toggle(element, active) {
  element.classList.toggle('on', active);
  element.setAttribute('aria-pressed', active);
}

export function setupBench({ getDNA, save }) {
  const modal = $('fitDialog');
  const host = $('fitArt');
  const stage = $('fitFrame');
  const file = $('fitFile');
  const status = $('fitStatus');
  const undo = [];
  const controls = {};
  let item, dna, art, fit, saved, instance, updateFit;
  let selected, expression, splitBrows, original, turn, auto, zoom;
  let drag, frame, saving, dirty;
  let aim = { X: 0, Y: 0 };

  function setStatus(message) {
    dirty = JSON.stringify(fit) !== saved;
    status.classList.toggle('changed', dirty);
    status.textContent = message || (dirty ? 'Ajustes pendentes neste rascunho' : noChanges);
    $('fitSave').disabled = !dirty || saving;
    $('fitUndo').disabled = !undo.length || saving;
  }

  function syncControls() {
    for (const [key, { range, number }] of Object.entries(controls)) {
      range.value = number.value = fit[selected][key];
    }
    file.value = selected;
    setStatus();
  }

  function zoomView() {
    const entry = item.entries.find(e => e.pose === selected);
    const [x, y] = entry.anchor ?? anchors[selected] ?? anchors[item.type];
    host.style.transformOrigin = (100 * x / 1080) + '% ' + (100 * y / 1440) + '%';
    host.style.transform = 'scale(' + zoom + ')';
    $('fitZoom').textContent = zoom + '×';
  }

  function draw() {
    instance?.destroy();
    const [, pose] = expressions[expression];
    instance = createPortrait(host, { dna, ...pose, blink: false, idle: false, delay: 0 });
    updateFit = original ? null : mountDraft(instance, item, art, selected, pose, fit, splitBrows);
    instance.configure({ blink: auto && selected !== 'blink', idle: auto });
    instance.render(0, aim);
    instance.configure({ delay: 42 });
    zoomView();
    Array.from($('fitExpressions').children).forEach((b, i) => toggle(b, expression === i));
    $('fitTag').textContent = original ? 'Piloto original' : 'Rascunho';
    $('fitTag').classList.toggle('original', original);
    $('fitCompare').textContent = original ? 'Ver ajuste' : 'Ver original';
    toggle($('fitCompare'), original);
    syncControls();
    mode(turn);
  }

  function hint() {
    const action = auto ? 'Giro automático ativo. Arraste o rosto para assumir o controle.'
      : turn || original ? 'Arraste para testar o giro da cabeça.'
      : 'Arraste para mover a peça. X e Y usam a escala do SVG.';
    $('fitHint').textContent = splitBrows && !original
      ? 'Você ajusta a esquerda. Para mudar a direita, selecione Furioso.'
      : action;
  }

  function remember() {
    const before = { selected, values: { ...fit[selected] } };
    if (JSON.stringify(undo.at(-1)) !== JSON.stringify(before)) undo.push(before);
    if (undo.length > 80) undo.shift();
  }

  function edit(values) {
    if (original) {
      original = false;
      draw();
    }
    for (const [key, value] of Object.entries(values)) fit[selected][key] = fitNumber(key, value);
    updateFit();
    syncControls();
  }

  for (const [key, title] of Object.entries({ x: 'Posição X', y: 'Posição Y', scale: 'Escala %' })) {
    const row = document.createElement('div');
    row.className = 'fit-range';
    const label = document.createElement('label');
    label.textContent = title;
    const range = document.createElement('input');
    const number = document.createElement('input');
    range.type = 'range';
    number.type = 'number';
    label.htmlFor = range.id = 'fit-' + key;
    for (const input of [range, number]) {
      [input.min, input.max] = limits[key];
      input.step = 1;
      input.setAttribute('aria-label', title);
    }
    let sliding = false;
    range.oninput = () => {
      if (!sliding) remember();
      sliding = true;
      edit({ [key]: range.value });
    };
    range.onchange = range.onblur = () => { sliding = false; };
    number.onchange = () => {
      if (number.value === '') return syncControls();
      remember();
      edit({ [key]: number.value });
    };
    number.onkeydown = e => { if (e.key === 'Enter') number.blur(); };
    row.append(label, range, number);
    $('fitRanges').append(row);
    controls[key] = { range, number };
  }

  function selectFile(pose) {
    selected = pose;
    splitBrows = false;
    if (['mouth', 'eyes', 'brows'].includes(item.type)) {
      const index = expressions.findIndex(([, state]) => poseFor(item.type, state, item.entries, null) === selected);
      expression = Math.max(0, index);
    }
  }

  file.onchange = () => {
    selectFile(file.value);
    draw();
  };

  expressions.forEach(([name, pose], i) => {
    const b = document.createElement('button');
    b.textContent = name;
    b.onclick = () => {
      expression = i;
      selected = poseFor(item.type, pose, item.entries, selected);
      splitBrows = item.type === 'brows' && poseFor('brows', pose, item.entries, selected, true) !== selected;
      draw();
    };
    $('fitExpressions').append(b);
  });

  $('fitZoom').onclick = () => {
    zoom = zoom === 1 ? 1.5 : zoom === 1.5 ? 2 : 1;
    zoomView();
  };
  $('fitCompare').onclick = () => { original = !original; draw(); };
  $('fitReset').onclick = () => { remember(); edit({ x: 0, y: 0, scale: 100 }); };
  $('fitUndo').onclick = () => {
    const previous = undo.pop();
    if (!previous) return;
    fit[previous.selected] = previous.values;
    if (previous.selected !== selected) selectFile(previous.selected);
    original = false;
    draw();
  };

  function mode(rotate) {
    turn = rotate;
    stage.classList.toggle('turn', turn || original);
    toggle($('fitTurn'), turn || original);
    toggle($('fitMove'), !turn && !original);
    hint();
  }
  function motion(on) {
    auto = on;
    toggle($('fitAuto'), auto);
    instance.configure({ idle: auto, blink: auto && selected !== 'blink' });
    hint();
  }

  $('fitMove').onclick = () => {
    mode(false);
    motion(false);
    if (original) { original = false; draw(); }
  };
  $('fitTurn').onclick = () => { mode(true); motion(false); };
  $('fitCenter').onclick = () => {
    aim = { X: 0, Y: 0 };
    motion(false);
  };
  $('fitAuto').onclick = () => {
    mode(true);
    motion(!auto);
  };

  stage.onpointerdown = e => {
    if (drag || e.button !== 0 || e.target.closest('button') || saving) return;
    motion(false);
    const rotate = turn || original;
    stage.setPointerCapture(e.pointerId);
    const local = host.querySelector('[data-fit="' + selected + '"]')?.parentElement;
    const matrix = (local || instance.svg).getScreenCTM().inverse();
    drag = { id: e.pointerId, rotate, x: e.clientX, y: e.clientY, start: { ...fit[selected] }, matrix };
    if (rotate) stage.onpointermove(e);
  };
  stage.onpointermove = e => {
    if (!drag || drag.id !== e.pointerId) return;
    if (drag.rotate) {
      const box = stage.getBoundingClientRect();
      aim = { X: 2.4 * ((e.clientX - box.left) / box.width - 0.5),
        Y: 2.4 * ((e.clientY - box.top) / box.height - 0.5) };
    } else {
      const delta = new DOMPoint(e.clientX - drag.x, e.clientY - drag.y, 0, 0).matrixTransform(drag.matrix);
      if (!drag.moved) {
        if (Math.abs(delta.x) < .5 && Math.abs(delta.y) < .5) return;
        remember();
        drag.moved = true;
      }
      edit({ x: drag.start.x + delta.x, y: drag.start.y + delta.y });
    }
  };
  stage.onlostpointercapture = () => { drag = null; };

  function animate(ms) {
    if (!modal.open) return;
    if (auto) aim = { X: Math.sin(ms * 0.00145), Y: 0.82 * Math.sin(ms * 0.0021) };
    instance.render(ms, aim);
    frame = requestAnimationFrame(animate);
  }

  $('fitSave').onclick = async () => {
    if (saving || !dirty) return;
    saving = true;
    const snapshot = structuredClone(fit);
    setStatus('Salvando…');
    try {
      await save(item, snapshot);
      saved = JSON.stringify(snapshot);
      setStatus(JSON.stringify(fit) === saved ? 'Encaixe salvo neste navegador.' : '');
    } catch (error) {
      setStatus(error.name === 'AbortError'
        ? 'Rascunho alterado em outra aba. Recarregue antes de salvar.'
        : 'Falha ao salvar. Confira o espaço disponível.');
    } finally {
      saving = false;
      $('fitSave').disabled = !dirty;
      $('fitUndo').disabled = !undo.length;
    }
  };

  function close() {
    if (saving || (dirty && !confirm('Descartar os ajustes que ainda não foram salvos?'))) return;
    modal.close();
  }
  $('fitClose').onclick = close;
  modal.oncancel = event => { event.preventDefault(); close(); };
  modal.onclose = () => {
    cancelAnimationFrame(frame);
    instance?.destroy();
    instance = art = item = updateFit = drag = null;
    undo.length = 0;
  };

  return function open(draft, index = 0) {
    item = draft;
    dna = getDNA();
    art = prepareArt(item);
    fit = readFit(item);
    saved = JSON.stringify(fit);
    auto = original = saving = false;
    expression = 0;
    zoom = 1;
    aim = { X: 0, Y: 0 };
    file.replaceChildren(...item.entries.map(e => new Option(roleNames[e.pose] + ' · ' + e.path, e.pose)));
    selectFile(item.entries[index]?.pose || item.entries[0].pose);
    $('fitTitle').textContent = item.name + ' / ' + dna.name;
    turn = false;
    toggle($('fitAuto'), false);
    modal.showModal();
    modal.scrollTop = 0;
    undo.length = 0;
    draw();
    frame = requestAnimationFrame(animate);
  };
}
