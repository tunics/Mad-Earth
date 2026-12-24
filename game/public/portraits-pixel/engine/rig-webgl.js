/**
 * Mad Earth — Motor 2.5D WebGL v2 (Base nativa 540×720 + Channel Packing RGB A=255)
 *
 * - Usa 1 único contexto WebGL para 1×, 2×, 4× ou 12× pilotos simultâneos (via gl.viewport + gl.scissor).
 * - Peças rígidas empacotadas (`packs[]` RGB lossless WebP A=255) renderizam em 1 ÚNICO DRAW CALL
 *   direto pra tela (sem precisar de FBO intermediário para base/materiais/overlay/ink!).
 * - Suporta os 11 acabamentos oficiais de `materials.js` (incluindo `glass` e `smoke` com transparência),
 *   reposicionamento `fit: { x, y, scale }` por estilo e por peça, múltiplas `pieces[]` ordenadas
 *   por plano (`front` / `back`), inspeção de canal individual e liberação limpa de texturas GPU.
 */

import { finishes } from '../../portraits/engine/materials.js';
import { CANVAS_W, CANVAS_H } from './packer.js';
import {
  smoothstep,
  buildPieceMesh,
  createSpringBank,
  stepRigSpring,
  deformPieceMesh,
} from './hair-mesh.js';

export const PIXEL_PRESETS = {
  Padrão:   { mouth: 'neutral',  eye: 'open',   browL: 'neutral', browR: 'neutral', pupilRadius: 7   },
  Surpreso: { mouth: 'surprise', eye: 'wide',   browL: 'raised',  browR: 'raised',  pupilRadius: 3   },
  Triste:   { mouth: 'sad',      eye: 'narrow', browL: 'sad',     browR: 'sad',     pupilRadius: 7   },
  Furioso:  { mouth: 'angry',    eye: 'narrow', browL: 'angry',   browR: 'angry',   pupilRadius: 7   },
  Feliz:    { mouth: 'happy',    eye: 'narrow', browL: 'neutral', browR: 'neutral', pupilRadius: 7   },
  Insano:   { mouth: 'insane',   eye: 'wide',   browL: 'raised',  browR: 'angry',   pupilRadius: 9.5 },
};

export const LIGHT_PRESETS = [
  { id: 'paris',   label: 'Paris Neon',  rim: '#ff28b6', bg: '#291332' },
  { id: 'atacama', label: 'Atacama Sol', rim: '#ff9a1f', bg: '#261710' },
  { id: 'garage',  label: 'Garagem',     rim: '#38e8ff', bg: '#0f1c24' },
  { id: 'market',  label: 'Mercado',     rim: '#8cff4d', bg: '#152414' },
];

export const DEFAULT_STATE = {
  // Peças
  face: 'valkyrie_hq',
  hair: 'hair_09_wolfcut_dual',
  eyes: 'hq_fem_expressive',
  brows: 'fem_arched',
  nose: 'hq_fem_delicate',
  mouth: 'hq_fem_expressive',
  ears: 'valkyrie_ears',
  neck: 'valkyrie_neck',
  suit: 'macacao_gp_01',

  // Cores exatas (hex) + acabamentos oficiais (materials.js)
  skin: '#dc925f',
  hairColor: '#5c3324',
  secondary: '#f2dec0',
  tertiary: '#b52142',
  material1Finish: 'gold',
  material2Finish: 'silver',
  material3Finish: 'steel',
  material1: '#edb747',
  material1Alpha: 1,
  material2: '#d4dbe1',
  material2Alpha: 1,
  material3: '#697780',
  material3Alpha: 1,
  iris: '#8a4a24',
  suitColor: '#ffae0e',
  suitSecondary: '#231f28',
  lipEnabled: false,
  lipColor: '#c81d4e',
  rim: '#ff28b6',
  bg: '#291332',

  // Iluminação & camadas
  side: 0, // 0 = direita, 1 = esquerda
  contrast: 100,
  gloss: 90,
  power: 95,
  density: 85,
  showBg: true,
  showShade: true,
  showShine: true,
  showRim: true,
  showInk: true,

  // Expressão e movimento (base 540×720)
  expression: 'Padrão',
  mouthPose: 'neutral',
  eyePose: 'open',
  browL: 'neutral',
  browR: 'neutral',
  pupilRadius: 7,
  amp: 88,
  delay: 42,
  idle: true,
  blink: true,
  sacc: true,
  hairPhysics: true,
  showMeshDebug: false,

  // Diagnóstico opcional (Lab Fase 3):
  inspectChannel: null, // 'base', 'secondary', 'material1', 'shade', 'shine', 'rim', 'ink', etc.
  viewMode: 'full',     // 'full' | 'front' | 'back' | 'dummy'
  bgMode: 'normal',     // 'normal' | 'dark' | 'light' | 'checker'
};

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const DEG = Math.PI / 180;

// ==================== MATRIZES 3×3 (ESPAÇO NATIVO 540×720) ====================
function matIdentity() {
  return [1, 0, 0, 0, 1, 0, 0, 0, 1];
}

function matMul(a, b) {
  return [
    a[0] * b[0] + a[3] * b[1] + a[6] * b[2],
    a[1] * b[0] + a[4] * b[1] + a[7] * b[2],
    a[2] * b[0] + a[5] * b[1] + a[8] * b[2],
    a[0] * b[3] + a[3] * b[4] + a[6] * b[5],
    a[1] * b[3] + a[4] * b[4] + a[7] * b[5],
    a[2] * b[3] + a[5] * b[4] + a[8] * b[5],
    a[0] * b[6] + a[3] * b[7] + a[6] * b[8],
    a[1] * b[6] + a[4] * b[7] + a[7] * b[8],
    a[2] * b[6] + a[5] * b[7] + a[8] * b[8],
  ];
}

function matTranslate(x, y) { return [1, 0, 0, 0, 1, 0, x, y, 1]; }
function matScale(sx, sy) { return [sx, 0, 0, 0, sy, 0, 0, 0, 1]; }
function matRotate(deg) {
  const r = deg * DEG, c = Math.cos(r), s = Math.sin(r);
  return [c, s, 0, -s, c, 0, 0, 0, 1];
}
function matSkewX(deg) { return [1, 0, 0, Math.tan(deg * DEG), 1, 0, 0, 0, 1]; }
function matAround(cx, cy, inner) {
  return matMul(matMul(matTranslate(cx, cy), inner), matTranslate(-cx, -cy));
}
function matHair(shear, stretch) {
  const rootY = 90; // 180 / 2 na base 540×720
  return [1, 0, 0, shear, 1 + stretch, 0, -rootY * shear, -rootY * stretch, 1];
}
function matFit(fit, anchorX = 270, anchorY = 315) {
  if (!fit) return null;
  const fx = Number(fit.x) || 0;
  const fy = Number(fit.y) || 0;
  const fs = Number(fit.scale) || 1;
  if (fx === 0 && fy === 0 && fs === 1) return null;
  const sc = fs !== 1 ? matAround(anchorX, anchorY, matScale(fs, fs)) : matIdentity();
  return fx || fy ? matMul(matTranslate(fx, fy), sc) : sc;
}

