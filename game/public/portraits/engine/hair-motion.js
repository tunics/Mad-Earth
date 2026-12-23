// Linha do topo da cabeça na prancha 1080 × 1440. A transformação
// local é nula nessa linha e cresce com o comprimento do cabelo.
const rootY = 180;
function anchored(shear, stretch) {
  return ' matrix(1 0 ' + shear.toFixed(5) + ' ' + (1 + stretch).toFixed(5) +
    ' ' + (-rootY * shear).toFixed(3) + ' ' + (-rootY * stretch).toFixed(3) + ')';
}

// Reaproveita o atraso dos ombros. A inércia some em repouso e com
// suavização zero, inclusive na bancada ao escolher uma pose fixa.
export function hairMotion(x, y, delayedX, delayedY) {
  const lagX = x - delayedX;
  const lagY = y - delayedY;
  return {
    front: anchored(0.033 * x - 0.046 * lagX, 0.027 * y - 0.025 * lagY),
    back: anchored(-0.052 * x - 0.063 * lagX, -0.015 * y - 0.018 * lagY),
  };
}
