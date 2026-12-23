import test from 'node:test';
import assert from 'node:assert/strict';
import { catalog } from '../public/portraits/driver.js';
import { slots, libraryItems, filterItems } from '../public/labs/pilot-library-model.js';

const items = libraryItems(catalog);
const records = new Map([['mouths/hq_expressive', { favorite: true, note: 'Ajustar lábio' }]]);
const filter = (query, options) => filterItems(items, records, { query, ...options });

test('a biblioteca acompanha todas as peças editáveis, sem confundir IDs iguais', () => {
  assert.equal(new Set(items.map(i => i.key)).size, items.length);
  for (const [slot, , category] of slots) {
    assert.deepEqual(filter('', { slot }).map(i => i.id), catalog[category].map(i => i.id));
  }
  assert.equal(filter('hq_expressive', { favorites: true }).length, 1);
  assert.equal(filter('hq_expressive', { favorites: true, slot: 'eyes' }).length, 0);
});

test('a busca combina categoria, nome e notas sem exigir acentos', () => {
  assert.equal(filter('BOCA labio')[0].id, 'hq_expressive');
  assert.deepEqual(filter('  pescoco  '), filter('', { slot: 'neck' }));
  assert.deepEqual(filter('zzz-nenhuma-peca'), []);
  assert.deepEqual(filter(''), items);
});