function hexToRgb(hex) {
  const h = String(hex || '#ffffff').replace('#', '');
  const n = parseInt(h.length === 3 ? h.replace(/(.)/g, '$1$1') : h, 16) || 0;
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

function resolveMaterialColor(state, slotNum) {
  const finId = state[`material${slotNum}Finish`];
  if (finId && finishes[finId]) {
    const [, hex, alpha = 1] = finishes[finId];
    return { rgb: hexToRgb(hex), alpha };
  }
  return {
    rgb: hexToRgb(state[`material${slotNum}`] || '#edb747'),
    alpha: state[`material${slotNum}Alpha`] ?? 1,
  };
}

/** Mapeia os nomes de camada presentes nos packs RGB para índices lineares 0..11 (-1 se ausente). */
function roleSlotsOf(packs, roleNames) {
  const map = new Map();
  if (packs) {
    packs.forEach((pk, pi) => {
      if (!pk?.rgb) return;
      for (let c = 0; c < 3; c++) {
        if (pk.rgb[c]) map.set(pk.rgb[c], pi * 3 + c);
      }
    });
  }
  return roleNames.map((r) => (map.has(r) ? map.get(r) : -1));
}

// ==================== SHADERS GLSL (ESPAÇO NATIVO 540×720) ====================
const GLSL_COMMON = `
precision mediump float;

vec3 blendOverlay(vec3 dst, vec3 src) {
  return mix(
    2.0 * dst * src,
    1.0 - 2.0 * (1.0 - dst) * (1.0 - src),
    step(0.5, dst)
  );
}

float readSlot(vec3 p0, vec3 p1, vec3 p2, vec3 p3, float idx) {
  if (idx < -0.5) return 0.0;
  if (idx < 2.5) {
    if (idx < 0.5) return p0.r;
    if (idx < 1.5) return p0.g;
    return p0.b;
  }
  if (idx < 5.5) {
    if (idx < 3.5) return p1.r;
    if (idx < 4.5) return p1.g;
    return p1.b;
  }
  if (idx < 8.5) {
    if (idx < 6.5) return p2.r;
    if (idx < 7.5) return p2.g;
    return p2.b;
  }
  if (idx < 9.5) return p3.r;
  if (idx < 10.5) return p3.g;
  return p3.b;
}

float pickChan(vec3 c, float ch) {
  if (ch < 0.5) return c.r;
  if (ch < 1.5) return c.g;
  return c.b;
}

vec4 overColor(vec4 dst, vec3 srcRgb, float srcA) {
  if (srcA < 0.002) return dst;
  float outA = srcA + dst.a * (1.0 - srcA);
  vec3 outRgb = srcRgb * srcA + dst.rgb * (1.0 - srcA);
  return vec4(outRgb, outA);
}
`;

const VS_QUAD = `
attribute vec2 aPos;
attribute vec2 aUv;
uniform mat3 uMat;
uniform vec4 uRect;     // [x, y, w, h] em 540×720
uniform float uFlipY;   // 1.0 = tela, -1.0 = FBO
uniform float uUseMesh; // 0.0 = quad rígido unitário, 1.0 = malha deformada [px, py, u, v]
varying vec2 vUv;
varying vec2 vLogical;
varying vec2 vDstUv;

void main() {
  vec2 uv = mix(aPos, aUv, uUseMesh);
  vec2 restP = uRect.xy + uv * uRect.zw;
  vec2 p = mix(restP, aPos, uUseMesh);
  vLogical = restP;
  vUv = uv;
  vec3 tp = uMat * vec3(p, 1.0);
  vec2 ndc = vec2((tp.x / 540.0) * 2.0 - 1.0, ((tp.y / 720.0) * 2.0 - 1.0) * (-uFlipY));
  vDstUv = ndc * 0.5 + 0.5;
  gl_Position = vec4(ndc, 0.0, 1.0);
}
`;

// Shader leve para linhas de wireframe e guias de movimento (modo debug do Lab)
const FS_DEBUG_LINE = `
precision mediump float;
uniform vec4 uDebugCol;
void main() {
  gl_FragColor = uDebugCol;
}
`;

const FS_BG = `
precision mediump float;
uniform vec3 uBg;
uniform float uBgMode; // 0 = normal (dots), 1 = escuro, 2 = claro, 3 = quadriculado
varying vec2 vLogical;

void main() {
  if (uBgMode > 2.5) {
    vec2 cell = floor(vLogical / 18.0);
    float chk = mod(cell.x + cell.y, 2.0);
    gl_FragColor = vec4(mix(vec3(0.16), vec3(0.24), chk), 1.0);
    return;
  }
  if (uBgMode > 1.5) {
    gl_FragColor = vec4(vec3(0.92, 0.91, 0.89), 1.0);
    return;
  }
  if (uBgMode > 0.5) {
    gl_FragColor = vec4(vec3(0.05, 0.06, 0.08), 1.0);
    return;
  }
  vec3 col = uBg;
  float lineY = 407.0 + (266.0 - 407.0) * (vLogical.x / 540.0);
  if (vLogical.y >= lineY) {
    vec2 cell = mod(vLogical, 6.5);
    float d = length(cell - vec2(2.0, 2.0));
    float dotA = (1.0 - smoothstep(0.8, 1.25, d)) * 0.23;
    col = mix(col, vec3(0.0), dotA);
  }
  gl_FragColor = vec4(col, 1.0);
}
`;

// Cópia simples FBO->FBO (para snapshot da pele em fboA antes do facial)
const FS_COPY = `
precision mediump float;
uniform sampler2D uTex;
varying vec2 vUv;
void main() {
  gl_FragColor = texture2D(uTex, vUv);
}
`;

// Shader 1-DRAW-CALL para QUALQUER peça rígida empacotada (torso, pescoço, orelhas, cabelos, cabeça base)!
const FS_PACKED_PIECE = GLSL_COMMON + `
uniform sampler2D uPack0;
uniform sampler2D uPack1;
uniform sampler2D uPack2;
uniform sampler2D uPack3;
uniform sampler2D uRimPack;

// Slots: A=(base, secondary, tertiary, mat1), B=(mat2, mat3, shade, shine), C=(rim, ink, hatch, inspectSlot)
uniform vec4 uSlotsA;
uniform vec4 uSlotsB;
uniform vec4 uSlotsC;

uniform vec4 uRimRect;     // caixa do pack que contém o rim (para espelhamento exato)
uniform float uRimChan;    // canal 0/1/2 dentro de uRimPack (-1 se ausente)
uniform float uMirrorRim;

uniform vec3 uBaseCol;
uniform vec3 uSecCol;
uniform vec3 uTertCol;
uniform vec4 uMat1; // rgb + alpha (vidro/fumê!)
uniform vec4 uMat2;
uniform vec4 uMat3;
uniform vec3 uRimCol;

uniform float uContrast;
uniform float uGloss;
uniform float uPower;
uniform float uDensity;
uniform float uIncludeInk;

varying vec2 vUv;
varying vec2 vLogical;

void main() {
  vec3 p0 = texture2D(uPack0, vUv).rgb;
  vec3 p1 = texture2D(uPack1, vUv).rgb;
  vec3 p2 = texture2D(uPack2, vUv).rgb;
  vec3 p3 = texture2D(uPack3, vUv).rgb;

  // Modo de inspeção de canal individual (Lab Fase 3)
  if (uSlotsC.w >= 0.0) {
    float v = readSlot(p0, p1, p2, p3, uSlotsC.w);
    if (v < 0.004) discard;
    gl_FragColor = vec4(vec3(v), 1.0);
    return;
  }

  float wBase  = readSlot(p0, p1, p2, p3, uSlotsA.x);
  float wSec   = readSlot(p0, p1, p2, p3, uSlotsA.y);
  float wTert  = readSlot(p0, p1, p2, p3, uSlotsA.z);
  float wMat1  = readSlot(p0, p1, p2, p3, uSlotsA.w);
  float wMat2  = readSlot(p0, p1, p2, p3, uSlotsB.x);
  float wMat3  = readSlot(p0, p1, p2, p3, uSlotsB.y);
  float wShade = readSlot(p0, p1, p2, p3, uSlotsB.z);
  float wShine = readSlot(p0, p1, p2, p3, uSlotsB.w);
  float wInk   = readSlot(p0, p1, p2, p3, uSlotsC.y);
  float wHatch = readSlot(p0, p1, p2, p3, uSlotsC.z);

  // 1. Composição dos pigmentos + materiais (premultiplied)
  vec4 acc = vec4(0.0);
  acc = overColor(acc, uBaseCol, wBase);
  acc = overColor(acc, uSecCol,  wSec);
  acc = overColor(acc, uTertCol, wTert);
  acc = overColor(acc, uMat1.rgb, wMat1 * uMat1.a);
  acc = overColor(acc, uMat2.rgb, wMat2 * uMat2.a);
  acc = overColor(acc, uMat3.rgb, wMat3 * uMat3.a);

  // 2. Iluminação OVERLAY mascarada exatamente na silhueta (acc.a)
  if (acc.a > 0.002) {
    vec3 col = acc.rgb / acc.a;
    if (uContrast > 0.001 && wShade > 0.002) {
      col = mix(col, blendOverlay(col, vec3(0.0)), wShade * uContrast);
    }
    if (uGloss > 0.001 && wShine > 0.002) {
      col = mix(col, blendOverlay(col, vec3(1.0)), wShine * uGloss);
    }
    if (uPower > 0.001) {
      float wRim = 0.0;
      if (uMirrorRim > 0.5 || uRimChan >= 0.0) {
        vec2 rp = uMirrorRim > 0.5 ? vec2(540.0 - vLogical.x, vLogical.y) : vLogical;
        if (uRimRect.z > 0.0 && uRimRect.w > 0.0) {
          vec2 ruv = (rp - uRimRect.xy) / uRimRect.zw;
          if (ruv.x >= 0.0 && ruv.x <= 1.0 && ruv.y >= 0.0 && ruv.y <= 1.0) {
            wRim = pickChan(texture2D(uRimPack, ruv).rgb, uRimChan);
          }
        }
      } else {
        wRim = readSlot(p0, p1, p2, p3, uSlotsC.x);
      }
      if (wRim > 0.002) {
        col = mix(col, blendOverlay(col, uRimCol), wRim * uPower);
      }
    }
    acc.rgb = col * acc.a;
  }

  // 3. Hachura e traço preto por cima
  if (uIncludeInk > 0.5) {
    vec3 inkCol = vec3(0.0627, 0.0431, 0.0745);
    if (uDensity > 0.001 && wHatch > 0.002) acc = overColor(acc, inkCol, wHatch * uDensity);
    if (wInk > 0.002) acc = overColor(acc, inkCol, wInk);
  }

  if (acc.a < 0.004) discard;
  gl_FragColor = acc;
}
`;

// Shader 1-DRAW-CALL para Nariz (lê pele de uDstTex + shade/shine em OVERLAY real + ink!)
const FS_PACKED_NOSE = GLSL_COMMON + `
uniform sampler2D uPack0;
uniform sampler2D uDstTex;
uniform vec3 uSlots; // (shade, shine, ink)
uniform float uContrast;
uniform float uGloss;
uniform float uIncludeInk;
varying vec2 vUv;
varying vec2 vDstUv;

void main() {
  vec3 p0 = texture2D(uPack0, vUv).rgb;
  float wShade = readSlot(p0, vec3(0.0), vec3(0.0), vec3(0.0), uSlots.x);
  float wShine = readSlot(p0, vec3(0.0), vec3(0.0), vec3(0.0), uSlots.y);
  float wInk   = readSlot(p0, vec3(0.0), vec3(0.0), vec3(0.0), uSlots.z);

  vec4 dst = texture2D(uDstTex, vDstUv);
  vec3 skin = dst.a > 0.002 ? dst.rgb / dst.a : vec3(0.5);

  vec4 acc = vec4(0.0);
  if (uContrast > 0.001 && wShade > 0.002) {
    acc = overColor(acc, blendOverlay(skin, vec3(0.0)), wShade * uContrast);
  }
  if (uGloss > 0.001 && wShine > 0.002) {
    acc = overColor(acc, blendOverlay(skin, vec3(1.0)), wShine * uGloss);
  }
  if (uIncludeInk > 0.5 && wInk > 0.002) {
    acc = overColor(acc, vec3(0.0627, 0.0431, 0.0745), wInk);
  }

  if (acc.a < 0.004) discard;
  gl_FragColor = acc;
}
`;

// Shader 1-DRAW-CALL para Boca (lip em MULTIPLY real + shade/shine em OVERLAY real + cavity/teeth/tongue/hatch/ink!)
const FS_PACKED_MOUTH = GLSL_COMMON + `
uniform sampler2D uPack0;
uniform sampler2D uPack1;
uniform sampler2D uPack2;
uniform sampler2D uDstTex;
// A=(lip, cavity, teeth, tongue), B=(shade, shine, ink, hatch)
uniform vec4 uSlotsA;
uniform vec4 uSlotsB;
uniform vec3 uLipCol;
uniform float uLipOp;
uniform float uContrast;
uniform float uGloss;
uniform float uDensity;
uniform float uIncludeInk;
varying vec2 vUv;
varying vec2 vDstUv;

void main() {
  vec3 p0 = texture2D(uPack0, vUv).rgb;
  vec3 p1 = texture2D(uPack1, vUv).rgb;
  vec3 p2 = texture2D(uPack2, vUv).rgb;

  float wLip    = readSlot(p0, p1, p2, vec3(0.0), uSlotsA.x);
  float wCavity = readSlot(p0, p1, p2, vec3(0.0), uSlotsA.y);
  float wTeeth  = readSlot(p0, p1, p2, vec3(0.0), uSlotsA.z);
  float wTongue = readSlot(p0, p1, p2, vec3(0.0), uSlotsA.w);
  float wShade  = readSlot(p0, p1, p2, vec3(0.0), uSlotsB.x);
  float wShine  = readSlot(p0, p1, p2, vec3(0.0), uSlotsB.y);
  float wInk    = readSlot(p0, p1, p2, vec3(0.0), uSlotsB.z);
  float wHatch  = readSlot(p0, p1, p2, vec3(0.0), uSlotsB.w);

  vec4 dst = texture2D(uDstTex, vDstUv);
  vec3 baseSkin = dst.a > 0.002 ? dst.rgb / dst.a : vec3(0.5);
  vec3 col = baseSkin;
  float maskA = 0.0;

  // 1. Lábio (multiply real sobre a pele!)
  if (wLip > 0.002 && uLipOp > 0.001) {
    float la = wLip * uLipOp;
    col = mix(col, col * uLipCol, la);
    maskA = max(maskA, la);
  }
  // 2. Sombra e brilho em OVERLAY real sobre pele+lábio!
  if (uContrast > 0.001 && wShade > 0.002) {
    float sa = wShade * uContrast;
    col = mix(col, blendOverlay(col, vec3(0.0)), sa);
    maskA = max(maskA, sa);
  }
  if (uGloss > 0.001 && wShine > 0.002) {
    float ga = wShine * uGloss;
    col = mix(col, blendOverlay(col, vec3(1.0)), ga);
    maskA = max(maskA, ga);
  }

  vec4 acc = vec4(col * maskA, maskA);
  // 3. Interior fixo + hachura + tinta
  acc = overColor(acc, vec3(0.2588, 0.0863, 0.1451), wCavity); // #421625
  acc = overColor(acc, vec3(1.0000, 0.9490, 0.8392), wTeeth);  // #fff2d6
  acc = overColor(acc, vec3(0.7098, 0.2824, 0.2392), wTongue); // #b5483d
  if (uIncludeInk > 0.5) {
    vec3 inkCol = vec3(0.0627, 0.0431, 0.0745);
    if (uDensity > 0.001 && wHatch > 0.002) acc = overColor(acc, inkCol, wHatch * uDensity);
    if (wInk > 0.002) acc = overColor(acc, inkCol, wInk);
  }

  if (acc.a < 0.004) discard;
  gl_FragColor = acc;
}
`;

// Shader 1-DRAW-CALL para Olho (socket OVERLAY + esclera + íris/pupila analíticas + upperShadow + shine + ink!)
const FS_PACKED_EYE = GLSL_COMMON + `
uniform sampler2D uPack0;
uniform sampler2D uPack1;
uniform sampler2D uDstTex;
// A=(sclera, upperShadow, shade, shine), B=(ink, 0, 0, 0)
uniform vec4 uSlotsA;
uniform float uInkSlot;
uniform vec2 uCenter;
uniform vec2 uGaze;
uniform float uInvWidth;
uniform float uIrisR;
uniform float uPupilR;
uniform vec3 uIrisCol;
uniform float uContrast;
uniform float uGloss;
uniform float uIncludeInk;
uniform float uBlinkOnly;
uniform float uEyelidClose; // 1.0 = fecha a pálpebra preenchendo sclera com pele (mantém sobrancelha/sombra/cicatriz!)
varying vec2 vUv;
varying vec2 vLogical;
varying vec2 vDstUv;

void main() {
  vec3 p0 = texture2D(uPack0, vUv).rgb;
  vec3 p1 = texture2D(uPack1, vUv).rgb;
  float wInk = readSlot(p0, p1, vec3(0.0), vec3(0.0), uInkSlot);
  vec3 inkCol = vec3(0.0627, 0.0431, 0.0745);

  if (uBlinkOnly > 0.5) {
    if (uIncludeInk < 0.5 || wInk < 0.004) discard;
    gl_FragColor = vec4(inkCol * wInk, wInk);
    return;
  }

  float wSclera = readSlot(p0, p1, vec3(0.0), vec3(0.0), uSlotsA.x);
  float wUpSh   = readSlot(p0, p1, vec3(0.0), vec3(0.0), uSlotsA.y);
  float wShade  = readSlot(p0, p1, vec3(0.0), vec3(0.0), uSlotsA.z);
  float wShine  = readSlot(p0, p1, vec3(0.0), vec3(0.0), uSlotsA.w);

  vec4 dst = texture2D(uDstTex, vDstUv);
  vec3 skin = dst.a > 0.002 ? dst.rgb / dst.a : vec3(0.5);

  vec4 acc = vec4(0.0);
  // 1. Sombra/socket sobre a pele em OVERLAY real
  if (uContrast > 0.001 && wShade > 0.002) {
    acc = overColor(acc, blendOverlay(skin, vec3(0.0)), wShade * uContrast);
  }

  // 2. Esclera + íris/pupila (ou pálpebra fechada na cor da pele se uEyelidClose > 0.5!)
  if (wSclera > 0.002) {
    if (uEyelidClose > 0.5) {
      acc = overColor(acc, skin, wSclera);
    } else {
      vec3 eyeCol = vec3(0.9882, 0.9647, 0.9176); // #fcf6ea
      vec2 dp = vLogical - uCenter;
      dp.x /= max(0.2, uInvWidth);
      dp -= uGaze;
      float dist = length(dp);

      float irisMask = 1.0 - smoothstep(uIrisR - 0.65, uIrisR + 0.45, dist);
      float rimMask  = smoothstep(uIrisR - 1.9, uIrisR - 1.1, dist) * irisMask;
      vec3 irisCol   = mix(uIrisCol, inkCol, rimMask);
      eyeCol = mix(eyeCol, irisCol, irisMask);

      float pupMask = 1.0 - smoothstep(uPupilR - 0.55, uPupilR + 0.45, dist);
      eyeCol = mix(eyeCol, inkCol, pupMask);

      vec2 sp = dp - vec2(-uIrisR * 0.24, -uIrisR * 0.28);
      float specMask = 1.0 - smoothstep(uIrisR * 0.23 - 0.45, uIrisR * 0.23 + 0.45, length(sp));
      eyeCol = mix(eyeCol, vec3(1.0), specMask);

      if (wUpSh > 0.002) eyeCol = mix(eyeCol, inkCol, wUpSh * 0.38);
      acc = overColor(acc, eyeCol, wSclera);
    }
  }

  // 3. Brilho + traço preto
  if (uGloss > 0.001 && wShine > 0.002) {
    acc = overColor(acc, blendOverlay(skin, vec3(1.0)), wShine * uGloss);
  }
  if (uIncludeInk > 0.5 && wInk > 0.002) {
    acc = overColor(acc, inkCol, wInk);
  }

  if (acc.a < 0.004) discard;
  gl_FragColor = acc;
}
`;

// Shader final da cabeça: recorta fboB pela silhueta exata da cabeça (base + ink) + aplica rim em OVERLAY real!
const FS_HEAD_FINAL = GLSL_COMMON + `
uniform sampler2D uHeadTex;
uniform sampler2D uPack0;
uniform sampler2D uPack1;
uniform vec4 uHeadRect; // caixa dos packs da cabeça em 540×720
uniform vec3 uSlots;    // (base, ink, rim)
uniform vec3 uRimCol;
uniform float uPower;
uniform float uMirrorRim;
varying vec2 vLogical;

float sampleHeadSlot(vec2 p, float slotIdx) {
  if (slotIdx < -0.5 || uHeadRect.z <= 0.0 || uHeadRect.w <= 0.0) return 0.0;
  vec2 uv = (p - uHeadRect.xy) / uHeadRect.zw;
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) return 0.0;
  vec3 p0 = texture2D(uPack0, uv).rgb;
  vec3 p1 = texture2D(uPack1, uv).rgb;
  return readSlot(p0, p1, vec3(0.0), vec3(0.0), slotIdx);
}

void main() {
  float wBase = sampleHeadSlot(vLogical, uSlots.x);
  float wInk  = sampleHeadSlot(vLogical, uSlots.y);
  float silA  = max(wBase, wInk);
  if (silA < 0.004) discard;

  vec4 head = texture2D(uHeadTex, vec2(vLogical.x / 540.0, vLogical.y / 720.0));
  vec3 col = head.a > 0.002 ? head.rgb / head.a : vec3(0.0);

  if (uPower > 0.001 && uSlots.z >= 0.0) {
    vec2 rp = uMirrorRim > 0.5 ? vec2(540.0 - vLogical.x, vLogical.y) : vLogical;
    float wRim = sampleHeadSlot(rp, uSlots.z);
    if (wRim > 0.002) col = mix(col, blendOverlay(col, uRimCol), wRim * uPower);
  }

  float a = head.a * silA;
  gl_FragColor = vec4(col * a, a);
}
`;

// ==================== COMPILADOR & HELPERS WEBGL ====================
function compileShader(gl, type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(s);
    gl.deleteShader(s);
    throw new Error('WebGL shader error: ' + log);
  }
  return s;
}

