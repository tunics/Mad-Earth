export const palette = {
  skin: ['Pele', '#cc683b'],
  hair: ['Cabelo', '#b52142'],
  iris: ['Íris', '#f59821'],
  suit: ['Uniforme', '#ffae0e'],
  gear: ['Headset', '#ffbc14'],
  rim: ['Recorte', '#ff28b6'],
  bg: ['Fundo', '#291332'],
  sun: ['Disco', '#ff7512'],
};

export const layers = {
  base: 'Cor base',
  shade: 'Sombras',
  black: 'Preto sólido',
  hatch: 'Hachuras',
  shine: 'Brilhos',
  edge: 'Luz lateral',
  line: 'Contorno',
  scar: 'Cicatriz',
  headset: 'Headset',
  back: 'Fundo',
};

export const effects = {
  sweat: 'Suor',
  vein: 'Veia pulsando',
  shake: 'Tremor',
  dilate: 'Dilatação',
  pin: 'Contração',
  ash: 'Fuligem',
  flare: 'Reflexo de fogo',
  staticFx: 'Interferência',
};

export const reacts = {
  Medo: ['sweat', 'pin', 'shake'],
  Tristeza: [],
  Dor: ['shake', 'ash', 'flare'],
  Insanidade: ['dilate', 'vein'],
  Furioso: ['vein'],
  Apavorado: ['sweat', 'pin'],
  Irritado: ['vein'],
  Surpreso: ['pin'],
};

export const presets = {
  Medo: [5, -16, -15, 37, 40, 157],
  Tristeza: [6, -16, -16, 17, 17, 68],
  Dor: [7, 6, 11, 0, -6, 36],
  Insanidade: [8, -13, 7, 34, 6, 143],
  Concentrado: [0, 0, 0, 0, 0, 100],
  Desconfiado: [0, -12, 3, 24, -3, 79],
  Irritado: [0, 6, 6, -4, -4, 75],
  Furioso: [1, 8, 8, 0, 0, 118],
  Apavorado: [1, -15, -15, 39, 39, 152],
  Debochado: [0, 0, -14, 2, 24, 85],
  Surpreso: [2, -13, -13, 46, 46, 160],
  'Sorriso aberto': [3, -12, -12, 13, 13, 99],
  'Sorriso de canto': [4, -4, -12, 4, 23, 87],
};

export const mouthLabels = [
  'Fechada',
  'Dentes cerrados',
  'Surpresa',
  'Sorriso aberto',
  'Sorriso de canto',
  'Medo',
  'Tristeza',
  'Dor',
  'Insanidade',
];

export const browPoseLabels = [
  'Neutra',
  'Preocupada / Triste',
  'Medo / Angústia',
  'Furioso / Raiva',
  'Assimétrica / Debochado',
  'Surpreso',
  'Dor / Franzida',
];

export const presetBrowPose = {
  Medo: 2,
  Tristeza: 1,
  Dor: 6,
  Insanidade: 4,
  Concentrado: 0,
  Desconfiado: 4,
  Irritado: 3,
  Furioso: 3,
  Apavorado: 2,
  Debochado: 4,
  Surpreso: 5,
  'Sorriso aberto': 0,
  'Sorriso de canto': 4,
};

export const eyePoseLabels = [
  'Neutro',
  'Alegria',
  'Tristeza',
  'Medo',
  'Raiva',
  'Deboche',
  'Surpresa',
  'Nojo / Dor',
];

export const presetEyePose = {
  Concentrado: 0,
  'Sorriso aberto': 1,
  Tristeza: 2,
  Medo: 3,
  Apavorado: 3,
  Irritado: 4,
  Furioso: 4,
  Desconfiado: 5,
  Debochado: 5,
  'Sorriso de canto': 5,
  Surpreso: 6,
  Insanidade: 6,
  Dor: 7,
};

