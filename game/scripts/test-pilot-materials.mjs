import test from 'node:test';
import assert from 'node:assert/strict';
import { catalog, generatePilotDNA, normalizeDNA, parseDNA, serializeDNA } from '../public/portraits/driver.js';
import { missing } from '../public/labs/pilot-catalog.js';
import { chooseMaterials, optionsFor } from '../public/portraits/engine/materials.js';

const model = {
  id:'test', slot:'hair', entries:[{pose:'front', layers:['base','secondary','tertiary','material1','material2','ink']}],
  allowed:{material1:['gold','silver'],material2:['glass']},
};
test('cabelo frontal é válido sozinho e só oferece os canais usados', () => {
  assert.deepEqual(missing('hair',model.entries),[]);
  assert.deepEqual(optionsFor(model),model.allowed);
  assert.deepEqual(optionsFor(undefined),{});
});
test('sorteio estável por semente e restrito aos materiais da peça', () => {
  const results = new Set();
  for(let i=1;i<=80;i++){
    const pick = chooseMaterials(model,i);
    assert.deepEqual(pick,chooseMaterials(model,i,{material1:'wood'}));
    assert.equal(pick.material2,'glass');
    results.add(pick.material1);
  }
  assert.deepEqual(results,new Set(['gold','silver']));
});
test('DNA preserva três cores e escolhas por peça, incluindo DNA antigo', () => {
  const old = catalog.hair;
  try {
    catalog.hair = [{id:model.id,gender:'F',model}];
    const dna = generatePilotDNA(52,{gender:'F'});
    assert.equal(dna.materials.hair.material2,'glass');
    dna.materials.hair.material1 = 'silver';
    Object.assign(dna.colors,{hair:'#111111',secondary:'#222222',tertiary:'#333333'});
    assert.deepEqual(parseDNA(serializeDNA(dna)),dna);
    assert.equal(normalizeDNA({parts:{hair:'test'}}).materials.hair.material2,'glass');
  } finally { catalog.hair = old; }
});