function createProgram(gl, vsSrc, fsSrc, uniformNames) {
  const p = gl.createProgram();
  gl.attachShader(p, compileShader(gl, gl.VERTEX_SHADER, vsSrc));
  gl.attachShader(p, compileShader(gl, gl.FRAGMENT_SHADER, fsSrc));
  gl.bindAttribLocation(p, 0, 'aPos');
  gl.bindAttribLocation(p, 1, 'aUv');
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    throw new Error('WebGL link error: ' + gl.getProgramInfoLog(p));
  }
  const u = {};
  for (const name of uniformNames) u[name] = gl.getUniformLocation(p, name);
  return { prog: p, u };
}

function createFBO(gl, w, h) {
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);

  const fbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return { fbo, tex, w, h };
}

// ==================== PALCO WEBGL COMPARTILHADO ====================
export function createWebGLStage(canvas, catalog, baseUrl = '../portraits-pixel/') {
  const gl = canvas.getContext('webgl', {
    alpha: true,
    antialias: true,
    premultipliedAlpha: true,
    preserveDrawingBuffer: false,
  });
  if (!gl) throw new Error('WebGL não disponível neste navegador.');

  // Quad unitário intercalado [px, py, u, v] (4 vértices)
  const quadBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
    0, 0, 0, 0,
    1, 0, 1, 0,
    0, 1, 0, 1,
    1, 1, 1, 1,
  ]), gl.STATIC_DRAW);

  // Buffers dinâmicos reutilizáveis para malha deformável de cabelo + linhas de debug
  const meshVertBuf = gl.createBuffer();
  const meshIdxBuf  = gl.createBuffer();
  const debugBuf    = gl.createBuffer();

  function bindQuadAttribs() {
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 16, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 16, 8);
  }
  bindQuadAttribs();

  const emptyTex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, emptyTex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);

  // 2 FBOs compartilhados 540×720 (~3 MB VRAM total para TODOS os 12 pilotos!)
  const fboA = createFBO(gl, CANVAS_W, CANVAS_H);
  const fboB = createFBO(gl, CANVAS_W, CANVAS_H);

  const bgP = createProgram(gl, VS_QUAD, FS_BG, ['uMat', 'uRect', 'uFlipY', 'uUseMesh', 'uBg', 'uBgMode']);
  const copyP = createProgram(gl, VS_QUAD, FS_COPY, ['uMat', 'uRect', 'uFlipY', 'uUseMesh', 'uTex']);
  const debugP = createProgram(gl, VS_QUAD, FS_DEBUG_LINE, ['uMat', 'uRect', 'uFlipY', 'uUseMesh', 'uDebugCol']);
  const pieceP = createProgram(gl, VS_QUAD, FS_PACKED_PIECE, [
    'uMat', 'uRect', 'uFlipY', 'uUseMesh',
    'uPack0', 'uPack1', 'uPack2', 'uPack3', 'uRimPack',
    'uSlotsA', 'uSlotsB', 'uSlotsC',
    'uRimRect', 'uRimChan', 'uMirrorRim',
    'uBaseCol', 'uSecCol', 'uTertCol', 'uMat1', 'uMat2', 'uMat3', 'uRimCol',
    'uContrast', 'uGloss', 'uPower', 'uDensity', 'uIncludeInk',
  ]);
  const noseP = createProgram(gl, VS_QUAD, FS_PACKED_NOSE, [
    'uMat', 'uRect', 'uFlipY', 'uUseMesh', 'uPack0', 'uDstTex', 'uSlots', 'uContrast', 'uGloss', 'uIncludeInk',
  ]);
  const mouthP = createProgram(gl, VS_QUAD, FS_PACKED_MOUTH, [
    'uMat', 'uRect', 'uFlipY', 'uUseMesh', 'uPack0', 'uPack1', 'uPack2', 'uDstTex',
    'uSlotsA', 'uSlotsB', 'uLipCol', 'uLipOp', 'uContrast', 'uGloss', 'uDensity', 'uIncludeInk',
  ]);
  const eyeP = createProgram(gl, VS_QUAD, FS_PACKED_EYE, [
    'uMat', 'uRect', 'uFlipY', 'uUseMesh', 'uPack0', 'uPack1', 'uDstTex',
    'uSlotsA', 'uInkSlot', 'uCenter', 'uGaze', 'uInvWidth', 'uIrisR', 'uPupilR', 'uIrisCol',
    'uContrast', 'uGloss', 'uIncludeInk', 'uBlinkOnly', 'uEyelidClose',
  ]);
  const headP = createProgram(gl, VS_QUAD, FS_HEAD_FINAL, [
    'uMat', 'uRect', 'uFlipY', 'uUseMesh', 'uHeadTex', 'uPack0', 'uPack1',
    'uHeadRect', 'uSlots', 'uRimCol', 'uPower', 'uMirrorRim',
  ]);

  // Cache de malhas construídas por peça (chave: `${hairId}/${piece.id}/${rigSig}`)
  const meshCache = new Map();
  function getOrBuildMesh(hairId, piece, rigs) {
    const sig = hairId + '/' + piece.id + '/' + JSON.stringify(rigs);
    let m = meshCache.get(sig);
    if (!m) {
      m = buildPieceMesh(piece, rigs);
      meshCache.set(sig, m);
    }
    return m;
  }

  // Malha 6×10 leve para peças unificadas Pescoço+Macacão (`includesNeck: true`) com torção suave no pescoço!
  const torsoMeshCache = new Map();
  function getOrBuildTorsoMesh(suit) {
    const sig = suit.id + '/' + suit.rect.join(',');
    let m = torsoMeshCache.get(sig);
    if (m) return m;
    const [rx, ry, rw, rh] = suit.rect;
    const cols = 6, rows = 10;
    const vertCount = (cols + 1) * (rows + 1);
    const restPos = new Float32Array(vertCount * 2);
    const restUv  = new Float32Array(vertCount * 2);
    const gpuVerts = new Float32Array(vertCount * 4);
    let vi = 0;
    for (let r = 0; r <= rows; r++) {
      const v = r / rows, py = ry + v * rh;
      for (let c = 0; c <= cols; c++) {
        const u = c / cols, px = rx + u * rw;
        restPos[vi * 2] = px; restPos[vi * 2 + 1] = py;
        restUv[vi * 2] = u;   restUv[vi * 2 + 1] = v;
        gpuVerts[vi * 4] = px; gpuVerts[vi * 4 + 1] = py;
        gpuVerts[vi * 4 + 2] = u; gpuVerts[vi * 4 + 3] = v;
        vi++;
      }
    }
    const triIndices = new Uint16Array(cols * rows * 6);
    const wireList = [];
    let ti = 0;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const a = r * (cols + 1) + c, b = a + 1, d = a + (cols + 1), e = d + 1;
        triIndices[ti++] = a; triIndices[ti++] = b; triIndices[ti++] = d;
        triIndices[ti++] = b; triIndices[ti++] = e; triIndices[ti++] = d;
      }
    }
    for (let r = 0; r <= rows; r++) {
      for (let c = 0; c <= cols; c++) {
        const a = r * (cols + 1) + c;
        if (c < cols) wireList.push(a, a + 1);
        if (r < rows) wireList.push(a, a + (cols + 1));
      }
    }
    m = { vertCount, restPos, restUv, gpuVerts, triIndices, wireIndices: new Uint16Array(wireList), deformedSpines: [] };
    torsoMeshCache.set(sig, m);
    return m;
  }

  function deformTorsoNeckMesh(mesh, suit, x, y, breath) {
    const [rx, ry, rw, rh] = suit.rect;
    const neckTopY  = suit.neckBand?.[0] ?? (ry + rh * 0.08);
    const shoulderY = suit.neckBand?.[1] ?? (ry + rh * 0.56);
    const { vertCount, restPos, restUv, gpuVerts } = mesh;
    for (let i = 0; i < vertCount; i++) {
      const px = restPos[i * 2];
      const py = restPos[i * 2 + 1];
      const wY = smoothstep(shoulderY, neckTopY, py);
      const dxC = (px - 270) / 160;
      const wX = 0.35 + 0.65 * Math.exp(-dxC * dxC);
      const w = wY * wX;
      const dyAbove = Math.max(0, shoulderY - py);
      gpuVerts[i * 4]     = px + w * (4.6 * x - 0.045 * x * dyAbove);
      gpuVerts[i * 4 + 1] = py + w * (1.8 * y - 0.6 * breath);
      gpuVerts[i * 4 + 2] = restUv[i * 2];
      gpuVerts[i * 4 + 3] = restUv[i * 2 + 1];
    }
    return mesh;
  }

  // Cache de texturas GPU (suporta URL de catálogo e ObjectURL/ImageBitmap de rascunhos locais!)
  const texCache = new Map();
  let gpuTexBytes = 0;
  let gpuTexCount = 0;
  let destroyed = false;

  function resolveUrl(f) {
    if (!f) return '';
    return /^(blob:|data:|https?:|\/)/.test(f) ? f : baseUrl + f;
  }

  function ensureTex(pack) {
    if (!pack || !pack.f) return null;
    const url = resolveUrl(pack.f);
    const existing = texCache.get(url);
    if (existing) return existing.loaded ? existing.tex : null;

    const rec = { tex: null, loaded: false, vram: 0, bytes: pack.bytes || 0 };
    texCache.set(url, rec);

    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      if (destroyed || !texCache.has(url)) return;
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      rec.tex = tex;
      rec.loaded = true;
      rec.vram = img.naturalWidth * img.naturalHeight * 4;
      gpuTexCount++;
      gpuTexBytes += rec.vram;
    };
    img.src = url;
    return null;
  }

  function releaseTexture(f) {
    const url = resolveUrl(f);
    const rec = texCache.get(url);
    if (!rec) return;
    if (rec.tex) {
      gl.deleteTexture(rec.tex);
      gpuTexCount = Math.max(0, gpuTexCount - 1);
      gpuTexBytes = Math.max(0, gpuTexBytes - rec.vram);
    }
    texCache.delete(url);
  }

  function bindTex(unit, tex) {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, tex || emptyTex);
  }

  function setBlendNormal() {
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }

  const ID_MAT = matIdentity();
  const FULL_RECT = [0, 0, CANVAS_W, CANVAS_H];
  const ZERO_RECT = [0, 0, 0, 0];

  const RIGID_ROLES = [
    'base', 'secondary', 'tertiary', 'material1',
    'material2', 'material3', 'shade', 'shine',
    'rim', 'ink', 'hatch',
  ];

  /** Desenha uma peça empacotada (quad rígido OU malha deformável `mesh`) em 1 ÚNICO DRAW CALL! */
  function drawPackedRigid(piece, mat, flipY, opts, mesh = null) {
    if (!piece || !piece.rect || !piece.packs?.length) return;
    const t0 = ensureTex(piece.packs[0]);
    const t1 = piece.packs[1] ? ensureTex(piece.packs[1]) : null;
    const t2 = piece.packs[2] ? ensureTex(piece.packs[2]) : null;
    const t3 = piece.packs[3] ? ensureTex(piece.packs[3]) : null;
    if (!t0) return;

    const slots = roleSlotsOf(piece.packs, RIGID_ROLES);
    const inspectIdx = opts.inspectChannel ? RIGID_ROLES.indexOf(opts.inspectChannel) : -1;
    const inspectSlot = inspectIdx >= 0 ? slots[inspectIdx] : -1;

    // Resolve textura/canal de rim (própria ou override da orelha direita espelhada!)
    let rimTex = emptyTex;
    let rimRect = ZERO_RECT;
    let rimChan = -1;
    if (opts.includeRim && opts.power > 0.001) {
      const rimSrc = opts.rimOverride || piece;
      const rimSlot = roleSlotsOf(rimSrc.packs, ['rim'])[0];
      if (rimSlot >= 0) {
        const pi = Math.floor(rimSlot / 3);
        const rt = ensureTex(rimSrc.packs[pi]);
        if (rt) {
          rimTex = rt;
          rimRect = rimSrc.rect;
          rimChan = rimSlot % 3;
        }
      }
    }

    // Aplica fit local da peça se houver
    const [rx, ry, rw, rh] = piece.rect;
    const localFit = matFit(piece.fit, rx + rw * 0.5, ry + rh * 0.5);
    const finalMat = localFit ? matMul(mat, localFit) : mat;

    setBlendNormal();
    gl.useProgram(pieceP.prog);
    gl.uniformMatrix3fv(pieceP.u.uMat, false, finalMat);
    gl.uniform4fv(pieceP.u.uRect, piece.rect);
    gl.uniform1f(pieceP.u.uFlipY, flipY);
    gl.uniform1f(pieceP.u.uUseMesh, mesh ? 1.0 : 0.0);

    bindTex(0, t0);     gl.uniform1i(pieceP.u.uPack0, 0);
    bindTex(1, t1);     gl.uniform1i(pieceP.u.uPack1, 1);
    bindTex(2, t2);     gl.uniform1i(pieceP.u.uPack2, 2);
    bindTex(3, t3);     gl.uniform1i(pieceP.u.uPack3, 3);
    bindTex(4, rimTex); gl.uniform1i(pieceP.u.uRimPack, 4);

    gl.uniform4f(pieceP.u.uSlotsA, slots[0], slots[1], slots[2], slots[3]);
    gl.uniform4f(pieceP.u.uSlotsB, slots[4], slots[5], slots[6], slots[7]);
    gl.uniform4f(pieceP.u.uSlotsC, slots[8], slots[9], slots[10], inspectSlot);

    gl.uniform4fv(pieceP.u.uRimRect, rimRect);
    gl.uniform1f(pieceP.u.uRimChan, rimChan);
    gl.uniform1f(pieceP.u.uMirrorRim, opts.mirrorRim ? 1 : 0);

    gl.uniform3fv(pieceP.u.uBaseCol, opts.baseRgb);
    gl.uniform3fv(pieceP.u.uSecCol,  opts.secRgb);
    gl.uniform3fv(pieceP.u.uTertCol, opts.tertRgb);
    gl.uniform4f(pieceP.u.uMat1, opts.mat1.rgb[0], opts.mat1.rgb[1], opts.mat1.rgb[2], opts.mat1.alpha);
    gl.uniform4f(pieceP.u.uMat2, opts.mat2.rgb[0], opts.mat2.rgb[1], opts.mat2.rgb[2], opts.mat2.alpha);
    gl.uniform4f(pieceP.u.uMat3, opts.mat3.rgb[0], opts.mat3.rgb[1], opts.mat3.rgb[2], opts.mat3.alpha);
    gl.uniform3fv(pieceP.u.uRimCol, opts.rimRgb);

    gl.uniform1f(pieceP.u.uContrast, opts.showShade ? clamp(0.56 * opts.contrast, 0, 1) : 0);
    gl.uniform1f(pieceP.u.uGloss,    opts.showShine ? clamp(0.62 * opts.gloss, 0, 1) : 0);
    gl.uniform1f(pieceP.u.uPower,    (opts.showRim && opts.includeRim) ? clamp(0.85 * opts.power, 0, 1) : 0);
    gl.uniform1f(pieceP.u.uDensity,  opts.showInk ? clamp(opts.density, 0, 1) : 0);
    gl.uniform1f(pieceP.u.uIncludeInk, opts.showInk ? 1 : 0);

    if (mesh) {
      gl.bindBuffer(gl.ARRAY_BUFFER, meshVertBuf);
      gl.bufferData(gl.ARRAY_BUFFER, mesh.gpuVerts, gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 16, 0);
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 16, 8);

      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, meshIdxBuf);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.triIndices, gl.DYNAMIC_DRAW);
      gl.drawElements(gl.TRIANGLES, mesh.triIndices.length, gl.UNSIGNED_SHORT, 0);

      // Volta para quad unitário para próximas peças rígidas
      bindQuadAttribs();
    } else {
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
  }

  /** Desenha wireframe ciano + guias âmbar + raiz verde para inspeção da malha no Lab! */
  function drawMeshDebugOverlay(mesh, mat) {
    if (!mesh) return;
    setBlendNormal();
    gl.useProgram(debugP.prog);
    gl.uniformMatrix3fv(debugP.u.uMat, false, mat);
    gl.uniform4fv(debugP.u.uRect, FULL_RECT);
    gl.uniform1f(debugP.u.uFlipY, 1.0);
    gl.uniform1f(debugP.u.uUseMesh, 1.0);

    // 1. Wireframe da grade deformada (ciano suave)
    gl.bindBuffer(gl.ARRAY_BUFFER, meshVertBuf);
    gl.bufferData(gl.ARRAY_BUFFER, mesh.gpuVerts, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 16, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 16, 8);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, meshIdxBuf);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.wireIndices, gl.DYNAMIC_DRAW);
    gl.uniform4f(debugP.u.uDebugCol, 0.22 * 0.48, 0.91 * 0.48, 1.0 * 0.48, 0.48);
    gl.drawElements(gl.LINES, mesh.wireIndices.length, gl.UNSIGNED_SHORT, 0);

    // 2. Polilinhas guias (âmbar vivo) + cruz na raiz presa (verde neon)
    for (const sp of mesh.deformedSpines) {
      const lineData = new Float32Array(sp.length * 4);
      for (let k = 0; k < sp.length; k++) {
        lineData[k * 4]     = sp[k][0];
        lineData[k * 4 + 1] = sp[k][1];
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, debugBuf);
      gl.bufferData(gl.ARRAY_BUFFER, lineData, gl.DYNAMIC_DRAW);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 16, 0);
      gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 16, 8);
      gl.uniform4f(debugP.u.uDebugCol, 1.0, 0.71, 0.21, 1.0);
      gl.drawArrays(gl.LINE_STRIP, 0, sp.length);

      // Marcador de raiz presa (cruz 10px verde neon)
      const [rx, ry] = sp[0];
      const cross = new Float32Array([
        rx - 6, ry, 0, 0, rx + 6, ry, 0, 0,
        rx, ry - 6, 0, 0, rx, ry + 6, 0, 0,
      ]);
      gl.bufferData(gl.ARRAY_BUFFER, cross, gl.DYNAMIC_DRAW);
      gl.uniform4f(debugP.u.uDebugCol, 0.49, 0.91, 0.53, 1.0);
      gl.drawArrays(gl.LINES, 0, 4);
    }

    bindQuadAttribs();
  }

  const find = (catKey, id) => {
    const list = catalog[catKey] || [];
    return list.find((x) => x.id === id) || list[0] || null;
  };

  const pilots = [];

  function createPilotSlot(initialState) {
    const st = { ...DEFAULT_STATE, ...initialState };
    const anim = {
      time: 0,
      prev: 0,
      a: [0, 0, 0, 0, 0, 0],
      blinkStart: -1,
      nextBlink: 2 + Math.random() * 4,
      jitter: 0,
      nextJitter: 0,
      springs: createSpringBank(),
      lastHairId: st.hair,
    };
    return {
      state: st,
      anim,
      configure(patch = {}) {
        if (patch.expression && PIXEL_PRESETS[patch.expression]) {
          const pr = PIXEL_PRESETS[patch.expression];
          st.expression = patch.expression;
          st.mouthPose = pr.mouth;
          st.eyePose = pr.eye;
          st.browL = pr.browL;
          st.browR = pr.browR;
          st.pupilRadius = pr.pupilRadius;
        }
        Object.assign(st, patch);
      },
    };
  }

  function setPilots(statesArray) {
    pilots.length = 0;
    for (const s of statesArray) pilots.push(createPilotSlot(s));
    return pilots;
  }

  function renderPilotInViewport(slot, vp, ms, aimArg) {
    const st = slot.state;
    const an = slot.anim;
    const { X = 0, Y = 0, U = X, V = Y } = aimArg || {};

    const dt = an.prev ? Math.min(60, Math.max(0, ms - an.prev)) : 0;
    an.prev = ms;
    an.time += dt / 1000;

    const z = Number(st.delay) / 42;
    const smooth = (i, v, tau) => (an.a[i] += (v - an.a[i]) * (z ? 1 - Math.exp(-dt / (tau * z)) : 1));

    const amp = clamp(Number(st.amp) / 100, 0, 1.25);
    const headLen = Math.max(1, Math.hypot(U, V));
    const gazeLen = Math.max(1, Math.hypot(X, Y));
    const x = smooth(0, U / headLen, 116) * amp;
    const y = smooth(1, V / headLen, 116) * amp;
    const h = smooth(2, U / headLen, 173) * amp;
    const v = smooth(3, V / headLen, 173) * amp;
    const bx = smooth(4, X / gazeLen, 36) * amp;
    const by = smooth(5, Y / gazeLen, 36) * amp;

    if (st.blink && an.time >= an.nextBlink) {
      an.blinkStart = an.time;
      an.nextBlink = an.time + 2 + Math.random() * 4;
    }
    if (ms > an.nextJitter) {
      an.jitter = Math.random() * 1.5 - 0.75; // 540×720
      an.nextJitter = ms + 620 + Math.random() * 1050;
    }

    const breath = st.idle ? Math.sin(an.time * 2.1) : 0;
    const closed = Boolean(st.blink) && an.time - an.blinkStart < 0.1;
    const yaw2 = x * x;
    const pitch2 = y * y;
    const roll = 0.5 * h + 0.7 * (x - h);

    const halfOpen = st.eyePose === 'narrow';
    const reachY = halfOpen ? 3 : st.eyePose === 'wide' ? 7.5 : 5;
    const offsetX = 11 * bx - 3 * x + (st.sacc ? an.jitter : 0);
    const offsetY = (halfOpen ? 3.5 : 5.5) * by - y;
    const limit = Math.max(1, Math.hypot(offsetX / 13.5, offsetY / reachY));
    const gazeX = offsetX / limit;
    const gazeY = offsetY / limit;
    const lagX = x - h;
    const lagY = y - v;

    const face = find('faces', st.face);
    const hair = find('hair', st.hair);
    const eyes = find('eyes', st.eyes);
    const brows = find('brows', st.brows);
    const nose = find('noses', st.nose);
    const mouth = find('mouths', st.mouth);
    const ears = find('ears', st.ears);
    const neck = find('necks', st.neck);
    const suit = find('suits', st.suit);

    const skinRgb = hexToRgb(st.skin);
    const suitRgb = hexToRgb(st.suitColor || '#ffae0e');
    const suitSecRgb = hexToRgb(st.suitSecondary || '#231f28');
    const hairRgb = hexToRgb(st.hairColor);
    const secRgb  = hexToRgb(st.secondary);
    const tertRgb = hexToRgb(st.tertiary);
    const mat1    = resolveMaterialColor(st, 1);
    const mat2    = resolveMaterialColor(st, 2);
    const mat3    = resolveMaterialColor(st, 3);
    const irisRgb = hexToRgb(st.iris);
    const rimRgb  = hexToRgb(st.rim);
    const bgRgb   = hexToRgb(st.bg);
    const leftSide = Boolean(Number(st.side));

    const common = {
      secRgb, tertRgb, mat1, mat2, mat3, rimRgb,
      contrast: st.contrast / 100,
      gloss: st.gloss / 100,
      power: st.power / 100,
      density: st.density / 100,
      showShade: st.showShade,
      showShine: st.showShine,
      showRim: st.showRim,
      showInk: st.showInk,
      includeRim: true,
      mirrorRim: leftSide,
      inspectChannel: st.inspectChannel || null,
    };

    // 1. Fundo
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(vp[0], vp[1], vp[2], vp[3]);
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(vp[0], vp[1], vp[2], vp[3]);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    const bgModeNum = st.bgMode === 'dark' ? 1 : st.bgMode === 'light' ? 2 : st.bgMode === 'checker' ? 3 : 0;
    if (st.showBg || bgModeNum > 0) {
      gl.disable(gl.BLEND);
      gl.useProgram(bgP.prog);
      gl.uniformMatrix3fv(bgP.u.uMat, false, ID_MAT);
      gl.uniform4fv(bgP.u.uRect, FULL_RECT);
      gl.uniform1f(bgP.u.uFlipY, 1.0);
      gl.uniform1f(bgP.u.uUseMesh, 0.0);
      gl.uniform3fv(bgP.u.uBg, bgRgb);
      gl.uniform1f(bgP.u.uBgMode, bgModeNum);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }

    // Matrizes 2.5D exatas em 540×720
    const skullMat = matMul(
      matTranslate(9 * x, 7 * y + breath),
      matAround(270, 315, matMul(
        matMul(matRotate(roll), matSkewX(2 * x)),
        matScale(1 - 0.018 * yaw2, 1 + 0.011 * y - 0.014 * pitch2)
      ))
    );

    const hairStyleFit = matFit(hair?.fit, 270, 260);
    const hairPieces = (hair?.pieces || []).slice().sort((a, b) => (a.order || 0) - (b.order || 0));
    const motionRigs = hair?.motion?.rigs || [];
    const dtSec = dt / 1000;

    // Reseta molas ao trocar de cabelo ou desligar física
    if (an.lastHairId !== hair?.id || !st.hairPhysics) {
      an.springs.clear();
      an.lastHairId = hair?.id;
    }

    // Avança molas amortecidas somente com pose/inércia da cabeça (nunca piscada ou olhar isolado!)
    const headInput = { x, y, lagX, lagY };
    const debugQueue = [];

    function renderHairPlane(plane) {
      const list = hairPieces.filter((p) => p.plane === plane);
      if (!list.length) return;
      const isBack = plane === 'back';
      // Matriz rígida clássica (para peças sem guia ou com física desligada)
      let rigidM = matMul(
        skullMat,
        isBack
          ? matHair(-0.052 * x - 0.063 * lagX, -0.015 * y - 0.018 * lagY)
          : matHair(0.033 * x - 0.046 * lagX, 0.027 * y - 0.025 * lagY)
      );
      // Matriz com paralaxe estática pura (sem inércia dupla!) para peças com malha+mola
      let meshM = matMul(
        skullMat,
        isBack
          ? matHair(-0.032 * x, -0.010 * y)
          : matHair(0.022 * x, 0.016 * y)
      );
      if (hairStyleFit) {
        rigidM = matMul(rigidM, hairStyleFit);
        meshM = matMul(meshM, hairStyleFit);
      }

      for (const piece of list) {
        const pieceRigs = motionRigs.filter((r) => r.piece === piece.id);
        if (pieceRigs.length) {
          const mesh = getOrBuildMesh(hair.id, piece, pieceRigs);
          const springStates = pieceRigs.map((rig, idx) => {
            const key = `${piece.id}#${idx}`;
            let ss = an.springs.get(key);
            if (!ss) { ss = { dx: 0, dy: 0, vx: 0, vy: 0 }; an.springs.set(key, ss); }
            return st.hairPhysics ? stepRigSpring(ss, rig, dtSec, headInput) : ss;
          });
          // Compensação de raiz entre planos: zera fresta na junção superior (y ≈ 180)
          const rootComp = isBack ? [0.054 * x * 90 * 0.25, 0] : [0, 0];
          deformPieceMesh(mesh, springStates, Boolean(st.hairPhysics), rootComp);

          const useM = st.hairPhysics ? meshM : rigidM;
          drawPackedRigid(piece, useM, 1.0, { ...common, baseRgb: hairRgb }, mesh);
          if (st.showMeshDebug) {
            const [rx, ry, rw, rh] = piece.rect;
            const lf = matFit(piece.fit, rx + rw * 0.5, ry + rh * 0.5);
            debugQueue.push({ mesh, mat: lf ? matMul(useM, lf) : useM });
          }
        } else {
          drawPackedRigid(piece, rigidM, 1.0, { ...common, baseRgb: hairRgb });
        }
      }
    }

    const viewMode = st.viewMode || 'full'; // 'full' | 'front' | 'back' | 'dummy'
    const onlyBack = viewMode === 'back';
    const onlyFront = viewMode === 'front';
    const isDummy = viewMode === 'dummy';

    // 2. Cabelo traseiro (`plane === 'back'`)
    if (!onlyFront) renderHairPlane('back');

    // Se modo for só Front ou só Back (inspeção isolada de plano do cabelo), pula anatomia!
    if (onlyFront) {
      renderHairPlane('front');
      for (const item of debugQueue) drawMeshDebugOverlay(item.mesh, item.mat);
      return;
    }
    if (onlyBack) {
      for (const item of debugQueue) drawMeshDebugOverlay(item.mesh, item.mat);
      return;
    }

    // No modo Dummy 38% (igual à revisão do agente!), pinta a anatomia em ciano semitransparente!
    const bodySkinRgb = isDummy ? [0.22, 0.88, 0.96] : skinRgb;
    const bodyOpts = isDummy
      ? { ...common, baseRgb: bodySkinRgb, showShade: false, showShine: false, showRim: false, inspectChannel: null }
      : { ...common, baseRgb: bodySkinRgb, inspectChannel: null };

    // 3. Pescoço separado (pulado automaticamente quando o Macacão já inclui pescoço unificado!)
    const suitIncludesNeck = Boolean(suit?.includesNeck);
    if (!suitIncludesNeck && neck?.packs) {
      let neckM = matMul(matTranslate(2 * h, 2.25 * breath + y), matAround(270, 620, matSkewX(-2.8 * x)));
      const nf = matFit(neck.fit, 270, 560);
      if (nf) neckM = matMul(neckM, nf);
      drawPackedRigid(neck, neckM, 1.0, bodyOpts);
    }

    // 4. Macacão / Uniforme da equipe (com malha 2.5D de torção no pescoço quando `includesNeck: true`!)
    if (suit?.packs) {
      let torsoM = matTranslate(1.5 * h, 3 * breath);
      const tf = matFit(suit.fit, 270, 620);
      if (tf) torsoM = matMul(torsoM, tf);
      const isLegacySkinTorso = String(suit.id || '').endsWith('_torso');
      let suitOpts;
      if (isLegacySkinTorso) {
        suitOpts = bodyOpts;
      } else if (suitIncludesNeck) {
        // Unificado: `base` = pele do pescoço, `secondary` = macacão principal, `tertiary` = faixa do macacão!
        suitOpts = {
          ...bodyOpts,
          baseRgb: isDummy ? bodySkinRgb : skinRgb,
          secRgb:  isDummy ? bodySkinRgb : suitRgb,
          tertRgb: isDummy ? bodySkinRgb : suitSecRgb,
        };
      } else {
        suitOpts = { ...bodyOpts, baseRgb: isDummy ? bodySkinRgb : suitRgb, secRgb: isDummy ? bodySkinRgb : suitSecRgb };
      }

      if (suitIncludesNeck) {
        const tMesh = deformTorsoNeckMesh(getOrBuildTorsoMesh(suit), suit, x, y, breath);
        drawPackedRigid(suit, torsoM, 1.0, suitOpts, tMesh);
        if (st.showMeshDebug) debugQueue.push({ mesh: tMesh, mat: torsoM });
      } else {
        drawPackedRigid(suit, torsoM, 1.0, suitOpts);
      }
    }

    // 5. Orelhas atrás da face (1 draw call cada!)
    const earFit = matFit(ears?.fit, 270, 337);
    for (let i = 0; i < 2; i++) {
      const earPiece = i === 0 ? ears?.left : ears?.right;
      if (!earPiece?.packs) continue;
      const d = i ? -1 : 1;
      const near = d * x;
      let earM = matMul(
        skullMat,
        matMul(matTranslate(-5.5 * x, -9 * y), matAround(i ? 398.5 : 141.5, 337, matScale(1 + 0.13 * near, 1)))
      );
      if (earFit) earM = matMul(earM, earFit);
      drawPackedRigid(earPiece, earM, 1.0, {
        ...bodyOpts,
        includeRim: !isDummy && (i === 0 ? leftSide : !leftSide),
        rimOverride: i === 0 && leftSide ? ears?.right : null,
        mirrorRim: i === 0,
      });
    }

    // 6. Cabeça + Facial em fboB (1 draw call por órgão com OVERLAY real!)
    if (face?.packs) {
      if (isDummy) {
        let headOutMat = skullMat;
        const hf = matFit(face.fit, 270, 315);
        if (hf) headOutMat = matMul(headOutMat, hf);
        drawPackedRigid(face, headOutMat, 1.0, bodyOpts);
      } else {
      gl.bindFramebuffer(gl.FRAMEBUFFER, fboB.fbo);
      gl.disable(gl.SCISSOR_TEST);
      gl.viewport(0, 0, CANVAS_W, CANVAS_H);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);

      // 6A. Cabeça base + shade + shine + ink em fboB (sem rim ainda!)
      drawPackedRigid(face, ID_MAT, -1.0, {
        ...common,
        baseRgb: skinRgb,
        includeRim: false,
        inspectChannel: null,
      });

      // Copia fboB -> fboA (snapshot exato da pele para OVERLAY de olhos, nariz e boca!)
      gl.bindFramebuffer(gl.FRAMEBUFFER, fboA.fbo);
      gl.viewport(0, 0, CANVAS_W, CANVAS_H);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.disable(gl.BLEND);
      gl.useProgram(copyP.prog);
      gl.uniformMatrix3fv(copyP.u.uMat, false, ID_MAT);
      gl.uniform4fv(copyP.u.uRect, FULL_RECT);
      gl.uniform1f(copyP.u.uFlipY, -1.0);
      gl.uniform1f(copyP.u.uUseMesh, 0.0);
      bindTex(0, fboB.tex);
      gl.uniform1i(copyP.u.uTex, 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      // Volta para fboB para desenhar o facial
      gl.bindFramebuffer(gl.FRAMEBUFFER, fboB.fbo);
      gl.viewport(0, 0, CANVAS_W, CANVAS_H);

      const facialMat = matMul(
        matTranslate(16 * x, 8.5 * y),
        matAround(270, 315, matMul(
          matSkewX(-1.45 * x),
          matScale(1 - 0.054 * yaw2, 1 - 0.039 * y - 0.022 * pitch2)
        ))
      );

      // 6B. Olhos (1 draw call por olho!)
      // Se `eyes.includesBrows` for true, usa as 6 poses de expressão (`neutral..insane`) e pula `brows`!
      const eyePoseKey = eyes?.includesBrows ? (st.mouthPose || 'neutral') : (st.eyePose || 'open');
      const eyePoseData = eyes?.poses?.[eyePoseKey] || eyes?.poses?.neutral || eyes?.poses?.open;
      const blinkPoseData = eyes?.poses?.blink;
      const irisR = eyes?.irisRadius || 10.5;
      const pupR = st.pupilRadius || 7;
      const eyeFit = matFit(eyes?.fit, 270, 313);

      for (let i = 0; i < 2; i++) {
        const sideKey = i === 0 ? 'left' : 'right';
        const smartBlink = closed && Boolean(eyes?.includesBrows);
        const ed = (closed && !smartBlink) ? blinkPoseData?.[sideKey] : eyePoseData?.[sideKey];
        if (!ed?.packs?.length) continue;
        const t0 = ensureTex(ed.packs[0]);
        const t1 = ed.packs[1] ? ensureTex(ed.packs[1]) : null;
        if (!t0) continue;

        const d = i ? -1 : 1;
        const near = d * x;
        const width = 1 + 0.095 * near - 0.04 * yaw2;
        let orbMat = matMul(facialMat, matAround(ed.cx, ed.cy, matScale(width, 1)));
        if (eyeFit) orbMat = matMul(orbMat, eyeFit);

        const slots = roleSlotsOf(ed.packs, ['sclera', 'upperShadow', 'shade', 'shine', 'ink']);
        setBlendNormal();
        gl.useProgram(eyeP.prog);
        gl.uniformMatrix3fv(eyeP.u.uMat, false, orbMat);
        gl.uniform4fv(eyeP.u.uRect, ed.rect);
        gl.uniform1f(eyeP.u.uFlipY, -1.0);
        gl.uniform1f(eyeP.u.uUseMesh, 0.0);
        bindTex(0, t0);       gl.uniform1i(eyeP.u.uPack0, 0);
        bindTex(1, t1);       gl.uniform1i(eyeP.u.uPack1, 1);
        bindTex(2, fboA.tex); gl.uniform1i(eyeP.u.uDstTex, 2);
        gl.uniform4f(eyeP.u.uSlotsA, slots[0], slots[1], slots[2], slots[3]);
        gl.uniform1f(eyeP.u.uInkSlot, slots[4]);
        gl.uniform2f(eyeP.u.uCenter, ed.cx, ed.cy);
        gl.uniform2f(eyeP.u.uGaze, gazeX, gazeY);
        gl.uniform1f(eyeP.u.uInvWidth, width);
        gl.uniform1f(eyeP.u.uIrisR, irisR);
        gl.uniform1f(eyeP.u.uPupilR, pupR);
        gl.uniform3fv(eyeP.u.uIrisCol, irisRgb);
        gl.uniform1f(eyeP.u.uContrast, st.showShade ? clamp(0.56 * common.contrast, 0, 1) : 0);
        gl.uniform1f(eyeP.u.uGloss,    st.showShine ? clamp(0.62 * common.gloss, 0, 1) : 0);
        gl.uniform1f(eyeP.u.uIncludeInk, st.showInk ? 1 : 0);
        gl.uniform1f(eyeP.u.uBlinkOnly, (closed && !smartBlink) ? 1 : 0);
        gl.uniform1f(eyeP.u.uEyelidClose, smartBlink ? 1 : 0);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

        // Na piscada inteligente (olhos+sobrancelha), cola só o risquinho de pálpebra fechada (`blink_ink`) por cima!
        if (smartBlink && blinkPoseData?.[sideKey]?.packs?.length) {
          const bd = blinkPoseData[sideKey];
          const bt0 = ensureTex(bd.packs[0]);
          if (bt0) {
            const bSlots = roleSlotsOf(bd.packs, ['ink']);
            gl.uniform4fv(eyeP.u.uRect, bd.rect);
            bindTex(0, bt0); gl.uniform1i(eyeP.u.uPack0, 0);
            gl.uniform1f(eyeP.u.uInkSlot, bSlots[0]);
            gl.uniform1f(eyeP.u.uBlinkOnly, 1.0);
            gl.uniform1f(eyeP.u.uEyelidClose, 0.0);
            gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
          }
        }
      }

      // 6C. Sobrancelhas (1 draw call por lado — pulado automaticamente quando o olho já inclui sobrancelha!)
      if (st.showInk && !eyes?.includesBrows && brows?.poses) {
        const bL = brows.poses[st.browL]?.left || brows.poses.neutral?.left;
        const bR = brows.poses[st.browR]?.right || brows.poses.neutral?.right;
        const browFit = matFit(brows.fit, 270, 287);
        for (let i = 0; i < 2; i++) {
          const bp = i === 0 ? bL : bR;
          if (!bp?.packs?.length) continue;
          const d = i ? -1 : 1;
          const near = d * x;
          const width = 1 + 0.095 * near - 0.04 * yaw2;
          let bm = matMul(facialMat, matAround(i ? 342.5 : 197.5, 287, matScale(width, 1)));
          if (browFit) bm = matMul(bm, browFit);
          drawPackedRigid(bp, bm, -1.0, {
            ...common,
            baseRgb: [0.0627, 0.0431, 0.0745],
            includeRim: false,
            inspectChannel: null,
          });
        }
      }

      // 6D. Boca (1 ÚNICO DRAW CALL com lip multiply + overlay real + interior!)
      const mPose = mouth?.poses?.[st.mouthPose] || mouth?.poses?.neutral;
      if (mPose?.packs?.length) {
        const t0 = ensureTex(mPose.packs[0]);
        const t1 = mPose.packs[1] ? ensureTex(mPose.packs[1]) : null;
        const t2 = mPose.packs[2] ? ensureTex(mPose.packs[2]) : null;
        if (t0) {
          let snoutMat = matMul(
            facialMat,
            matMul(matTranslate(-3.5 * x, 1.5 * y), matAround(270, 450.5, matScale(1 - 0.043 * yaw2, 1 - 0.024 * pitch2)))
          );
          const mf = matFit(mouth.fit, 270, 450.5);
          if (mf) snoutMat = matMul(snoutMat, mf);

          const slots = roleSlotsOf(mPose.packs, ['lip', 'cavity', 'teeth', 'tongue', 'shade', 'shine', 'ink', 'hatch']);
          const lipCol = hexToRgb(st.lipEnabled ? st.lipColor : (mouth?.naturalLip || '#b85c4a'));
          const lipOp = st.lipEnabled ? 0.72 : (mouth?.naturalLip ? 0.36 : 0.25);

          setBlendNormal();
          gl.useProgram(mouthP.prog);
          gl.uniformMatrix3fv(mouthP.u.uMat, false, snoutMat);
          gl.uniform4fv(mouthP.u.uRect, mPose.rect);
          gl.uniform1f(mouthP.u.uFlipY, -1.0);
          gl.uniform1f(mouthP.u.uUseMesh, 0.0);
          bindTex(0, t0);       gl.uniform1i(mouthP.u.uPack0, 0);
          bindTex(1, t1);       gl.uniform1i(mouthP.u.uPack1, 1);
          bindTex(2, t2);       gl.uniform1i(mouthP.u.uPack2, 2);
          bindTex(3, fboA.tex); gl.uniform1i(mouthP.u.uDstTex, 3);
          gl.uniform4f(mouthP.u.uSlotsA, slots[0], slots[1], slots[2], slots[3]);
          gl.uniform4f(mouthP.u.uSlotsB, slots[4], slots[5], slots[6], slots[7]);
          gl.uniform3fv(mouthP.u.uLipCol, lipCol);
          gl.uniform1f(mouthP.u.uLipOp, lipOp);
          gl.uniform1f(mouthP.u.uContrast, st.showShade ? clamp(0.56 * common.contrast, 0, 1) : 0);
          gl.uniform1f(mouthP.u.uGloss,    st.showShine ? clamp(0.62 * common.gloss, 0, 1) : 0);
          gl.uniform1f(mouthP.u.uDensity,  st.showInk ? clamp(common.density, 0, 1) : 0);
          gl.uniform1f(mouthP.u.uIncludeInk, st.showInk ? 1 : 0);
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        }
      }

      // 6E. Nariz (1 ÚNICO DRAW CALL com OVERLAY real sobre a pele!)
      if (nose?.packs?.length) {
        const t0 = ensureTex(nose.packs[0]);
        if (t0) {
          let noseMat = matMul(
            facialMat,
            matAround(270, 321, matMul(matSkewX(5.9 * x), matScale(1 - 0.025 * yaw2, 1 + 0.042 * y)))
          );
          const nfit = matFit(nose.fit, 270, 360);
          if (nfit) noseMat = matMul(noseMat, nfit);

          const slots = roleSlotsOf(nose.packs, ['shade', 'shine', 'ink']);
          setBlendNormal();
          gl.useProgram(noseP.prog);
          gl.uniformMatrix3fv(noseP.u.uMat, false, noseMat);
          gl.uniform4fv(noseP.u.uRect, nose.rect);
          gl.uniform1f(noseP.u.uFlipY, -1.0);
          gl.uniform1f(noseP.u.uUseMesh, 0.0);
          bindTex(0, t0);       gl.uniform1i(noseP.u.uPack0, 0);
          bindTex(1, fboA.tex); gl.uniform1i(noseP.u.uDstTex, 1);
          gl.uniform3f(noseP.u.uSlots, slots[0], slots[1], slots[2]);
          gl.uniform1f(noseP.u.uContrast, st.showShade ? clamp(0.56 * common.contrast, 0, 1) : 0);
          gl.uniform1f(noseP.u.uGloss,    st.showShine ? clamp(0.62 * common.gloss, 0, 1) : 0);
          gl.uniform1f(noseP.u.uIncludeInk, st.showInk ? 1 : 0);
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        }
      }

      // 6F. Blit final da cabeça na tela com skullMat + rim em OVERLAY real + clip pela silhueta!
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(vp[0], vp[1], vp[2], vp[3]);
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(vp[0], vp[1], vp[2], vp[3]);
      setBlendNormal();

      const ht0 = ensureTex(face.packs[0]);
      const ht1 = face.packs[1] ? ensureTex(face.packs[1]) : null;
      const headSlots = roleSlotsOf(face.packs, ['base', 'ink', 'rim']);
      let headOutMat = skullMat;
      const hf = matFit(face.fit, 270, 315);
      if (hf) headOutMat = matMul(headOutMat, hf);

      gl.useProgram(headP.prog);
      gl.uniformMatrix3fv(headP.u.uMat, false, headOutMat);
      gl.uniform4fv(headP.u.uRect, FULL_RECT);
      gl.uniform1f(headP.u.uFlipY, 1.0);
      gl.uniform1f(headP.u.uUseMesh, 0.0);
      bindTex(0, fboB.tex); gl.uniform1i(headP.u.uHeadTex, 0);
      bindTex(1, ht0);      gl.uniform1i(headP.u.uPack0, 1);
      bindTex(2, ht1);      gl.uniform1i(headP.u.uPack1, 2);
      gl.uniform4fv(headP.u.uHeadRect, face.rect);
      gl.uniform3f(headP.u.uSlots, headSlots[0], headSlots[1], headSlots[2]);
      gl.uniform3fv(headP.u.uRimCol, rimRgb);
      gl.uniform1f(headP.u.uPower, st.showRim ? clamp(0.85 * common.power, 0, 1) : 0);
      gl.uniform1f(headP.u.uMirrorRim, leftSide ? 1 : 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
    }

    // 7. Cabelo frontal (`plane === 'front'`)
    renderHairPlane('front');

    // 8. Debug overlay de malha + guias (quando ativado no Lab!)
    for (const item of debugQueue) {
      drawMeshDebugOverlay(item.mesh, item.mat);
    }
  }

  function renderGrid(cols, rows, ms, aimForIndex) {
    if (destroyed || !pilots.length) return;
    const cw = canvas.width;
    const ch = canvas.height;
    const cellW = Math.floor(cw / cols);
    const cellH = Math.floor(ch / rows);

    for (let i = 0; i < pilots.length && i < cols * rows; i++) {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const vx = col * cellW;
      const vy = ch - (row + 1) * cellH;
      const aim = typeof aimForIndex === 'function' ? aimForIndex(i) : aimForIndex;
      renderPilotInViewport(pilots[i], [vx, vy, cellW, cellH], ms, aim);
    }
    gl.disable(gl.SCISSOR_TEST);
  }

  function getStats() {
    const fboBytes = CANVAS_W * CANVAS_H * 4 * 2 + canvas.width * canvas.height * 4;
    return {
      texCount: gpuTexCount,
      texVramBytes: gpuTexBytes,
      fboVramBytes: fboBytes,
      totalVramBytes: gpuTexBytes + fboBytes,
    };
  }

  function destroy() {
    destroyed = true;
    for (const rec of texCache.values()) {
      if (rec.tex) gl.deleteTexture(rec.tex);
    }
    texCache.clear();
    gl.deleteTexture(emptyTex);
    gl.deleteTexture(fboA.tex);
    gl.deleteTexture(fboB.tex);
    gl.deleteFramebuffer(fboA.fbo);
    gl.deleteFramebuffer(fboB.fbo);
    gl.deleteBuffer(quadBuf);
    gl.deleteBuffer(meshVertBuf);
    gl.deleteBuffer(meshIdxBuf);
    gl.deleteBuffer(debugBuf);
    meshCache.clear();
  }

  return {
    setPilots,
    getPilots: () => pilots,
    renderGrid,
    releaseTexture,
    clearMeshCache: () => { meshCache.clear(); torsoMeshCache.clear(); },
    getStats,
    destroy,
  };
}
