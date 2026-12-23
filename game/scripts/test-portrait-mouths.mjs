import assert from 'node:assert/strict';
import test from 'node:test';
import { makeSheetMouth, mouths } from '../public/portraits/parts/mouths.js';
import { createHelpers } from '../public/portraits/engine/svgHelpers.js';
import { presets } from '../public/portraits/engine/expressions.js';
import { generatePilotDNA, parseDNA, serializeDNA } from '../public/portraits/engine/dna.js';

const h = createHelpers();
const lipColor = '#00ff33';
const poses = Object.values(presets);
const art = (mouth, color) => {
  const list = mouth.buildMouthList(h, { lipColor: color });
  return poses.map(({ mouth: index }) => list[index][1]);
};

test('as seis poses de cada estilo recebem batom só na camada lip', () => {
  for (const mouth of mouths) {
    const plain = art(mouth, '');
    const painted = art(mouth, lipColor);
    const strip = svg => svg.replace(/<path [^>]*class="base lip"[^>]*\/>/g, '');
    assert.equal(painted.length, 6);
    painted.forEach((svg, i) => {
      assert.ok(svg.includes(lipColor), mouth.id + ' pose ' + i);
      assert.ok(!plain[i].includes(lipColor));
      assert.equal(strip(svg), strip(plain[i]));
    });
    assert.deepEqual(art(mouth, 'invalid'), plain);
  }
});

test('a ordem de uma prancha P6 é a do Lab e não existe máscara genérica', () => {
  const sheet = { poses: poses.map((_, i) => ({
    lip: [['M' + i + ' 1h2v2Z', '']],
    ink: [['M' + i + ' 3h2v2Z', '']],
  })) };
  const painted = art(makeSheetMouth(sheet), lipColor);
  painted.forEach((svg, i) => assert.ok(svg.includes('d="M' + i + ' 1h2v2Z"')));
  delete sheet.poses[0].lip;
  const [neutral] = art(makeSheetMouth(sheet), lipColor);
  assert.ok(!neutral.includes(lipColor));
  assert.ok(neutral.includes('M0 3h2v2Z'));
});

test('qualquer gênero pode sortear e guardar DNA com ou sem batom', () => {
  for (const gender of ['M', 'F', 'U']) {
    const states = new Set();
    for (let seed = 1; seed <= 50; seed++) {
      const dna = generatePilotDNA(seed, { gender });
      states.add(Boolean(dna.colors.lip));
      assert.deepEqual(parseDNA(serializeDNA(dna)), dna);
      assert.deepEqual(generatePilotDNA(seed, { gender }), dna);
    }
    assert.equal(states.size, 2);
  }
});
