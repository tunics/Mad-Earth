export const eyes = [
  {
    id: 'fierce_marco',
    label: 'Feroz Travado (Marco)',
    gender: 'M',
    weight: 2,
    eyeClipPath: 'M328 616Q374 575 473 639Q365 658 328 616Z',
    buildSocket(h) {
      const { sh, bk, hi, marks } = h;
      return (
        sh('M275 580L325 531 448 581 489 641 416 675 364 660 321 622Z', 0.4) +
        bk(
          'M298 590L331 605Q375 558 491 632L472 642Q367 583 324 621L283 604 320 611ZM324 624Q364 662 476 639L445 657 491 641 410 704 516 640 486 610 456 620 398 588 360 579Z'
        ) +
        bk('M271 631L320 621 301 626ZM321 635Q349 685 426 668Q359 693 321 635ZM269 619L316 615 300 619Z') +
        marks(444, 644, 4, 0, 11, -35, 18) +
        hi('M307 526L342 468 363 479 348 520Z', 0.27) +
        sh('M325 389L347 465 314 507Z', 0.33) +
        bk('M346 468L403 481 452 511 402 485ZM450 454L481 535 505 592 486 530ZM484 543L503 572 501 590Z') +
        hi('M490 552L511 578 510 600 495 586Z', 0.41)
      );
    },
    buildEye(h, pupilPartName) {
      const { fill, g, part, hi, sh, ink, url } = h;
      return (
        fill('M328 616Q374 575 473 639Q365 658 328 616Z', '#fff0cb') +
        g(
          part(
            pupilPartName,
            '<circle cx="405" cy="614" r="25" fill="var(--iris)" stroke="#100915" stroke-width="6"/>' +
              '<circle cx="405" cy="613" r="14" class="core" fill="#100915"/>' +
              '<circle cx="393" cy="614" r="6" fill="white"/>' +
              hi('M413 628L424 624 416 633 402 636Z', 0.76)
          ) + sh('M328 585L476 619 477 643 427 622 336 619Z', 0.28),
          '',
          `clip-path="${url('eyeclip')}"`
        ) +
        ink('M328 616Q374 575 473 639Q365 658 328 616Z', 5)
      );
    },
  },
];
