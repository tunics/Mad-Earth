import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanSvgHeader } from '../public/labs/pilot-svg.js';

test('remove a DTD padrão do Affinity sem alterar a arte', () => {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg"></svg>';
  const header = '<?xml version="1.0" encoding="UTF-8" standalone="no"?>\r\n<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd">';
  assert.equal(cleanSvgHeader(header + svg), svg);
  assert.equal(cleanSvgHeader(svg), svg);
});

test('rejeita DTD desconhecida, entidades e folhas de estilo externas', () => {
  assert.throws(() => cleanSvgHeader('<!DOCTYPE svg SYSTEM "other.dtd">'), /documento/);
  assert.throws(() => cleanSvgHeader('<!DOCTYPE svg [<!ENTITY a "teste">]>'), /entidades/);
  assert.throws(() => cleanSvgHeader('<?xml-stylesheet href="other.css"?>'), /externa/);
});

import { normalizeFill } from '../public/labs/pilot-svg.js';

test('normaliza o RGB do Affinity e preserva as cores dinâmicas', () => {
  assert.equal(normalizeFill('rgb(136,90,90)'), '#885a5a');
  assert.equal(normalizeFill('rgb(16, 11, 19)'), '#100b13');
  assert.equal(normalizeFill('var(--skin)'), 'var(--skin)');
  assert.throws(() => normalizeFill('rgb(256,0,0)'), /255/);
});

import { paletteKey } from '../public/labs/pilot-svg.js';

test('a camada determina a paleta independentemente da cor exportada', () => {
  for (const type of ['head','ears','neck','torso']) assert.equal(paletteKey(type,'base'),'skin');
  assert.equal(paletteKey('hair','base'),'hair');
  assert.equal(paletteKey('accessories','base'),'gear');
  assert.equal(paletteKey('eyes','iris'),'iris');
  assert.equal(paletteKey('head','rim'),'rim');
  assert.equal(paletteKey('hair','ink'),null);
});
