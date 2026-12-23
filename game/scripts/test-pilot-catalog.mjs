import test from 'node:test';
import assert from 'node:assert/strict';
import { original, missing, roles, splitModel, resolveCatalog } from '../public/labs/pilot-catalog.js';
import { catalog, normalizeDNA, generatePilotDNA } from '../public/portraits/driver.js';

const torso = { id:'new_f', slot:'suit', group:'suits', gender:'F', entries:[{pose:'torso'}] };
const remove = (group,id) => ({ group,id,deleted:true });
test('protege o último conjunto de cada gênero, mesmo com alternativas unissex', () => {
  for (const group of ['suits','eyes','mouths','headgear','faces','necks']) {
    for (const gender of ['M','F']) {
      const parts = original[group].filter(p => p.gender === gender);
      assert.throws(() => resolveCatalog(parts.map(p => remove(group,p.id))), /mantenha/);
    }
  }
});
test('não completa estilos cruzando arquivos de dois modelos', () => {
  for (const slot of ['mouth','eyes','brows','headgear']) {
    const entries = roles(slot).map(pose => ({pose}));
    assert.deepEqual(missing(slot,entries),[]);
    for (const e of entries) assert.deepEqual(missing(slot,entries.filter(x => x !== e)),[e.pose]);
  }
  const mouth = { group:'mouths',slot:'mouth',gender:'F',id:'a' };
  const entries = roles('mouth').map(pose => ({pose}));
  assert.throws(() => resolveCatalog([{...mouth,entries:entries.slice(1)}, {...mouth,id:'b',entries:entries.slice(0,1)}]), /arquivos/);
});
test('pacote de cabeça distribui as peças e mantém o par de orelhas junto', () => {
  const entries = ['head_base','ear_left','ear_right','neck','torso'].map(pose => ({pose}));
  const groups = splitModel({type:'head',id:'teste',entries});
  assert.deepEqual(groups.map(p=>p.entries.length), [1,2,1,1]);
});
test('exclusão resolve o DNA anterior no mesmo gênero e substituição mantém o ID', () => {
  const previous = catalog.suits;
  try {
    const old = {gender:'F',parts:{suit:'valkyrie_torso'}};
    catalog.suits = resolveCatalog([{...torso,id:old.parts.suit}]).suits;
    assert.equal(normalizeDNA(old).parts.suit,old.parts.suit);
    catalog.suits = resolveCatalog([torso,remove('suits',old.parts.suit),remove('suits','nara_torso')]).suits;
    for (let i=1;i<=50;i++) {
      assert.equal(normalizeDNA(old).parts.suit,torso.id);
      assert.notEqual(generatePilotDNA(i,{gender:'F'}).parts.suit,old.parts.suit);
    }
  } finally {catalog.suits=previous;}
});