import { finishes, optionsFor } from '../portraits/engine/materials.js';
import { catalog } from '../portraits/parts/index.js';
import { slots } from './pilot-library-model.js';

export function allowedEditor(model) {
  const host = document.getElementById('allowedMaterials');
  host.replaceChildren();
  const allowed = {};
  for (const [key, ids] of Object.entries(optionsFor(model))) {
    const box = document.createElement('details');
    const title = document.createElement('summary');
    box.append(title);
    const grid = document.createElement('div');
    grid.className = 'finish-grid';
    box.append(grid);
    host.append(box);
    const update = () => {
      allowed[key] = Array.from(grid.querySelectorAll('input:checked'), el => el.value);
      title.textContent = 'Material ' + key.at(-1) + ' · ' + allowed[key].length + ' permitidos';
    };
    for (const [id,[name,color]] of Object.entries(finishes)) {
      const label = document.createElement('label');
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.value = id;
      input.checked = ids.includes(id);
      input.onchange = () => {
        if (!grid.querySelector('input:checked')) input.checked = true;
        update();
      };
      label.style.borderLeft = '5px solid ' + color;
      label.append(input, name);
      grid.append(label);
    }
    update();
  }
  host.hidden = !host.childElementCount;
  return allowed;
}

export function materialControls(dna, change) {
  const host = document.getElementById('pilotMaterials');
  host.replaceChildren();
  for (const [slot,label,group] of slots) {
    const model = catalog[group].find(p => p.id === dna.parts[slot])?.model;
    for (const [key,ids] of Object.entries(optionsFor(model))) {
      const row = document.createElement('label');
      const select = document.createElement('select');
      for (const id of ids) select.add(new Option(finishes[id][0], id));
      select.value = dna.materials[slot][key];
      select.onchange = () => change(slot,key,select.value);
      row.append(label + ' · ' + key.at(-1), select);
      host.append(row);
    }
  }
  host.hidden = !host.childElementCount;
}
