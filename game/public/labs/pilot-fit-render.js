import { chooseMaterials, paintMaterials } from '../portraits/engine/materials.js';
import { inspectSvg, artClass } from './pilot-svg.js';
import { fitTransform, poseFor } from './pilot-fit.js';

const element = tag => document.createElementNS('http://www.w3.org/2000/svg', tag);
const paintAttributes = ['clip-rule', 'fill-rule'];

// Copie apenas a geometria e os atributos de pintura já validados.
// Nenhum ID, seletor, título ou HTML do arquivo é inserido no retrato.
function readPaths(entry, category) {
  const paths = [];
  inspectSvg(entry.svg, (node, layer, side) => {
    const path = element('path');
    path.setAttribute('class', artClass(category, layer));
    path.setAttribute('d', node.getAttribute('d'));
    const transforms = [];
    for (let part = node; part; part = part.parentElement) {
      if (part.hasAttribute('transform')) transforms.unshift(part.getAttribute('transform'));
      for (const attr of paintAttributes) {
        const value = part.style.getPropertyValue(attr) || part.getAttribute(attr);
        if (value && !path.hasAttribute(attr)) path.setAttribute(attr, value);
      }
    }
    if (transforms.length) path.setAttribute('transform', transforms.join(' '));
    paths.push({ path, layer, side });
  });
  return paths;
}

export function prepareArt(item) {
  return new Map(item.entries.map(entry => [entry.pose, readPaths(entry, item.type)]));
}

// A instância é exclusiva da bancada. Os grupos exteriores continuam sob controle
// do rig. O ajuste vive num grupo interno para não ser sobrescrito a cada frame.
export function mountDraft(instance, item, art, selected, expression, fit, splitBrows) {
  const { svg, uid } = instance;
  const part = name => svg.querySelector('[data-part="' + name + '"]');
  const transforms = [];
  const dna = instance.getDNA();
  const selection = chooseMaterials(item, dna.seed, instance.published ? dna.materials[item.slot] : null);
  const entries = new Map(item.entries.map(e => [e.pose, e]));
  const role = name => entries.get(name);
  const unchanged = entry => instance.published && entry.native &&
    !fit[entry.pose].x && !fit[entry.pose].y && fit[entry.pose].scale === 100;
  const has = name => entries.has(name) && !unchanged(role(name));
  const group = (entry, parent) => {
    const g = element('g');
    g.dataset.fit = entry.pose;
    paintMaterials(g, selection);
    parent.append(g);
    transforms.push({ node: g, entry });
    return g;
  };

  function paint(entry, parent, filter = () => true) {
    for (const { path, layer, side } of art.get(entry.pose)) {
      if (!filter(layer, side)) continue;
      parent.append(path.cloneNode(false));
    }
  }

  function replace(name, entry, filter) {
    const node = part(name);
    if (unchanged(entry)) return;
    node.replaceChildren();
    paint(entry, group(entry, node), filter);
  }

  if (has('head_base')) {
    const entry = role('head_base');
    const mask = svg.querySelector('#' + uid + 'mask');
    mask.replaceChildren();
    // clipPath exige caminhos diretos. A máscara acompanha a nova silhueta.
    for (const { path, layer } of art.get(entry.pose)) {
      if (layer !== 'base' && layer !== 'ink') continue;
      const outline = path.cloneNode(false);
      outline.setAttribute('clip-rule', path.getAttribute('clip-rule') || path.getAttribute('fill-rule') || 'nonzero');
      mask.append(outline);
    }
    transforms.push({ node: mask, entry });
    replace('faceOutline', entry, layer => layer === 'base');
    replace('faceShading', entry, layer => layer !== 'base' && layer !== 'rim');
    replace('edgeface', entry, layer => layer === 'rim');
  }
  if (has('ear_left')) replace('cup0', role('ear_left'));
  if (has('ear_right')) {
    replace('cup1', role('ear_right'));
    part('cuplight').replaceChildren();
  }
  if (has('neck')) replace('neck', role('neck'));
  if (has('torso')) {
    replace('torsoBack', role('torso'));
    part('torsoFront').replaceChildren();
  }
  // Uma prévia de cabelo substitui o corte inteiro, inclusive o lado ausente.
  if (item.type === 'hair') {
    if (!entries.has('back')) part('backHair').replaceChildren();
    if (!entries.has('front')) part('crown').replaceChildren();
  }
  if (has('back')) replace('backHair', role('back'));
  if (has('front')) replace('crown', role('front'));
  if (has('nose')) replace('nose', role('nose'));
  if (item.type === 'mouth') replace('lips', role(selected));

  if (item.type === 'brows' || item.type === 'eyes') {
    for (const [i, side] of ['left', 'right'].entries()) {
      const onSide = (layer, owner) => owner === side;
      if (item.type === 'brows') {
        const pose = splitBrows ? poseFor('brows', expression, item.entries, selected, i === 1) : selected;
        replace('brow' + i, role(pose), onSide);
        continue;
      }
      if (has('blink')) replace('closed' + i, role('blink'), onSide);
      const entry = role(selected);
      if (unchanged(entry)) continue;
      const orb = part('orb' + i);
      const pupil = part('pupil' + i + '_p' + expression.eyePose);
      part('socket' + i).replaceChildren();
      orb.replaceChildren();
      const eye = group(entry, orb);
      if (selected === 'blink') {
        paint(entry, eye, onSide);
        continue;
      }
      const clip = element('clipPath');
      clip.id = uid + 'fitEye' + i;
      svg.querySelector('#' + clip.id)?.remove();
      const sclera = (layer, owner) => owner === side && layer === 'sclera';
      const aperture = (layer, owner) => owner === side && layer === 'clip';
      paint(entry, clip, aperture);
      if (!clip.childElementCount) paint(entry, clip, sclera);
      for (const path of clip.children) path.setAttribute('clip-rule', path.getAttribute('clip-rule') || path.getAttribute('fill-rule') || 'nonzero');
      svg.querySelector('defs').append(clip);
      paint(entry, eye, sclera);
      const gaze = element('g');
      gaze.setAttribute('clip-path', 'url(#' + clip.id + ')');
      // Reutilize o nó que recebe o movimento da pupila no motor.
      pupil.replaceChildren();
      paint(entry, pupil, (layer, owner) => owner === side && ['iris', 'pupil'].includes(layer));
      gaze.append(pupil);
      eye.append(gaze);
      paint(entry, eye, (layer, owner) => owner === side && !['sclera', 'iris', 'pupil', 'clip'].includes(layer));
    }
  }

  function update() {
    for (const { node, entry } of transforms) {
      node.setAttribute('transform', fitTransform(entry, item.type, fit[entry.pose]));
    }
  }
  update();
  return update;
}
