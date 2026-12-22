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
    id: 'none',
    label: 'Liso (Sem barba)',
    gender: 'U',
    weight: 1.8,
    hasMustache: false,
  },
  {
    id: 'mustache_only',
    label: 'Só Bigode',
    gender: 'M',
    weight: 1.2,
    hasMustache: true,
    buildMustache: buildMarcoMustache,
  },
];
