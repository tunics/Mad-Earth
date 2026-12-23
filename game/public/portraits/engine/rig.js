import { hairMotion } from './hair-motion.js';
import { artCSS } from './art-css.js';
import { prepareArt, mountDraft } from '../../labs/pilot-fit-render.js';
import { poseFor, readFit } from '../../labs/pilot-fit.js';
const prepared = new WeakMap();
import { createHelpers, nextUid, clamp, mirror } from './svgHelpers.js';
import { palette, layers, presets, buildEffects } from './expressions.js';
import { normalizeDNA } from './dna.js';
import { getPart } from '../parts/index.js';
import { buildMarks } from '../parts/marks.js';

/**
 * Motor 2.5D multi-instância isolado.
 * - Zero colisão de IDs (prefixo `uid` exclusivo por instância).
 * - CSS interno escopado em `#${uid}root`.
 */
export function createPortrait(host, initial = {}) {
  const uid = nextUid();
  const rootId = `${uid}root`;

  let dna = normalizeDNA(initial.dna || {});
  const state = {
    ...Object.fromEntries(Object.entries(palette).map(([k, v]) => [k, dna.colors[k] || v[1]])),
    ...Object.fromEntries(Object.keys(layers).map((k) => [k, true])),
    mouth: 0,
    browPose: 0,
    rightBrow: 0,
    pupilRadius: 14,
    eyePose: 0,
    side: 0,

    power: 95,
    contrast: 100,
    gloss: 90,
    density: 76,
    joint: true,
    visible: true,
    b1: 0,
    b2: 0,
    h1: 0,
    h2: 0,

    amp: 88,
    delay: 42,
    idle: true,
    blink: true,
    ...initial,
  };
  delete state.dna;

  const val = (k) => Number(state[k]);
  const ck = (k) => Boolean(state[k]);

  let svg = null;
  let nodes = new Map();
  let activeMouths = [];

  let models = [];
  let appliedPose;
  const poseKey = () => [state.mouth,state.eyePose,state.browPose,state.rightBrow].join('/');
  let activeEyes = null;
  let activeBrows = null;
  let activeHeadgear = null;
  let destroyed = false;

  const $ = (partName) => nodes.get(partName) || null;
  const shown = (partName, v) => {
    const el = $(partName);
    if (el) el.style.display = v ? 'inline' : 'none';
  };
  const tr = (partName, s) => {
    const el = $(partName);
    if (el && el.getAttribute('transform') !== s) el.setAttribute('transform', s);
  };
  const t = (x, y) => `translate(${x.toFixed(2)} ${y.toFixed(2)})`;
  const around = (x, y, s) => t(x, y) + s + t(-x, -y);

  function buildMarkup() {
    const h = createHelpers(uid, dna.seed || 123);
    const { K, g, both, path, fill, part, cls, mirrorPart, id, url } = h;

    const face = getPart('faces', dna.parts.face);
    const hair = getPart('hair', dna.parts.hair);
    const eyes = getPart('eyes', dna.parts.eyes);
    const brows = getPart('brows', dna.parts.brows);
    const nose = getPart('noses', dna.parts.nose);
    const mouthSet = getPart('mouths', dna.parts.mouth);
    const facialHair = getPart('facialHair', dna.parts.facialHair);
    const headgear = getPart('headgear', dna.parts.headgear);
    const neckPart = getPart('necks', dna.parts.neck);
    const suit = getPart('suits', dna.parts.suit);

    models = initial.nativeOnly ? [] : [face,hair,eyes,brows,nose,mouthSet,headgear,neckPart,suit]
      .map(p => p.model).filter(Boolean);
    activeEyes = eyes;
    activeBrows = brows;
    activeHeadgear = headgear;
    const faceD = face.buildFacePath();

    const eyeClipDefs = eyes.buildClipDefs
      ? eyes.buildClipDefs(h)
      : `<clipPath id="${id('eyeclip')}">${path(eyes.eyeClipPath)}</clipPath>` +
        (eyes.eyeClipRight ? `<clipPath id="${id('eyeclipR')}">${path(eyes.eyeClipRight)}</clipPath>` : '');

    const defs =
      `<defs>` +
      `<pattern id="${id('cuts')}" width="15" height="23" patternUnits="userSpaceOnUse" patternTransform="rotate(38)">` +
      `<path fill="${K}" d="M1 0H4V23H1ZM8 0H9V23H8Z"/></pattern>` +
      `<pattern id="${id('dots')}" width="13" height="13" patternUnits="userSpaceOnUse"><circle cx="4" cy="4" r="2"/></pattern>` +
      `<clipPath id="${id('mask')}">${face.buildMask(h)}</clipPath>` +
      eyeClipDefs +
      `</defs>`;

    const back = cls(
      'back',
      `<rect width="1080" height="1440" fill="var(--bg)"/>` +
        `<path d="M0 814L1080 532V1440H0Z" fill="${url('dots')}" opacity=".23"/>`
    );

    const backHair = part('backHair', hair.buildBack ? hair.buildBack(h) : '');

    // Tronco separado do pescoço em sanduíche Z:
    // 02. backHair (atrás de tudo) -> 03. torsoBack -> 04. neck -> 05. torsoFront -> 06. skull
    const torsoBackMarkup = suit.buildBack
      ? suit.buildBack(h, face)
      : suit.buildBody
        ? suit.buildBody(h, face)
        : '';
    const torsoFrontMarkup = suit.buildFront ? suit.buildFront(h, face) : '';
    const torsoRimMarkup = part('torsorim', suit.buildRimRight ? suit.buildRimRight(h, face) : '');
    const torsoBack = part('torsoBack', torsoBackMarkup + (torsoFrontMarkup ? '' : torsoRimMarkup));
    const neckLayer = part(
      'neck',
      (neckPart.buildNeck ? neckPart.buildNeck(h, face) : '') +
        part('neckrim', neckPart.buildRimRight ? neckPart.buildRimRight(h, face) : '')
    );
    const torsoFront = part('torsoFront', torsoFrontMarkup ? torsoFrontMarkup + torsoRimMarkup : '');

    const sideFaceMarkup = face.buildFullFace(h);
    const stubbleArt = facialHair.buildStubble ? both(facialHair.buildStubble(h)) : '';
    const stacheArt = facialHair.buildMustache ? facialHair.buildMustache(h) : '';

    const socketsMarkup = eyes.buildSocketRight
      ? part('socket0', eyes.buildSocket(h)) + part('socket1', eyes.buildSocketRight(h))
      : mirrorPart('socket', eyes.buildSocket(h));

    const eyesMarkup = eyes.buildEyeRight
      ? part('orb0', eyes.buildEye(h, 'pupil0')) + part('orb1', eyes.buildEyeRight(h, 'pupil1'))
      : g(part('orb0', eyes.buildEye(h, 'pupil0'))) + g(part('orb1', eyes.buildEye(h, 'pupil1')), mirror);

    // Uma pálpebra fechada por lado, no mesmo espaço local da órbita.
    const blinkArt = [0, 1].map(i => {
      const [cx, cy] = i ? eyes.rightCenter : eyes.leftCenter;
      const lash = eyes.gender === 'F' ? 'M-77 -9L-115 -28L-95 -6L-109 -9L-82 6Z' : '';
      return part('closed' + i, g(
        path('M-99 -18Q-16 13 87 -3Q-16 32 -99 -18Z' + lash, K, 'class="black"'),
        t(cx, cy) + (i ? 'scale(-1 1)' : '')
      ));
    }).join('');

    const browsMarkup = brows.buildBrowRight
      ? part('brow0', brows.buildBrow(h)) + part('brow1', brows.buildBrowRight(h))
      : mirrorPart('brow', brows.buildBrow(h));

    const noseArt = nose.buildNose(h);
    const marksArt = buildMarks(h, dna.marks);

    activeMouths = mouthSet.buildMouthList(h, { lipColor: dna.colors.lip || null });
    const lipsMarkup = activeMouths
      .filter((_, i) => Object.values(presets).some(p => p.mouth === i))
      .map(([key, art]) => part(`mouth_${key}`, art))
      .join('');

    const fx = buildEffects(h);

    const hairFront =
      (hair.buildFront ? hair.buildFront(h) : '') +
      part('hairlight', hair.buildRimRight ? hair.buildRimRight(h) : '') +
      part('leftlock', hair.buildRimLeft ? hair.buildRimLeft(h) : '');

    const gearBack = headgear.buildBack ? cls('headset', headgear.buildBack(h, face)) : '';
    const cupsMarkup = headgear.buildCupRight
      ? part('cup0', headgear.buildCup(h, face)) + part('cup1', headgear.buildCupRight(h, face))
      : mirrorPart('cup', headgear.buildCup ? headgear.buildCup(h, face) : '');
    const gearFront = cls(
      'headset',
      cupsMarkup +
        part('cuplight', headgear.buildRimRight ? headgear.buildRimRight(h, face) : '') +
        part('mike', headgear.buildMic ? headgear.buildMic(h, face) : '')
    );

    const earsBehindFace = headgear.behindFace ? gearFront : '';
    const gearInFront = headgear.behindFace ? '' : gearFront;

    // Pele e traços móveis precisam compartilhar o mesmo grupo de composição
    // para que o Overlay use a cor da pele como fundo durante o giro.
    const faceArt = g(
      part('faceOutline', fill(faceD, 'var(--skin)')) +
      part('faceShading', sideFaceMarkup) +
      stubbleArt +
      part(
        'facial',
        (eyes.socketOnTop ? '' : socketsMarkup) +
          eyesMarkup +
          (eyes.socketOnTop ? socketsMarkup : '') +
          blinkArt +
          browsMarkup +
          part('cut', marksArt.browLayer) +
          marksArt.faceLayer +
          part(
            'snout',
            part('lips', lipsMarkup) +
              (stacheArt ? mirrorPart('whiskers', stacheArt) : part('whiskers0', '') + part('whiskers1', ''))
          ) +
          part('nose', noseArt + marksArt.noseLayer)
      ) +
      fx.tension +
      fx.coal +
      fx.water +
      part('edgeface', face.buildRimMarkup(h)),
      '',
      `clip-path="${url('mask')}"`
    );

    const assembly =
      defs +
      back +
      backHair +
      torsoBack +
      neckLayer +
      torsoFront +
      part(
        'skull',
        gearBack +
          earsBehindFace +
          marksArt.earLayer +
          faceArt +
          part('crown', hairFront) +
          gearInFront
      );

    return (
      `<svg xmlns="http://www.w3.org/2000/svg" id="${rootId}" viewBox="0 0 1080 1440" width="1080" height="1440" style="isolation:isolate" stroke-linejoin="round" stroke-linecap="round">` +
      `<title></title>` +
      `<style data-part="paint"></style>` +
      assembly +
      `</svg>`
    );
  }

  function mount() {
    host.innerHTML = buildMarkup();
    svg = host.querySelector('svg');
    svg.querySelector('title').textContent = 'Mad Earth — ' + dna.name;
    // Mantém a numeração das pranchas originais sem carregar poses inativas no DOM.
    for (const node of svg.querySelectorAll('[data-part]')) {
      const match = /^(orb|socket|brow)[01]_p(\d+)$/.exec(node.dataset.part);
      if (!match) continue;
      const key = match[1] === 'brow' ? 'browPose' : 'eyePose';
      if (!Object.values(presets).some(p => p[key] === Number(match[2]))) node.remove();
    }
    nodes = new Map([...host.querySelectorAll('[data-part]')].map((el) => [el.dataset.part, el]));
    appliedPose = poseKey();
    for (const model of models) {
      if (!prepared.has(model)) prepared.set(model, prepareArt(model));
      const selected = poseFor(model.type, state, model.entries, model.entries[0].pose);
      mountDraft({svg,uid,getDNA,published:true}, model, prepared.get(model), selected, state, readFit(model), true);
    }
  }

  function articulate() {
    const entry = activeMouths[state.mouth] || activeMouths[0];
    if (!entry) return;
    const [, , top, ...corners] = entry;
    const facialHair = getPart('facialHair', dna.parts.facialHair);
    const hasStache = Boolean(facialHair.hasMustache);
    corners.forEach(([cx, cy], i) => {
      const wh = $(`whiskers${i}`);
      if (!wh) return;
      const angle = (Math.atan2(cy - top, Math.abs(cx - 540)) * 180) / Math.PI;
      const twist = ck('joint') ? clamp((15.48 - angle) * 0.72, -10, 23) : 0;
      const dy = ck('joint') ? clamp((top - 876) * 0.4, -6, 7) : 0;
      wh.style.display = hasStache && ck('visible') ? 'inline' : 'none';
      tr(`whiskers${i}`, t(0, dy) + around(540, 838, `rotate(${twist})`));
    });
  }

  function applyFX() {
    for (const [key, partName] of Object.entries({
      sweat: 'bead',
      vein: 'pulse',
      ash: 'coal',

    })) {
      shown(partName, ck(key));
    }
    host.querySelectorAll('.core').forEach((c) => c.setAttribute('r', val('pupilRadius')));
  }

  function configure(options = {}) {
    if (destroyed) return;
    Object.assign(state, options);
    if (!svg) return;

    if (appliedPose !== poseKey() && models.some(m => ['eyes','brows','mouth'].includes(m.type))) {
      const transform = svg.style.transform;
      mount();
      svg.style.transform = transform;
    }
    let css = artCSS;
    const lip = dna.colors.lip;
    svg.style.setProperty('--lip', lip || '#b85c4a');
    svg.style.setProperty('--lip-opacity', lip ? '.72' : '.36');
    for (const k in palette) {
      svg.style.setProperty(`--${k}`, state[k]);
    }
    for (const k in layers) {
      if (!ck(k)) {
        const aliases = {black:['ink','pupil','lash'],edge:['rim'],shade:['socket'],base:['teeth','tongue','cavity','lip','sclera','iris']};
        css += [k,...(aliases[k] || [])].map(cls => '#' + rootId + ' .' + cls).join(',') + '{display:none}';
      }
    }

    const strength = { shade: 'contrast', edge: 'power', shine: 'gloss', hatch: 'density' };
    for (const [key, idKey] of Object.entries(strength)) {
      svg.style.setProperty('--' + idKey, val(idKey) / 100);
      svg.querySelectorAll(`.${key}:not(.me-art)`).forEach((p) => {
        p.style.opacity = Math.min(1, (val(idKey) / 100) * Number(p.getAttribute('opacity') || 1));
      });
    }

    const paintEl = $('paint');
    if (paintEl) paintEl.textContent = css;

    const m = Math.min(state.mouth, Math.max(0, activeMouths.length - 1));
    activeMouths.forEach(([key], i) => shown(`mouth_${key}`, i === m));

    if (activeBrows?.hasPoses) {
      const bp = clamp(Math.round(Number(state.browPose) || 0), 0, (activeBrows.poseCount || 7) - 1);
      for (let p = 0; p < (activeBrows.poseCount || 7); p++) {
        shown(`brow0_p${p}`, p === bp);
        shown(`brow1_p${p}`, p === state.rightBrow);
      }
    }

    if (activeEyes?.hasPoses) {
      const ep = clamp(Math.round(Number(state.eyePose) || 0), 0, (activeEyes.poseCount || 8) - 1);
      for (let p = 0; p < (activeEyes.poseCount || 8); p++) {
        shown(`orb0_p${p}`, p === ep);
        shown(`orb1_p${p}`, p === ep);
        shown(`socket0_p${p}`, p === ep);
        shown(`socket1_p${p}`, p === ep);
      }
    }

    blinkVisible = null;
    syncBlink();
    articulate();
    applyFX();

    const left = Number(state.side);
    for (const partName of ['edgeface', 'neckrim', 'torsorim']) {
      const el = $(partName);
      if (el) el.setAttribute('transform', left ? mirror : '');
    }
    shown('leftlock', Boolean(left));
    shown('hairlight', !left);
  }

  function rebuild(nextDna, syncColors = true) {
    if (destroyed) return;
    dna = normalizeDNA(nextDna);
    if (syncColors) {
      for (const k in palette) {
        if (dna.colors[k]) state[k] = dna.colors[k];
      }
    }
    mount();
    configure({});
    render(prev || 0, lastAim);
  }

  let time = 0;
  let prev = 0;
  const blinkDelay = () => 2 + Math.random() * 4;
  let nextBlink = blinkDelay();
  let blinkVisible = null;
  function syncBlink() {
    const closed = ck('blink') && time - blinkStart < 0.1;
    if (closed === blinkVisible) return;
    blinkVisible = closed;
    for (const i of [0, 1]) {
      shown('orb' + i, !closed);
      shown('socket' + i, !closed);
      shown('closed' + i, closed);
    }
  }
  let blinkStart = -1;
  let jitter = 0;
  let frame = 0;
  let lastAim = { X: 0, Y: 0, U: 0, V: 0 };
  const a = [0, 0, 0, 0, 0, 0];

  function moveFX() {
    if (ck('sweat')) {
      const s = (time % 2.8) / 2.8;
      tr(
        'bead',
        t(277 + 56 * s * s + 6 * Math.sin(s * 9), 511 + 316 * s * s) +
          ` scale(${(0.48 + 0.52 * Math.min(1, 6 * s)).toFixed(3)})`
      );
      const bead = $('bead');
      if (bead) bead.style.opacity = Math.min(1, 12 * s, (1 - s) * 7);
    }
    if (ck('vein')) {
      tr('pulse', t(10, -21) + around(334, 477, `scale(${(1 + 0.092 * Math.sin(time * 9)).toFixed(4)})`));
    }
  }

  function render(ms, aimArg = { X: 0, Y: 0, U: 0, V: 0 }) {
    if (destroyed || !svg) return;
    const { X = 0, Y = 0, U = X, V = Y } = aimArg;
    lastAim = { X, Y, U, V };

    const dt = prev ? Math.min(60, Math.max(0, ms - prev)) : 0;
    prev = ms;
    time += dt / 1000;

    function smooth(i, v, tau) {
      const z = val('delay') / 42;
      return (a[i] += (v - a[i]) * (z ? 1 - Math.exp(-dt / (tau * z)) : 1));
    }

    const amp = clamp(val('amp') / 100, 0, 1.25);
    const headLength = Math.max(1, Math.hypot(U, V));
    const gazeLength = Math.max(1, Math.hypot(X, Y));
    const x = smooth(0, U / headLength, 116) * amp;
    const y = smooth(1, V / headLength, 116) * amp;
    const h = smooth(2, U / headLength, 173) * amp;
    const v = smooth(3, V / headLength, 173) * amp;

    if (ck('blink') && time >= nextBlink) {
      blinkStart = time;
      nextBlink = time + blinkDelay();
    }
    if (ms > frame) {
      jitter = Math.random() * 3 - 1.5;
      frame = ms + 620 + Math.random() * 1050;
    }

    const bx = smooth(4, X / gazeLength, 36) * amp;
    const by = smooth(5, Y / gazeLength, 36) * amp;
    const breath = ck('idle') ? Math.sin(time * 2.1) : 0;
    syncBlink();

    moveFX();
    const trem = ck('shake') ? 1 : 0;
    const shakeX = trem * 3 * Math.sin(time * 49);
    const shakeY = trem * 2.5 * Math.cos(time * 57);

    // O pescoço gira na base, enquanto os ombros seguem com atraso.
    const torso = t(3 * h, 6 * breath);
    tr('torsoBack', torso);
    tr('torsoFront', torso);
    tr('neck', t(4 * h, 4.5 * breath + 2 * y) + around(540, 1240, `skewX(${(-2.8 * x).toFixed(2)})`));

    // Projeção no espaço 1080 × 1440. A mandíbula acompanha a virada.
    // A inclinação lateral é secundária e não pode inverter o rumo do queixo.
    const yaw2 = x * x;
    const pitch2 = y * y;
    const roll = 0.5 * h + 0.7 * (x - h);
    const skull = t(18 * x + shakeX, 14 * y + 2 * breath + shakeY) +
      around(540, 630,
        `rotate(${roll.toFixed(2)}) skewX(${(2 * x).toFixed(2)}) ` +
        `scale(${(1 - 0.018 * yaw2).toFixed(4)} ${(1 + 0.011 * y - 0.014 * pitch2).toFixed(4)})`);
    tr('skull', skull);

    // A frente já é filha do crânio. A nuca fica atrás do tronco e
    // precisa herdar a mesma matriz sem mudar a ordem de pintura.
    if ($('crown').firstElementChild || $('backHair').firstElementChild) {
      const hair = hairMotion(x, y, h, v);
      tr('crown', hair.front);
      tr('backHair', skull + hair.back);
    }

    // A testa e o queixo recuam em relação à linha dos olhos ao baixar o olhar.
    tr('facial', t(32 * x, 17 * y) + around(540, 630,
      `skewX(${(-1.45 * x).toFixed(2)}) scale(${(1 - 0.054 * yaw2).toFixed(4)} ${(1 - 0.039 * y - 0.022 * pitch2).toFixed(4)})`));

    // Ponte fixa entre os olhos. A ponta projeta mais que a boca.
    tr('nose', around(540, 642,
      `skewX(${(5.9 * x).toFixed(2)}) scale(${(1 - 0.025 * yaw2).toFixed(4)} ${(1 + 0.042 * y).toFixed(4)})`));
    tr('snout', t(-7 * x, 3 * y) + around(540, 901,
      `scale(${(1 - 0.043 * yaw2).toFixed(4)} ${(1 - 0.024 * pitch2).toFixed(4)})`));

    // O olhar chega antes do rosto. Quando a cabeça acompanha, a íris
    // volta um pouco ao centro. Em "Só os olhos" o alvo continua independente.
    // Limita a excursão à abertura da pálpebra, inclusive no contragiro.
    const halfOpen = state.eyePose === 5;
    const reachY = halfOpen ? 6 : state.eyePose === 6 ? 15 : 10;
    const offsetX = 22 * bx - 6 * x + (ck('sacc') ? jitter : 0);
    const offsetY = (halfOpen ? 7 : 11) * by - 2 * y;
    const limit = Math.max(1, Math.hypot(offsetX / 27, offsetY / reachY));
    const gazeX = offsetX / limit;
    const gazeY = offsetY / limit;
    const eyePose = clamp(Math.round(val('eyePose') || 0), 0, (activeEyes.poseCount || 8) - 1);
    const rimSide = val('side') ? 0 : 1;
    for (let i = 0; i < 2; i++) {
      const d = i ? -1 : 1;
      const near = d * x;
      const rightEye = i === 1 && Boolean(activeEyes.buildEyeRight);
      const [ex, ey] = rightEye ? activeEyes.rightCenter : activeEyes.leftCenter;
      // A órbita distante encurta mais do que a próxima se alarga.
      const width = 1 + 0.095 * near - 0.04 * yaw2;
      const orbit = around(ex, ey, `scale(${width.toFixed(4)} 1)`);
      tr(`socket${i}`, orbit);
      tr(`orb${i}`, orbit);
      tr(`closed${i}`, orbit);
      const pupil = activeEyes.hasPoses ? `pupil${i}_p${eyePose}` : `pupil${i}`;
      tr(pupil, around(ex, ey, `scale(${(1 / width).toFixed(4)} 1)`) + t((rightEye ? 1 : d) * gazeX, gazeY));

      const rightBrow = i === 1 && Boolean(activeBrows.buildBrowRight);
      const ang = (rightBrow ? -1 : 1) * val(`b${i + 1}`);
      tr(`brow${i}`, t(0, -val(`h${i + 1}`)) +
        around(rightBrow ? 685 : 395, 574, `scale(${width.toFixed(4)} 1) rotate(${ang})`));

      // Orelhas se deslocam atrás da face e carregam junto a luz de recorte.
      const rightEar = i === 1 && Boolean(activeHeadgear.buildCupRight);
      const ear = t((rightEar ? 1 : d) * -11 * x, -18 * y) +
        around(rightEar ? 797 : 283, 674, `scale(${(1 + 0.13 * near).toFixed(4)} 1)`);
      tr(`cup${i}`, ear);
      if (i === rimSide) tr('cuplight', ear + (rimSide ? '' : mirror));
    }

    tr('cut', t(0, -val('h1') * 0.48) + around(413, 386, `scale(1 ${(1 - val('h1') / 650).toFixed(4)})`));
    tr('mike', t(-8 * x, 3 * y) + around(150, 790, `rotate(${(-2 * y).toFixed(2)})`));
  }

  function exportSVG() {
    if (!svg) return '';
    const clone = svg.cloneNode(true);
    clone.style.removeProperty('transform');
    clone.querySelectorAll('[style*="display: none"]').forEach((n) => n.remove());
    return new XMLSerializer().serializeToString(clone);
  }

  function getDNA() {
    const currentColors = { ...dna.colors };
    for (const k in palette) currentColors[k] = state[k];
    return normalizeDNA({ ...dna, colors: currentColors });
  }

  function destroy() {
    destroyed = true;
    nodes.clear();
    host.innerHTML = '';
    svg = null;
  }

  mount();
  configure(initial);
  render(0);

  return {
    get svg() {
      return svg;
    },
    rootId,
    uid,
    configure,
    rebuild,
    render,
    exportSVG,
    getDNA,
    destroy,
  };
}
