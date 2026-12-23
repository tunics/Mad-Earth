import test from 'node:test';
import assert from 'node:assert/strict';
import { fitNumber, readFit, fitTransform, poseFor } from '../public/labs/pilot-fit.js';
import { categories } from '../public/labs/pilot-package.js';
import { presets } from '../public/portraits/driver.js';

test('um rascunho do P7b abre sem deslocamento, com ajuste independente por arquivo', () => {
  const draft = { entries: [{ pose: 'head_base' }, { pose: 'ear_left' }] };
  const fit = readFit(draft);
  fit.ear_left.x = 75;
  assert.deepEqual(fit.head_base, { x: 0, y: 0, scale: 100 });
  assert.equal(draft.fit, undefined);
  const reopened = readFit({ ...draft, fit });
  assert.deepEqual(reopened, fit);
  reopened.ear_left.x = -15;
  assert.equal(fit.ear_left.x, 75);
});

test('os limites são os mesmos na leitura e nos controles', () => {
  assert.equal(fitNumber('scale', undefined), 100);
  assert.equal(fitNumber('x', '2.6'), 3);
  assert.equal(fitNumber('scale', -2), 40);
  const fit = readFit({ entries: [{ pose: 'open' }], fit: { open: { scale: 500, x: -500, y: 500 } } });
  assert.deepEqual(fit.open, { scale: 180, x: -360, y: 480 });
});

test('o pivô vem do manifesto, com alternativa para um SVG avulso', () => {
  const fit = { x: -12, y: 4, scale: 135 };
  assert.equal(fitTransform({ pose: 'open', anchor: [400, 600] }, 'eyes', fit),
    'translate(388 604) scale(1.35) translate(-400 -600)');
  assert.equal(fitTransform({ pose: 'open' }, 'eyes', fit),
    'translate(528 630) scale(1.35) translate(-540 -626)');
  for (const [type, { roles }] of Object.entries(categories)) {
    for (const pose of roles) assert.doesNotMatch(fitTransform({ pose }, type, fit), /NaN/);
  }
});

test('as seis expressões do motor selecionam os arquivos do pacote, inclusive a assimetria de Insano', () => {
  function poses(type, right) {
    const entries = categories[type].roles.map(pose => ({ pose }));
    return Object.values(presets).map(expression => poseFor(type, expression, entries, null, right));
  }
  assert.deepEqual(poses('mouth'), ['neutral', 'surprise', 'sad', 'angry', 'happy', 'insane']);
  assert.deepEqual(poses('eyes'), ['open', 'wide', 'narrow', 'narrow', 'narrow', 'wide']);
  assert.deepEqual(poses('brows'), ['neutral', 'raised', 'sad', 'angry', 'neutral', 'raised']);
  assert.deepEqual(poses('brows', true), ['neutral', 'raised', 'sad', 'angry', 'neutral', 'angry']);
});

test('um arquivo avulso continua visível nas expressões que faltam', () => {
  for (const expression of Object.values(presets)) {
    assert.equal(poseFor('eyes', expression, [{ pose: 'blink' }], 'blink'), 'blink');
    assert.equal(poseFor('mouth', expression, [{ pose: 'happy' }], 'happy'), 'happy');
  }
});