export function buildMouths(h, { lipColor = null, customClosed = null } = {}) {
  const { K, both, path, sh, bk, hi } = h;
  const lipTint = (d) => (lipColor ? path(d, lipColor, 'class="base" opacity="0.88"') : '');

  const closed = customClosed
    ? customClosed(h, lipColor)
    : both(
        sh('M421 900L492 860 540 874 540 929 496 917Z', 0.28) +
          lipTint('M426 902Q492 862 540 878V926Q486 924 426 902Z') +
          bk('M409 912L420 901 430 901Q498 862 516 870L541 876V892L504 888 465 894Z') +
          hi('M465 904L517 896 541 902V924L514 922Z', 0.25) +
          bk('M456 938L540 928V963L515 961 454 989 500 955 486 955 509 943Z') +
          sh('M428 954L503 939 523 957 463 987Z', 0.38)
      );

  const teeth =
    path('M398 931Q417 886 486 875L540 880 594 875Q663 886 682 931L649 962 594 945 540 953 486 945 431 962Z', K) +
    both(
      path(
        'M424 920L442 902 457 899 459 912 462 896 481 890 486 908 488 889 512 888 516 904 518 888 541 891V916L525 918 487 914 453 922 424 930ZM439 934L485 919 506 923 540 921V941L514 939 512 927 509 938 478 935 472 926 468 938 438 948Z',
        '#ffefca'
      ) +
        sh('M421 924L454 896 524 887 540 892 540 898 480 901Z', 0.21) +
        bk('M396 939L410 960 440 976 412 971ZM466 973L540 963V989L513 981 481 994 499 978Z')
    );

  const gasp = both(
    sh('M449 880 Q471 842 540 852V1021L500 1017 457 969 485 982 461 919Z', 0.25) +
      lipTint('M456 894Q486 846 540 854V874Q492 872 478 920Q486 984 540 982V1004Q468 1002 456 894Z') +
      bk('M540 863C484 858 468 898 478 955Q488 993 540 988V863ZM493 1001L540 1008 540 1020Z') +
      path('M540 875Q511 872 498 888L505 898 518 896 516 888 520 896 540 895Z', '#ffebca') +
      path('M540 950Q508 937 492 961Q504 979 540 978Z', '#ac433f') +
      hi('M498 960Q505 948 527 954L508 955Z', 0.53) +
      bk('M447 875L467 857 445 898 439 925Z')
  );

  const grin = both(
    sh('M368 856L422 887Q497 927 540 915L541 1021 489 1001 416 941Z', 0.32) +
      lipTint('M365 857Q438 864 541 878V996Q424 988 365 857Z') +
      bk('M365 857L389 868Q438 875 489 883L541 889V986Q418 978 365 857ZM354 878L360 848 400 822 371 854Z') +
      path(
        'M391 880L422 886 433 904 428 887 453 891 460 915 459 892 491 895 496 917 496 895 536 898 540 917 541 929Q449 929 391 880ZM434 919Q483 939 541 937V961L514 960 511 947 509 958 480 952 476 942 475 949Z',
        '#fff4d9'
      ) +
      sh('M392 880L540 898V907Q472 906 415 895Z', 0.19) +
      hi('M458 966L540 985V993Z', 0.56) +
      bk('M467 994L540 998V1013L512 1009ZM336 852L359 825 388 813 357 833Z')
  );

  const smirk =
    sh('M413 895L512 894Q630 901 711 848L642 916 549 958 472 942Z', 0.23) +
    lipTint('M422 898Q520 882 560 892Q646 892 708 848Q648 924 548 942Q476 938 422 898Z') +
    bk(
      'M406 902L421 891Q479 881 519 891L541 895Q649 897 715 844Q665 904 563 913L511 906 451 896ZM682 838Q728 824 730 874L717 844ZM466 954L602 936 550 967 514 967 484 981 504 958Z'
    ) +
    hi('M473 911Q551 931 630 903L584 927 533 939Z', 0.39) +
    bk('M678 885L727 849 706 874ZM726 814L748 828 749 854 742 831Z');

  const fear = both(
    sh('M411 944L451 880 503 859 540 865V1017L461 979Z', 0.36) +
      bk('M540 869C507 858 500 886 466 888Q434 891 425 941L445 968 489 959 525 971 541 969Z') +
      path(
        'M541 879L519 877 496 892 510 902 526 900 529 892 531 901 541 901ZM490 894L463 901 457 917 475 912 479 905 483 912 497 905Z',
        '#ffe8c2'
      ) +
      path('M540 943Q520 932 478 947L525 959 540 958Z', '#b5473d') +
      bk('M417 908L426 896 407 940 418 963 400 945ZM477 994L541 980V995L517 988ZM386 929L395 909 393 923 387 947Z') +
      hi('M478 967L539 975 498 978Z', 0.56)
  );

  const sad = both(
    sh('M403 939Q498 853 540 878V949L482 940Z', 0.3) +
      lipTint('M416 942Q472 894 540 880V938Q474 934 416 942Z') +
      bk('M400 970L415 937Q463 894 506 880L541 878V892L504 898Q463 912 427 946L422 967 418 953Z') +
      bk('M389 925L421 900 397 926 387 954ZM465 961L541 947V969L515 966 468 980Z') +
      hi('M464 923L503 908 541 913V935L501 932Z', 0.42)
  );

  const pain =
    sh('M386 930L466 863 570 865 677 904 670 967 460 987Z', 0.36) +
    bk('M397 944L415 889 436 881 510 882 578 868 630 890 681 891 696 915 677 941 617 940 562 967 463 952Z') +
    path(
      'M427 899L460 893 492 894 495 906 500 895 539 893 543 907 545 890 579 881 603 893 602 906 609 894 673 904 677 913 615 909 541 920 475 911 424 922ZM429 928L478 918 496 920 498 930 501 921 549 927 610 915 608 925 613 916 660 922 612 928 559 952 458 937Z',
      '#ffeac3'
    ) +
    bk('M397 879L413 858 389 917 385 894ZM691 873L707 886 713 929ZM468 979L575 981 634 955 575 996 517 989Z');

  const mania = both(
    sh('M356 827L441 843 540 866V1031L445 985Z', 0.26) +
      bk('M348 837Q422 875 515 869L541 874V1018Q446 1021 348 837ZM348 822L382 793 351 833 337 873 334 846Z') +
      path(
        'M372 857L400 869 426 876 434 893 431 877 465 882 476 901 472 883 501 882 505 902 507 882 541 885V924L502 922 498 916 492 922 458 913 454 904 455 913 410 889ZM431 929L462 947 465 956 467 949 496 961 497 977 501 961 539 968 541 966V1000Q474 993 431 929Z',
        '#fff3db'
      ) +
      sh('M373 856L434 874 541 882V895L448 890 392 874Z', 0.32) +
      bk('M436 993L540 1025V1034Z')
  );

  return [
    ['closed', closed, 876, [410, 912], [670, 912]],
    ['teeth', teeth, 880, [398, 931], [682, 931]],
    ['gasp', gasp, 863, [480, 900], [600, 900]],
    ['grin', grin, 889, [365, 857], [715, 857]],
    ['smirk', smirk, 895, [406, 902], [715, 844]],
    ['fear', fear, 869, [425, 941], [655, 941]],
    ['sad', sad, 878, [400, 970], [680, 970]],
    ['pain', pain, 882, [397, 944], [696, 915]],
    ['mania', mania, 874, [348, 837], [732, 837]],
  ];
}

