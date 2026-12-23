import { createRng } from './svgHelpers.js';

export const finishes = {
  gold:['Ouro','#edb747'], silver:['Prata','#d4dbe1'], bronze:['Bronze','#b46a3b'],
  steel:['Aço','#697780'], wood:['Madeira','#865035'], white:['Branco','#faf5e7'],
  black:['Preto','#211e27'], beige:['Bege','#d4bd98'], glass:['Vidro','#82ddfa',.38],
  smoke:['Vidro fumê','#171927',.62], neon:['Neon','#83ff32'],
};
export const channels = ['material1','material2','material3'];

export function optionsFor(model) {
  const result = {};
  for (const key of channels) {
    if (!model?.entries.some(e => e.layers?.includes(key))) continue;
    const ids = Object.keys(finishes);
    const allowed = ids.filter(id => model.allowed?.[key]?.includes(id));
    result[key] = allowed.length ? allowed : ids;
  }
  return result;
}

export function chooseMaterials(model, seed, saved) {
  const result = {};
  for (const [key, ids] of Object.entries(optionsFor(model))) {
    let hash = Number(seed) || 1;
    for (const c of model.slot + '/' + model.id + '/' + key) hash = Math.imul(hash ^ c.charCodeAt(0), 16777619);
    result[key] = ids.includes(saved?.[key]) ? saved[key] : ids[Math.floor(createRng(hash >>> 0)() * ids.length)];
  }
  return result;
}

export function paintMaterials(node, selection) {
  for (const [key,id] of Object.entries(selection)) {
    const [,color,alpha=1] = finishes[id];
    node.style.setProperty('--'+key,color);
    node.style.setProperty('--'+key+'-alpha',alpha);
  }
}
