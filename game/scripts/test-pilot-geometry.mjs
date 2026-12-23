import assert from 'node:assert/strict';
import test from 'node:test';
import { buildArt } from './build-pilot-art.mjs';
import { catalog, presets } from '../public/portraits/driver.js';
import { createHelpers } from '../public/portraits/engine/svgHelpers.js';
import { brawlerData } from '../public/portraits/assets/brawler_hq/partsData.js';
import { valkyrieData } from '../public/portraits/assets/valkyrie_hq/partsData.js';

const h = createHelpers();

test('as curvas nativas correspondem aos SVGs em coordenadas finais', () => {
  buildArt(true);
});

test('o pescoço usa apenas as curvas da prancha, sem compressão ou tinta extra', () => {
  for (const [gender, data] of [['M', brawlerData], ['F', valkyrieData]]) {
    const part = catalog.necks.find(item => item.gender === gender);
    const markup = part.buildNeck(h) + part.buildRimRight(h);
    const paths = [...markup.matchAll(/ d="([^"]+)"/g)].map(m => m[1]);
    const original = Object.values(data.neck).flat().map(([d]) => d);
    assert.deepEqual(paths.sort(), original.sort());
    assert.doesNotMatch(markup, /transform=|clip-path=/);
  }
});

test('rosto, orelhas e ombros HQ não dependem de ajustes no código', () => {
  for (const part of [...catalog.faces, ...catalog.headgear, ...catalog.suits.filter(p => p.gender !== 'U')]) {
    for (const key of ['buildFullFace','buildRimMarkup','buildCup','buildCupRight','buildRimRight','buildBack']) {
      if (part[key]) assert.doesNotMatch(part[key](h), /transform=|clip-path=/);
    }
  }
});

test('as seis expressões têm curvas próprias sem ampliar o sorriso no rig', () => {
  for (const part of catalog.mouths) {
    const poses = part.buildMouthList(h);
    const drawings = Object.values(presets).map(p => poses[p.mouth][1]);
    assert.equal(new Set(drawings).size, 6);
    for (const drawing of drawings) assert.doesNotMatch(drawing, /transform=/);
  }
});