export function buildEffects(h) {
  const { both, part, path, sh, bk, hi, marks, id, url } = h;

  const hollow = part(
    'hollow',
    both(
      sh('M252 712L317 779 405 730 377 788 387 828 344 886 326 854Z', 0.55) +
        sh('M319 781L374 751 345 811 360 830 331 863Z', 0.54) +
        bk('M306 752L321 777 404 726 344 773 338 795ZM378 783L395 758 381 797 385 833 368 862Z') +
        marks(340, 797, 3, -3, 11, -14, 46) +
        sh('M365 899Q365 872 422 809L406 863Z', 0.5) +
        hi('M295 722L365 717 397 701 332 747Z', 0.3) +
        marks(343, 883, 1, 4, 12, 31, -42)
    )
  );

  const fatigue = part(
    'fatigue',
    both(
      sh('M307 620Q351 667 467 642L420 678 375 703 344 683Z', 0.52) +
        sh('M335 640L411 654 460 643 416 665 374 681Z', 0.42) +
        bk('M302 637Q339 688 391 683L351 686 317 660ZM323 673L370 700 397 695 369 704ZM301 644L264 658 286 656Z') +
        marks(366, 670, 4, 1, 15, -17, 22) +
        bk('M443 806Q407 837 389 885L394 859ZM414 454Q458 471 540 459V464Q463 476 414 454ZM444 431L506 439 540 433V438L500 443Z') +
        sh('M436 454Q485 473 539 459V467L491 475Z', 0.3)
    )
  );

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

  const fire = part(
    'incandescent',
    path(
      'M244 723L319 784 360 759 318 829 430 1033 264 907Z M338 653L373 668 401 671 363 689Z M391 963L516 1059 635 1056 776 914 642 1095 455 1103Z M427 811L473 818 541 841 499 844Z',
      '#ff6417'
    ) + path('M313 787L352 768 310 809 252 748Z M405 1002L507 1069 476 1068Z', '#ffdb43')
  );

  const interference = part(
    'noise',
    `<defs><pattern id="${id('videoRows')}" width="12" height="12" patternUnits="userSpaceOnUse"><path d="M0 2H12" stroke="#03081c" stroke-width="4"/></pattern></defs>` +
      `<rect width="1080" height="1440" fill="${url('videoRows')}" opacity=".56"/>` +
      part(
        'sweep',
        path('M0 0H1080V32H0ZM0 43H1080V48H0ZM0 91H1080V96H0Z', '#9afffa', 'opacity=".27"') +
          path('M0 63H691V73H0ZM787 61H1080V69H787Z', '#e5fcff', 'opacity=".54"')
      )
  );

  return { hollow, fatigue, tension, water, coal, fire, interference };
}
