export const palette = {
  skin: ['Pele', '#cc683b'],
  hair: ['Cabelo', '#b52142'],
  secondary: ['Mechas', '#dce3ea'],
  tertiary: ['Cabelo 3', '#b52142'],
  iris: ['Íris', '#f59821'],
  suit: ['Uniforme', '#ffae0e'],
  gear: ['Headset', '#ffbc14'],
  rim: ['Recorte', '#ff28b6'],
  bg: ['Fundo', '#291332'],
};

export const layers = {
  base: 'Cor base',
  shade: 'Sombras',
  black: 'Preto sólido',
  hatch: 'Hachuras',
  shine: 'Brilhos',
  edge: 'Luz lateral',
  line: 'Contorno',
  headset: 'Orelhas',
  back: 'Fundo',
};

export const effects = {
  sweat: 'Suor',
  vein: 'Veia pulsando',
  shake: 'Tremor',
  ash: 'Fuligem',
};

// Índices das pranchas originais. A sobrancelha direita pode variar sozinha.
export const presets = {
  Padrão:   { mouth: 0, eyePose: 0, browPose: 0, rightBrow: 0, pupilRadius: 14 },
  Surpreso: { mouth: 2, eyePose: 6, browPose: 5, rightBrow: 5, pupilRadius: 6 },
  Triste:   { mouth: 6, eyePose: 5, browPose: 1, rightBrow: 1, pupilRadius: 14 },
  Furioso:  { mouth: 1, eyePose: 5, browPose: 3, rightBrow: 3, pupilRadius: 14 },
  Feliz:    { mouth: 3, eyePose: 5, browPose: 0, rightBrow: 0, pupilRadius: 14 },
  Insano:   { mouth: 8, eyePose: 6, browPose: 5, rightBrow: 3, pupilRadius: 19 },
};

export const reacts = { Furioso: ['vein'], Insano: ['vein'] };

export function buildEffects(h) {
  const { part, path, sh, hi, marks, url } = h;

  const tension = part(
    'pulse',
    path(
      'M310 444L334 463 358 459 380 432 372 464 347 475 357 487 347 513 343 486 326 475 303 493 316 468Z',
      '#c2333b',
      'stroke="#200e18" stroke-width="3"'
    ) + hi('M321 456L333 466 366 459 354 466 333 471Z', 0.65)
  );

  const water = part(
    'bead',
    path('M0 -44C3 -22 24 -3 21 12C17 37 -20 35 -20 10Q-20 -1 0 -44Z', '#58cdd6', 'stroke="#100b19" stroke-width="5"') +
      path('M-4 -22Q-28 18 -6 19Q-14 7 -4 -22Z', '#fff9d9') +
      path('M-2 24Q13 15 12 3Q22 23 -2 24Z', '#266592')
  );

  const coal = part(
    'coal',
    sh('M262 653L378 778 308 747 415 825 332 798 389 849 248 790ZM759 414L624 578 681 547 625 613 788 538 820 454Z', 0.54) +
      path('M258 685L389 782 369 798 256 731ZM637 530L789 414 779 498 614 621Z', url('dots')) +
      marks(311, 718, 2, 5, 21, 70, 39) +
      marks(679, 503, 4, 1, 21, 39, -40)
  );

  return { tension, water, coal };
}
