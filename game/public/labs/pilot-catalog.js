import { preferences } from '../portraits/engine/affinity.js';
import { categories } from './pilot-package.js';
import { slots, openLibrary } from './pilot-library-model.js';
import { catalog } from '../portraits/parts/index.js';
import { validateLayers } from './pilot-svg.js';

export const original = Object.fromEntries(slots.map(([, , group]) => [group, [...catalog[group]]]));
export const types = { face:'head', eyes:'eyes', brows:'brows', nose:'nose', mouth:'mouth', headgear:'ears', neck:'neck', suit:'torso', hair:'hair' };
export const roles = slot => slot === 'face' ? ['head_base'] : categories[types[slot]].roles;
export function missing(slot, entries) {
  if (slot === 'hair' && entries.some(e => roles(slot).includes(e.pose))) return [];
  return roles(slot).filter(p => !entries.some(e => e.pose === p));
}
export function splitModel(item) {
  const targets = item.type === 'head' ? ['face','headgear','neck','suit'] : [item.slot];
  return targets.flatMap(slot => {
    const entries = item.entries.filter(e => roles(slot).includes(e.pose));
    if (!entries.length) return [];
    const group = slots.find(row => row[0] === slot)[2];
    return [{ slot, entries, group, key: group + '/' + item.id }];
  });
}

export function resolveCatalog(changes) {
  const next = structuredLists();
  for (const change of changes) {
    const { group, id, gender, name, slot, entries } = change;
    const list = next[group];
    const index = list.findIndex(p => p.id === id);
    if (change.deleted) {
      if (index >= 0) list.splice(index, 1);
      continue;
    }
    if (missing(slot, entries).length) throw Error('Faltam arquivos do mesmo estilo.');
    const base = original[group].find(p => p.id === change.baseId) ||
      original[group].find(p => p.gender === gender) || original[group][0];
    const part = { ...base, id, label:name, gender, ...preferences(change.tags,change.frequency), model:change };
    if (index < 0) list.push(part);
    else list[index] = part;
  }
  for (const [slot,label,group] of slots) {
    if (slot === 'hair') continue;
    for (const gender of ['M','F']) {
      if (!next[group].some(p => p.gender === gender))
        throw Error(label + ' · ' + gender + ' — mantenha pelo menos um conjunto completo publicado.');
    }
  }
  return next;
}
function structuredLists() {
  return Object.fromEntries(Object.entries(original).map(([k,v]) => [k,[...v]]));
}

export let snapshot = { revision:0, changes:[] };
export let storage;
if (typeof window !== 'undefined') {
  try {
    storage = await openLibrary();
    const saved = await storage.state();
    if (saved) {
      for (const item of saved.changes) for (const entry of item.entries || [])
        if (!entry.native) validateLayers(entry, item.type);
      Object.assign(catalog, resolveCatalog(saved.changes));
      snapshot = saved;
    }
  } catch (error) {
    storage = null;
    console.warn('Catálogo local indisponível',error);
  }
}
