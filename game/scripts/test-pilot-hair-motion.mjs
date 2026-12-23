import test from 'node:test';
import assert from 'node:assert/strict';
import { hairMotion } from '../public/portraits/engine/hair-motion.js';

// Mede o deslocamento local na prancha, antes da transformação do crânio.
function offset(matrix, y) {
  const [a,b,c,d,e,f] = matrix.trim().slice(7,-1).split(' ').map(Number);
  assert.equal(a, 1);
  assert.equal(b, 0);
  return [c*y + e, (d-1)*y + f];
}

test('a raiz acompanha o crânio até nos extremos e nas inversões', () => {
  for (const angle of [0, 0.37, 1.57, 2.63, 3.14, 4.71]) {
    const x = 1.25*Math.cos(angle), y = 1.25*Math.sin(angle);
    for (const matrix of Object.values(hairMotion(x,y,-x,-y))) {
      assert.ok(Math.hypot(...offset(matrix,180)) < 0.003);
    }
  }
});

test('franja e nuca têm profundidades opostas e voltam ao neutro', () => {
  for (const matrix of Object.values(hairMotion(0,0,0,0))) {
    assert.deepEqual(offset(matrix,1200), [0,0]);
  }
  for (const direction of [-1,1]) {
    const {front, back} = hairMotion(direction,direction,direction,direction);
    assert.ok(offset(front,490).every(n => n*direction > 0));
    assert.ok(offset(back,1100).every(n => n*direction < 0));
  }
});

test('o atraso das pontas cresce com o comprimento e cessa ao estabilizar', () => {
  const moving = hairMotion(.7,.5,.4,.3);
  const still = hairMotion(.7,.5,.7,.5);
  for (const key of ['front','back']) {
    const lag = y => offset(still[key],y)[0] - offset(moving[key],y)[0];
    assert.ok(lag(450) > 0 && lag(1100) > lag(450));
  }
});
