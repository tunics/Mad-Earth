import test from 'node:test';
import assert from 'node:assert/strict';
import { zipSync, strToU8 } from 'fflate';
import { readPackage, maxSvg, categories } from '../public/labs/pilot-package.js';

const entry = { path: 'svg/neutral.svg', pose: 'neutral', anchor: [540, 876], top: 866,
  leftCorner: [408, 917], rightCorner: [671, 914], layers: ['lip', 'ink'], qa: 'revisar' };
const manifest = { version: 1, category: 'mouth', id: 'boca_02', viewBox: [0, 0, 1080, 1440], files: [entry] };
const single = { [entry.path]: strToU8('<svg/>') };
const pack = (change = {}, files = single) => zipSync({ 'manifest.json': strToU8(JSON.stringify({ ...manifest, ...change })), ...files });

test('importa seis poses em uma subpasta e sinaliza pacotes parciais', () => {
  const files = categories.mouth.roles.map(pose => ({ ...entry, pose, path: 'svg/' + pose + '.svg' }));
  const all = Object.fromEntries(files.map(file => ['boca_02/' + file.path, single[entry.path]]));
  const result = readPackage(zipSync({ 'boca_02/manifest.json': strToU8(JSON.stringify({ ...manifest, files })), ...all }));
  assert.equal(result.entries.length, 6);
  assert.equal(result.warnings.length, 0);
  assert.match(readPackage(pack()).warnings[0], /parcial/);
});

test('rejeita arquivo inválido, ausente, extra, repetido e caminho fora do pacote', () => {
  assert.throws(() => readPackage(strToU8('zip')), /ZIP/);
  assert.throws(() => readPackage(zipSync(single)), /manifest/);
  assert.throws(() => readPackage(pack({}, {})), /ausente/);
  assert.throws(() => readPackage(pack({}, { ...single, 'fora.svg': new Uint8Array() })), /fora/);
  assert.throws(() => readPackage(pack({ files: [entry, entry] })), /repetido/);
  assert.throws(() => readPackage(pack({}, { '../a.svg': new Uint8Array() })), /Caminho/);
  assert.throws(() => readPackage(pack({}, { [entry.path]: new Uint8Array(maxSvg + 1) })), /2 MB/);
});

test('valida versão, categoria, prancha, âncoras e camadas do manifesto', () => {
  for (const data of [{ version: 2 }, { category: 'unknown' }, { viewBox: [0, 0, 30, 40] }, { id: 'um id' }])
    assert.throws(() => readPackage(pack(data)));
  for (const data of [{ anchor: [0, -1] }, { leftCorner: [850, 890] }, { layers: [] }, { qa: 'ok' }, { pose: 'outro' }])
    assert.throws(() => readPackage(pack({ files: [{ ...entry, ...data }] })));
});

test('o exemplo oferecido no Lab tem as cinco peças originais da Valkyrie', async () => {
  const { readFileSync } = await import('node:fs');
  const sample = readPackage(readFileSync(new URL('../public/labs/valkyrie_hq.zip', import.meta.url)));
  assert.deepEqual(sample.entries.map(entry => entry.pose), categories.head.roles);
  assert.deepEqual(sample.warnings, []);
  for (const { pose, svg } of sample.entries) {
    const asset = new URL('../public/portraits/assets/valkyrie_hq/' + pose + '.svg', import.meta.url);
    assert.equal(svg.replaceAll('\r\n', '\n'), readFileSync(asset, 'utf8').replaceAll('\r\n', '\n'));
  }
});
