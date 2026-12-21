function buildMarcoStubble(h) {
  const { rand, layer, g } = h;
  let beard = '';
  for (let i = 0; i < 1220; i++) {
    const x = 238 + 302 * rand();
    const y = 772 + rand() * 352;
    const low = Math.min(1114, 913 + (x - 245) * 0.94);
    if (y > low || y < Math.min(1015, 786 + (x - 235) * 1.45) + 15 * Math.sin(x / 16)) continue;
    const u = rand() * 13 + 3;
    beard += `M${x.toFixed(1)} ${y.toFixed(1)}l${(u * 0.44).toFixed(1)} -${u.toFixed(1)} -4 3Z`;
  }
  return layer(beard, 'hatch') + g(layer(beard, 'shine', h.W, 0.39), 'translate(3 -4)');
}

function buildMarcoMustache(h) {
  const { bk, hi, marks } = h;
  return (
    bk(
      'M539 841L529 862 516 856 504 865 508 856 479 867 484 859 434 882 442 873 395 910 406 890 373 924 385 897 368 910 386 872 378 878 411 851 398 853 449 831 440 840 495 818 486 828 518 811Z'
    ) +
    hi(
      'M389 897L419 856 408 877 452 840 440 857 478 833 460 854 501 824 492 840 520 820 507 848 510 835 449 863 463 850 422 875 429 866Z',
      0.24
    ) +
    marks(416, 852, 6, -2, 20, -24, 31)
  );
}

export const facialHair = [
  {
    id: 'marco_stache_stubble',
    label: 'Bigode + Barba por fazer (Marco)',
    gender: 'M',
    weight: 2.2,
    hasMustache: true,
    buildStubble: buildMarcoStubble,
    buildMustache: buildMarcoMustache,
  },
  {
    id: 'stubble_only',
    label: 'Só Barba por fazer',
    gender: 'M',
    weight: 1.5,
    hasMustache: false,
    buildStubble: buildMarcoStubble,
  },
  {
    id: 'mustache_only',
    label: 'Só Bigode',
    gender: 'M',
    weight: 1.2,
    hasMustache: true,
    buildMustache: buildMarcoMustache,
  },
  {
    id: 'none',
    label: 'Liso (Sem barba)',
    gender: 'U',
    weight: 1.8,
    hasMustache: false,
  },
];
