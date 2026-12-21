import { createHelpers, nextUid, clamp, mirror } from './svgHelpers.js';
import { palette, layers, buildMouths, buildEffects } from './expressions.js';
import { normalizeDNA } from './dna.js';
import { getPart } from '../parts/index.js';
import { buildMarks } from '../parts/marks.js';

/**
 * Motor 2.4D multi-instância isolado.
 * - Zero colisão de IDs (prefixo `uid` exclusivo por instância).
 * - CSS interno escopado em `#${uid}root`.
 * - Preserva 100% da física/parallax original do Marco Ribeiro + suporte modular (`rebuild`, `backHair`, `face` pass-through).
 */
export function createPortrait(host, initial = {}) {
  const uid = nextUid();
  const rootId = `${uid}root`;

  let dna = normalizeDNA(initial.dna || {});
  const state = {
    ...Object.fromEntries(Object.entries(palette).map(([k, v]) => [k, dna.colors[k] || v[1]])),
    ...Object.fromEntries(Object.keys(layers).map((k) => [k, true])),
    mouth: 0,
    side: 0,
    nutrition: 100,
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
    open: 100,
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
  let activeFace = null;
  let destroyed = false;

  const $ = (partName) => nodes.get(partName) || null;
  const shown = (partName, v) => {
    const el = $(partName);
    if (el) el.style.display = v ? 'inline' : 'none';
  };
  const tr = (partName, s) => {
    const el = $(partName);
    if (el) el.setAttribute('transform', s);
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
    const facialHair = getPart('facialHair', dna.parts.facialHair);
    const headgear = getPart('headgear', dna.parts.headgear);
    const suit = getPart('suits', dna.parts.suit);

    activeFace = face;
    const faceD = face.buildFacePath(0);

    const defs =
      `<defs>` +
      `<pattern id="${id('cuts')}" width="15" height="23" patternUnits="userSpaceOnUse" patternTransform="rotate(38)">` +
      `<path fill="${K}" d="M1 0H4V23H1ZM8 0H9V23H8Z"/></pattern>` +
      `<pattern id="${id('dots')}" width="13" height="13" patternUnits="userSpaceOnUse"><circle cx="4" cy="4" r="2"/></pattern>` +
      `<clipPath id="${id('mask')}">${path(faceD)}</clipPath>` +
      `<clipPath id="${id('eyeclip')}">${path(eyes.eyeClipPath)}</clipPath>` +
      `</defs>`;

    const back = cls(
      'back',
      `<rect width="1080" height="1440" fill="var(--bg)"/>` +
        `<circle cx="540" cy="531" r="525" fill="var(--sun)"/>` +
        `<path d="M0 814L1080 532V1440H0Z" fill="${url('dots')}" opacity=".23"/>`
    );

    const backHair = part('backHair', hair.buildBack ? hair.buildBack(h) : '');

    const neck = part(
      'body',
      suit.buildBody(h, face) + part('neckrim', suit.buildRimRight ? suit.buildRimRight(h, face) : '')
    );

    const sideFace = face.buildSideFace(h);
    const stubbleArt = facialHair.buildStubble ? facialHair.buildStubble(h) : '';
    const stacheArt = facialHair.buildMustache ? facialHair.buildMustache(h) : '';

    const socketArt = eyes.buildSocket(h);
    const eyeMarkup = (i) =>
      g(part(`orb${i}`, eyes.buildEye(h, `pupil${i}`)), i ? mirror : '');

    const browArt = brows.buildBrow(h);
    const noseArt = nose.buildNose(h);
    const marksArt = buildMarks(h, dna.marks);

    activeMouths = buildMouths(h, { lipColor: dna.colors.lip || null });
    const lipsMarkup = activeMouths.map(([key, art]) => part(`mouth_${key}`, art)).join('');

    const fx = buildEffects(h);

    const hairFront =
      (hair.buildFront ? hair.buildFront(h) : '') +
      part('hairlight', hair.buildRimRight ? hair.buildRimRight(h) : '') +
      part('leftlock', hair.buildRimLeft ? hair.buildRimLeft(h) : '');

    const gearBack = headgear.buildBack ? cls('headset', headgear.buildBack(h, face)) : '';
    const gearFront = cls(
      'headset',
      mirrorPart('cup', headgear.buildCup ? headgear.buildCup(h, face) : '') +
        part('cuplight', headgear.buildRimRight ? headgear.buildRimRight(h, face) : '') +
        part('mike', headgear.buildMic ? headgear.buildMic(h, face) : '')
    );

    const earsBehindFace = headgear.behindFace ? gearFront : '';
    const gearInFront = headgear.behindFace ? '' : gearFront;

    const assembly =
      defs +
      back +
      backHair +
      neck +
      h.bk('M537 1105H543V1255H537Z') +
      part(
        'skull',
        gearBack +
          earsBehindFace +
          marksArt.earLayer +
          part('faceOutline', fill(faceD, 'var(--skin)', 13)) +
          g(
            both(sideFace + stubbleArt) +
              fx.hollow +
              part(
                'facial',
                mirrorPart('socket', socketArt) +
                  fx.fatigue +
                  eyeMarkup(0) +
                  eyeMarkup(1) +
                  mirrorPart('brow', browArt) +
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
              fx.fire +
              fx.water +
              part('edgeface', h.rim(face.buildRimPath(0))),
            '',
            `clip-path="${url('mask')}"`
          ) +
          part('crown', hairFront) +
          gearInFront
      ) +
      fx.interference;

    return (
      `<svg xmlns="http://www.w3.org/2000/svg" id="${rootId}" viewBox="0 0 1080 1440" width="1080" height="1440" stroke-linejoin="round" stroke-linecap="round">` +
      `<title>Mad Earth — ${dna.name}</title>` +
      `<style data-part="paint"></style>` +
      assembly +
      `</svg>`
    );
  }

  function mount() {
    host.innerHTML = buildMarkup();
    svg = host.querySelector('svg');
    nodes = new Map([...host.querySelectorAll('[data-part]')].map((el) => [el.dataset.part, el]));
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

  function applyNutrition() {
    if (!activeFace) return;
    const n = val('nutrition');
    const f = 1 - n / 100;
    const d = activeFace.buildFacePath(f);
    host.querySelectorAll(`[data-part="faceOutline"] path, #${uid}mask path`).forEach((p) => p.setAttribute('d', d));
    const hol = $('hollow');
    const fat = $('fatigue');
    if (hol) hol.style.opacity = f ** 1.4;
    if (fat) fat.style.opacity = f;
    const edgeEl = $('edgeface')?.firstElementChild;
    if (edgeEl) edgeEl.setAttribute('d', activeFace.buildRimPath(f));
  }

  function applyFX() {
    applyNutrition();
    for (const [key, partName] of Object.entries({
      sweat: 'bead',
      vein: 'pulse',
      ash: 'coal',
      flare: 'incandescent',
      staticFx: 'noise',
    })) {
      shown(partName, ck(key));
    }
    host.querySelectorAll('.core').forEach((c) => c.setAttribute('r', ck('pin') ? 6 : ck('dilate') ? 21 : 14));
  }

  function configure(options = {}) {
    if (destroyed) return;
    Object.assign(state, options);
    if (!svg) return;

    let css = '';
    for (const k in palette) {
      svg.style.setProperty(`--${k}`, state[k]);
    }
    for (const k in layers) {
      if (!ck(k)) css += `#${rootId} .${k}{display:none}`;
    }

    const strength = { shade: 'contrast', edge: 'power', shine: 'gloss', hatch: 'density' };
    for (const [key, idKey] of Object.entries(strength)) {
      svg.querySelectorAll(`.${key}`).forEach((p) => {
        p.style.opacity = Math.min(1, (val(idKey) / 100) * Number(p.getAttribute('opacity') || 1));
      });
    }

    const paintEl = $('paint');
    if (paintEl) paintEl.textContent = css;

    const m = Math.min(state.mouth, Math.max(0, activeMouths.length - 1));
    activeMouths.forEach(([key], i) => shown(`mouth_${key}`, i === m));
    articulate();
    applyFX();

    const left = Number(state.side);
    for (const partName of ['edgeface', 'cuplight', 'neckrim']) {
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
  let nextBlink = 3;
  let blinkStart = -1;
  let jitter = 0;
  let frame = 0;
  let lastAim = { X: 0, Y: 0, U: 0, V: 0 };
  const a = [0, 0, 0, 0, 0, 0, 0, 0];

  function moveFX() {
    if (ck('sweat')) {
      const s = (time % 2.8) / 2.8;
      tr(
        'bead',
        t(277 + (56 + 45 * (1 - val('nutrition') / 100)) * s * s + 6 * Math.sin(s * 9), 511 + 316 * s * s) +
          ` scale(${(0.48 + 0.52 * Math.min(1, 6 * s)).toFixed(3)})`
      );
      const bead = $('bead');
      if (bead) bead.style.opacity = Math.min(1, 12 * s, (1 - s) * 7);
    }
    if (ck('vein')) {
      tr('pulse', t(10, -21) + around(334, 477, `scale(${(1 + 0.092 * Math.sin(time * 9)).toFixed(4)})`));
    }
    if (ck('flare')) {
      const inc = $('incandescent');
      if (inc) inc.style.opacity = 0.55 + 0.21 * Math.sin(11 * time) + 0.1 * Math.cos(19 * time);
    }
    if (ck('staticFx')) {
      tr('sweep', t(0, ((time * 710) % 1630) - 140));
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
      return (a[i] += (v - a[i]) * (z && dt ? 1 - Math.exp(-dt / (tau * z)) : 1));
    }

    const amp = val('amp') / 100;
    const x = smooth(0, U, 116) * amp;
    const y = smooth(1, V, 116) * amp;
    const h = smooth(2, U, 173) * amp;
    const v = smooth(3, V, 173) * amp;

    if (time >= nextBlink) {
      blinkStart = time;
      nextBlink = time + 2.4 + Math.random() * 3;
    }
    if (ms > frame) {
      jitter = Math.random() * 3 - 1.5;
      frame = ms + 620 + Math.random() * 1050;
    }

    const bx = smooth(4, X, 36) * amp;
    const by = smooth(5, Y, 36) * amp;
    const breath = ck('idle') ? Math.sin(time * 2.1) : 0;
    const open = (val('open') / 100) * (ck('blink') ? Math.min(1, Math.abs(time - blinkStart - 0.087) / 0.087) : 1);

    moveFX();
    const trem = ck('shake') ? 1 : 0;
    const shakeX = trem * 3 * Math.sin(time * 49);
    const shakeY = trem * 2.5 * Math.cos(time * 57);

    tr('body', t(3 * h, 6 * breath));
    tr('backHair', t(-14 * h + shakeX * 0.5, 6 * v + 3 * breath + shakeY * 0.5) + around(540, 560, `rotate(${(1.4 * h).toFixed(2)})`));
    tr(
      'skull',
      t(10 * x + shakeX, 8 * y + 2 * breath + 5 + shakeY) +
        around(540, 630, `rotate(${(1.9 * h).toFixed(2)}) scale(${(1 - 0.014 * x * x).toFixed(4)} ${(1 - 0.012 * y * y).toFixed(4)})`)
    );
    tr(
      'facial',
      t(36 * x, 25 * y) +
        around(540, 640, `skewX(${(-2.6 * x).toFixed(2)}) scale(${(1 - 0.039 * x * x).toFixed(4)} ${(1 - 0.028 * y * y).toFixed(4)})`)
    );
    tr('nose', t(x * 14, y * 10));
    tr('snout', t(-4 * x, 4 * y) + around(540, 901, `scale(${(1 - 0.052 * x * x).toFixed(4)} 1)`));
    tr('lips', t(0, state.mouth ? 2 : 0));

    for (let i = 0; i < 2; i++) {
      const d = i ? -1 : 1;
      const adj = d * x;
      const off = val(`h${i + 1}`);
      const ang = val(`b${i + 1}`);
      const p = around(405, 626, `scale(${(1 + 0.11 * adj).toFixed(4)} 1)`);
      const mouth = state.mouth;
      const ease = [0, 0, -9, -10, i ? -6 : -3, -11, -16, 2, i ? 3 : -5][mouth] || 0;
      const orbital = p + around(405, 626, `rotate(${ease})`);
      const eyeScaleY = Math.max(0.025, open * (mouth === 7 && !i ? 0.1 : 1));

      tr(`socket${i}`, orbital);
      tr(`orb${i}`, orbital + around(404, 628, `scale(1 ${eyeScaleY.toFixed(4)})`));
      tr(
        `pupil${i}`,
        around(405, 628, `scale(${(1 / (1 + 0.11 * adj)).toFixed(4)} ${(1 / eyeScaleY).toFixed(4)})`) +
          t(d * (22 * bx + (ck('sacc') ? jitter : 0)), by * 12)
      );
      tr(`brow${i}`, p + t(0, -off) + around(395, 565, `rotate(${ang})${mouth === 6 ? ' skewY(-6)' : ''}`));
      tr(`cup${i}`, t(-d * 9 * x, 3 * y) + around(171, 674, `scale(${(1 + 0.09 * adj).toFixed(4)} 1)`));
    }

    tr('cut', t(0, -val('h1') * 0.48) + around(413, 386, `scale(1 ${(1 - val('h1') / 650).toFixed(4)})`));
    tr('mike', t(-8 * x, 3 * y) + around(150, 790, `rotate(${(-2 * y).toFixed(2)})`));
    tr('cuplight', t(-1 * x, 3 * y) + (Number(state.side) ? mirror : ''));
    tr('crown', t(22 * h, 10 * v + 2 * breath + 11) + around(540, 349, `skewX(${(-3.8 * h).toFixed(2)})`));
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
