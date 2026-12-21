export const markCatalog = [
  { key: 'browScar', label: 'Cicatriz sobrancelha' },
  { key: 'noseTape', label: 'Esparadrapo nariz' },
  { key: 'cheekScar', label: 'Cicatriz bochecha' },
  { key: 'earrings', label: 'Brincos argola' },
  { key: 'warPaint', label: 'Faixa de guerra' },
];

export function buildMarks(h, marks = {}) {
  const { cls, path, hi, bk, sh, ink, marks: hatchMarks, both } = h;

  const browLayer = marks.browScar
    ? cls(
        'scar',
        path(
          'M378 379L408 441 406 450 423 482 422 495 434 511 432 528 444 557 438 599 424 577 415 524 401 477 398 456Z',
          '#8c2625',
          'stroke="#1d0b12" stroke-width="4"'
        ) +
          hi('M408 469L424 511 430 552 423 540Z', 0.45) +
          bk('M397 473L421 469 415 473ZM411 510L434 504 425 509Z')
      )
    : '';

  const noseLayer = marks.noseTape
    ? cls(
        'scar',
        path('M462 683L514 656 568 658 616 682 617 737 566 715 519 714 462 736Z', '#f1cca5', 'stroke="#100b13" stroke-width="5"') +
          hi('M514 663L566 661 578 708 520 706Z', 0.72) +
          sh('M465 716L518 690 572 691 615 715 616 734 569 714 514 713 464 735Z', 0.19) +
          hatchMarks(475, 691, 9, -3, 5, -10, 13) +
          hatchMarks(578, 679, 7, 5, 5, 11, 12) +
          ink('M467 720L485 701M515 668L530 673M555 685L570 691M597 712L609 723', 3)
      )
    : '';

  let faceLayer = '';
  if (marks.cheekScar) {
    faceLayer += cls(
      'scar',
      path('M676 692L752 790 738 806 662 706Z', '#8c2625', 'stroke="#1d0b12" stroke-width="4"') +
        bk('M676 728L710 706 700 722ZM704 764L738 742 728 758Z')
    );
  }
  if (marks.warPaint) {
    faceLayer += cls(
      'scar',
      both(
        path('M286 672L446 696 438 728 282 704Z', 'var(--rim)', 'opacity="0.86" stroke="#100b13" stroke-width="4"') +
          path('M298 716L424 734 418 750 294 732Z', '#100b13', 'opacity="0.82"')
      )
    );
  }

  const earLayer = marks.earrings
    ? cls(
        'scar',
        both(
          '<circle cx="198" cy="836" r="24" fill="none" stroke="#100b13" stroke-width="14"/>' +
            '<circle cx="198" cy="836" r="24" fill="none" stroke="#ffd24d" stroke-width="7"/>'
        )
      )
    : '';

  return { browLayer, noseLayer, faceLayer, earLayer };
}
