// Coordenadas na prancha do agente, antes das transformações do rig.
export const anchors = {
  head_base: [540, 626], ear_left: [246, 660], ear_right: [834, 660],
  neck: [540, 1000], torso: [540, 1240], nose: [540, 642],
  back: [540, 560], front: [540, 349],
  mouth: [540, 876], eyes: [540, 626], brows: [540, 565],
};

export const limits = { x: [-360, 360], y: [-480, 480], scale: [40, 180] };

export function fitNumber(key, value) {
  const [min, max] = limits[key];
  return Math.max(min, Math.min(max, Math.round(Number(value) || (key === 'scale' ? 100 : 0))));
}

export function readFit(item) {
  return Object.fromEntries(item.entries.map(({ pose }) => {
    const data = item.fit?.[pose];
    return [pose, { x: fitNumber('x', data?.x), y: fitNumber('y', data?.y), scale: fitNumber('scale', data?.scale) }];
  }));
}

export function fitTransform(entry, type, fit) {
  const [x, y] = entry.anchor ?? anchors[entry.pose] ?? anchors[type];
  const scale = fit.scale / 100;
  return 'translate(' + (x + fit.x) + ' ' + (y + fit.y) + ') scale(' + scale + ') translate(' + (-x) + ' ' + (-y) + ')';
}

const brows = { 0: 'neutral', 1: 'sad', 3: 'angry', 5: 'raised' };
const mouths = { 0: 'neutral', 2: 'surprise', 6: 'sad', 1: 'angry', 3: 'happy', 8: 'insane' };

// Na falta de uma pose, mantenha a peça selecionada para testar arquivos avulsos.
export function poseFor(type, expression, entries, selected, right = false) {
  const role = type === 'mouth' ? mouths[expression.mouth]
    : type === 'eyes' ? ({ 0: 'open', 5: 'narrow', 6: 'wide' })[expression.eyePose]
    : type === 'brows' ? brows[right ? expression.rightBrow : expression.browPose]
    : selected;
  return entries.some(e => e.pose === role) ? role : selected;
}
