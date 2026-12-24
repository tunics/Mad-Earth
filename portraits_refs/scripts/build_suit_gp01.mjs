/**
 * Extrai as 8 camadas do Macacão GP + Pescoço Unificado (`includesNeck: true`, escala close-up 540×720):
 * - `base`:      pele do pescoço (recolorível com `Pele`!)
 * - `secondary`: tecido principal do macacão (recolorível com `Macacão`!)
 * - `tertiary`:  faixas laterais e detalhe da gola (recolorível com `Faixa Mac.`!)
 * - `material1`: zíper central, fivelas da gola e rebites (acabamentos oficiais `Material 1`!)
 * - `shade` + `shine` (overlay painterly) + `rim` (luz lateral dinâmica direita) + `ink` (traço HQ/halftone).
 *
 * Empacota em RGB lossless WebP (A=255), valida bit-a-bit e registra `macacao_gp_01` no catalog.json.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import {
  CANVAS_W,
  CANVAS_H,
  CANONICAL_MASK_ORDER,
  packPieceMasks,
  verifyRoundTrip,
} from '../../game/public/portraits-pixel/engine/packer.js';

const require = createRequire(
  'D:/Users/81358067/.gemini/antigravity/brain/6a2eb8c1-c82c-43e9-a496-a02f6aa94ca0/scratch/resvg_tool/package.json'
);
const sharp = require('sharp');

const ROOT = 'd:/Users/81358067/Desktop/Mad Earth/Mad-Earth';
const SRC_IMG = 'D:/Users/81358067/.gemini/antigravity/brain/6a2eb8c1-c82c-43e9-a496-a02f6aa94ca0/valkyrie_neck_shoulders_suit_1798138236722.jpg';
const REF_DIR = path.join(ROOT, 'portraits_refs/macacao_gp_01');
const OUT_ROOT = path.join(ROOT, 'game/public/portraits-pixel');
const CAT_PATH = path.join(OUT_ROOT, 'catalog.json');

fs.mkdirSync(REF_DIR, { recursive: true });
fs.copyFileSync(SRC_IMG, path.join(REF_DIR, 'source_unified.jpg'));

async function main() {
  // 1. Enquadramento de CLOSE-UP ADULTO real (casado com Brawler HQ e Valkyrie HQ):
  //    - Lê o master de alta resolução (864×1152) e aplica um mapeamento anatômico suave C²:
  //      • Pescoço (y <= 490): largura natural adulta (~1.05× -> ~168 px, encaixa sob Valkyrie e Brawler sem sobrar!).
  //      • Gola + Peito + Ombros (y >= 540): escala de close-up real (~1.56× horizontal, ~1.30× vertical),
  //        empurrando as ombreiras largas para fora das bordas x=0 e x=540 (zero axila/ombro mirrado de "Funko Pop"!)
  //      • Lift suave nas laterais (|dx| -> +22 px) para silhueta atlética alta acima do ombro nu.
  const srcObj = await sharp(SRC_IMG).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const srcBuf = srcObj.data;
  const SW = srcObj.info.width;
  const SH = srcObj.info.height;
  const toSrcX = SW / CANVAS_W; // 1.6
  const toSrcY = SH / CANVAS_H; // 1.6

  const smoothstep = (e0, e1, x) => {
    const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
    return t * t * (3 - 2 * t);
  };

  // Amostragem bilinear de alta qualidade no master 864×1152
  const sampleBilinear = (fx, fy, out, off) => {
    const x0 = Math.max(0, Math.min(SW - 1, Math.floor(fx)));
    const y0 = Math.max(0, Math.min(SH - 1, Math.floor(fy)));
    const x1 = Math.min(SW - 1, x0 + 1);
    const y1 = Math.min(SH - 1, y0 + 1);
    const tx = Math.max(0, Math.min(1, fx - x0));
    const ty = Math.max(0, Math.min(1, fy - y0));
    const i00 = (y0 * SW + x0) * 4;
    const i10 = (y0 * SW + x1) * 4;
    const i01 = (y1 * SW + x0) * 4;
    const i11 = (y1 * SW + x1) * 4;
    for (let c = 0; c < 3; c++) {
      const top = srcBuf[i00 + c] * (1 - tx) + srcBuf[i10 + c] * tx;
      const bot = srcBuf[i01 + c] * (1 - tx) + srcBuf[i11 + c] * tx;
      out[off + c] = Math.round(top * (1 - ty) + bot * ty);
    }
    out[off + 3] = 255;
  };

  const N = CANVAS_W * CANVAS_H;
  const data = Buffer.alloc(N * 4);
  // Alinhamento vertical: ancora a base do pescoço/gola (y_src ≈ 535 @ 540×720) em y_dst = 540
  const ANCHOR_Y_DST = 545;
  const ANCHOR_Y_SRC = 532;
  const SCALE_Y = 1.24;

  for (let y = 0; y < CANVAS_H; y++) {
    // Transição suave da largura: pescoço atlético unissex (1.07×) -> gola firme (1.30×) -> ombros largos adultos (1.64×)
    const tShoulder = smoothstep(495, 625, y);
    const sxY = 1.07 + (1.64 - 1.07) * tShoulder;
    for (let x = 0; x < CANVAS_W; x++) {
      const dx = x - CANVAS_W * 0.5;
      const adx = Math.abs(dx) / (CANVAS_W * 0.5); // 0 no centro .. 1 nas bordas
      // Amplia suavemente as laterais dos ombros para fora do quadro (ombros amplos e planos de close-up)
      const sx = sxY * (1.0 + 0.12 * smoothstep(0.30, 1.0, adx) * tShoulder);
      const u540 = CANVAS_W * 0.5 + dx / sx;

      // Levanta sutilmente os ombros nas extremidades para ficar alto e atlético (acima do dummy nu)
      const shoulderLift = 32 * smoothstep(0.32, 1.0, adx) * smoothstep(540, 625, y);
      const v720 = ANCHOR_Y_SRC + ((y + shoulderLift) - ANCHOR_Y_DST) / SCALE_Y;

      const fx = u540 * toSrcX;
      const fy = v720 * toSrcY;
      const off = (y * CANVAS_W + x) * 4;
      if (fx < 0 || fx >= SW - 1 || fy < 0 || fy >= SH - 1) {
        data[off] = 255; data[off + 1] = 255; data[off + 2] = 255; data[off + 3] = 255;
      } else {
        sampleBilinear(fx, fy, data, off);
      }
    }
  }

  // 2. Flood-fill do fundo branco puro #FFFFFF externo (limpa também halo claro 1px do JPEG/bilinear)
  const bg = new Uint8Array(N);
  const isNearWhite = (i) => {
    const p = i * 4;
    const r = data[p], g = data[p + 1], b = data[p + 2];
    return r > 218 && g > 218 && b > 218 && Math.max(r, g, b) - Math.min(r, g, b) < 26;
  };
  const queue = new Int32Array(N);
  let qh = 0, qt = 0;
  const push = (idx) => {
    if (!bg[idx] && isNearWhite(idx)) { bg[idx] = 1; queue[qt++] = idx; }
  };
  for (let x = 0; x < CANVAS_W; x++) { push(x); push((CANVAS_H - 1) * CANVAS_W + x); }
  for (let y = 0; y < CANVAS_H; y++) { push(y * CANVAS_W); push(y * CANVAS_W + CANVAS_W - 1); }
  while (qh < qt) {
    const cur = queue[qh++];
    const x = cur % CANVAS_W;
    const y = (cur - x) / CANVAS_W;
    if (x > 0) push(cur - 1);
    if (x < CANVAS_W - 1) push(cur + 1);
    if (y > 0) push(cur - CANVAS_W);
    if (y < CANVAS_H - 1) push(cur + CANVAS_W);
  }

  // Corta o topo do cilindro oval acima de y=430 (onde o queixo/cabeça sempre cobre)
  // removendo a linha preta da tampa oval para nunca aparecer sob o queixo!
  const NECK_CUT_Y = 430;
  const fgAlpha = new Uint8Array(N);
  for (let y = 0; y < CANVAS_H; y++) {
    for (let x = 0; x < CANVAS_W; x++) {
      const i = y * CANVAS_W + x;
      if (bg[i] || y < NECK_CUT_Y) { fgAlpha[i] = 0; continue; }
      const p = i * 4;
      const lum = 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2];
      const touchesBg =
        (x > 0 && bg[i - 1]) || (x < CANVAS_W - 1 && bg[i + 1]) ||
        (y > 0 && bg[i - CANVAS_W]) || (y < CANVAS_H - 1 && bg[i + CANVAS_W]);
      if (touchesBg && lum > 110) {
        // Zera pixels claros de anti-alias externo fora do traço preto (elimina halo vermelho na borda!)
        fgAlpha[i] = lum > 165 ? 0 : Math.max(0, Math.min(255, Math.round((165 - lum) * 4.5)));
      } else {
        fgAlpha[i] = 255;
      }
    }
  }

  // 3. Segmentação por função:
  //    - `base`: pele do pescoço (região central y < 635 e x entre 178..362, tom pêssego/terracota menos amarelo)
  //    - `tertiary`: azul cobalto (faixas/gola) + pequenos detalhes escuros das axilas -> faixa do macacão
  //    - `material1`: ciano-prata (zíper, fivelas da gola, rebites)
  //    - `secondary`: amarelo/âmbar principal do macacão
  //    - `shade`, `shine`, `rim`, `ink`
  const mBase  = new Uint8Array(N);
  const mSec   = new Uint8Array(N);
  const mTert  = new Uint8Array(N);
  const mMat1  = new Uint8Array(N);
  const mShade = new Uint8Array(N);
  const mShine = new Uint8Array(N);
  const mRim   = new Uint8Array(N);
  const mInk   = new Uint8Array(N);

  const quant = (v, step) => (v < 16 ? 0 : Math.min(255, Math.round(v / step) * step));

  // Primeiro marca pixels de pele do pescoço por flood-fill a partir do centro do pescoço (270, 500)
  // -> separação 100% cirúrgica entre pele pêssego e tecido amarelo do macacão!
  const isSkin = new Uint8Array(N);
  const isSkinColor = (i) => {
    const p = i * 4;
    const r = data[p], g = data[p + 1], b = data[p + 2];
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    if (lum < 55) return false; // para no contorno preto da gola!
    if (b > g + 6 || b > r - 18) return false; // exclui azul e ciano!
    // Amarelo vivo do macacão tem g muito alto e b muito baixo (g - b > 85 e r > 205 e g > 145)
    if (r > 205 && g > 145 && (g - b) > 85) return false;
    return (r > g + 16) && (g >= b + 4);
  };
  let sqh = 0, sqt = 0;
  const squeue = new Int32Array(N);
  const spush = (x, y) => {
    if (x < 145 || x > 395 || y < NECK_CUT_Y || y > 690) return;
    const idx = y * CANVAS_W + x;
    if (!isSkin[idx] && fgAlpha[idx] > 32 && isSkinColor(idx)) {
      isSkin[idx] = 1;
      squeue[sqt++] = idx;
    }
  };
  for (let y = 455; y <= 590; y += 5) spush(270, y);
  while (sqh < sqt) {
    const cur = squeue[sqh++];
    const x = cur % CANVAS_W;
    const y = (cur - x) / CANVAS_W;
    spush(x - 1, y); spush(x + 1, y); spush(x, y - 1); spush(x, y + 1);
  }
  // Dilata 1px a máscara de pele sob o contorno preto da gola para zero fresta!
  const isSkinDil = new Uint8Array(N);
  for (let y = NECK_CUT_Y; y < 695; y++) {
    for (let x = 140; x < 400; x++) {
      const i = y * CANVAS_W + x;
      if (isSkin[i] || isSkin[i - 1] || isSkin[i + 1] || isSkin[i - CANVAS_W] || isSkin[i + CANVAS_W]) {
        if (fgAlpha[i] > 32) isSkinDil[i] = 1;
      }
    }
  }

  for (let y = 0; y < CANVAS_H; y++) {
    for (let x = 0; x < CANVAS_W; x++) {
      const i = y * CANVAS_W + x;
      const a = fgAlpha[i];
      if (a < 16) continue;
      const p = i * 4;
      const r = data[p], g = data[p + 1], b = data[p + 2];
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;

      // Traço preto + hachuras + halftone (ink)
      // Remove a linha preta residual no topo imediato do corte (NECK_CUT_Y..NECK_CUT_Y+4)
      const topFade = y < NECK_CUT_Y + 4 && x > 195 && x < 345;
      const inkStr = topFade ? 0 : Math.max(0, Math.min(1, (76 - lum) / 38));
      mInk[i] = quant(inkStr * a, 24);

      if (isSkinDil[i]) {
        // PELE DO PESCOÇO (`base`)
        mBase[i] = a;
        const sh = Math.max(0, Math.min(1, (148 - lum) / 48)) * (1 - inkStr * 0.85);
        const hi = Math.max(0, Math.min(1, (lum - 178) / 40)) * (1 - inkStr);
        mShade[i] = quant(sh * a, 32);
        mShine[i] = quant(hi * a, 32);
        continue;
      }

      const isBlueStripe = (b > r + 28) && (b > g + 12) && (inkStr < 0.72);
      const isCyanMetal  = !isBlueStripe && (b > r + 8) && (g > r + 4) && (lum > 88) && (inkStr < 0.72);
      // Pequenos painéis escuros neutros nas axilas (inferiores laterais) viram `tertiary` (faixa) para recolorir limpo!
      const isDarkUnderarm = !isBlueStripe && !isCyanMetal && (y > 620) && (x < 85 || x > 455) && (Math.max(r, g, b) - Math.min(r, g, b) < 28) && (lum < 115);

      if (isBlueStripe || isDarkUnderarm) {
        mTert[i] = a;
        const sh = Math.max(0, Math.min(1, (90 - lum) / 38)) * (1 - inkStr * 0.85);
        const hi = Math.max(0, Math.min(1, (lum - 122) / 46)) * (1 - inkStr);
        mShade[i] = quant(sh * a, 32);
        mShine[i] = quant(hi * a, 32);
      } else if (isCyanMetal) {
        mMat1[i] = a;
        const sh = Math.max(0, Math.min(1, (142 - lum) / 45)) * (1 - inkStr * 0.85);
        const hi = Math.max(0, Math.min(1, (lum - 192) / 42)) * (1 - inkStr);
        mShade[i] = quant(sh * a, 32);
        mShine[i] = quant(hi * a, 32);
      } else {
        // TECIDO PRINCIPAL DO MACACÃO (`secondary`)
        mSec[i] = a;
        const sh = Math.max(0, Math.min(1, (164 - lum) / 58)) * (1 - inkStr * 0.85);
        const hi = Math.max(0, Math.min(1, (lum - 198) / 42)) * (1 - inkStr);
        mShade[i] = quant(sh * a, 32);
        mShine[i] = quant(hi * a, 32);
      }
    }
  }

  // 4. Rim dinâmico na borda direita do pescoço e da ombreira direita!
  for (let y = NECK_CUT_Y + 6; y < CANVAS_H - 4; y++) {
    // Rim no lado direito do pescoço (onde há pele)
    if (y < 590) {
      let xr = -1;
      for (let x = 365; x >= 270; x--) {
        if (isSkinDil[y * CANVAS_W + x]) { xr = x; break; }
      }
      if (xr > 280) {
        for (let x = xr - 7; x < xr - 1; x++) {
          const idx = y * CANVAS_W + x;
          if (mInk[idx] < 160 && fgAlpha[idx] > 128) mRim[idx] = 225;
        }
      }
    }
    // Rim na curva superior da ombreira direita
    if (y >= 550 && y < 650) {
      for (let x = 370; x < CANVAS_W - 2; x++) {
        const idx = y * CANVAS_W + x;
        const aboveBg = y > 0 && fgAlpha[(y - 6) * CANVAS_W + x] < 64;
        if (aboveBg && fgAlpha[idx] > 128 && mInk[idx] < 150) mRim[idx] = 220;
      }
    }
  }

  // 5. Empacota em RGB lossless WebP (A=255) + validação bit-a-bit!
  const maskMap = {
    base: mBase,
    secondary: mSec,
    tertiary: mTert,
    material1: mMat1,
    shade: mShade,
    shine: mShine,
    rim: mRim,
    ink: mInk,
  };
  const packed = packPieceMasks(maskMap, { width: CANVAS_W, height: CANVAS_H, pad: 2, order: CANONICAL_MASK_ORDER });
  const outPacks = [];
  const decoded = [];
  let totalBytes = 0;

  // Remove packs antigos de macacao_gp_01 se houver
  for (const f of fs.readdirSync(path.join(OUT_ROOT, 'assets/suits'))) {
    if (f.startsWith('macacao_gp_01')) fs.rmSync(path.join(OUT_ROOT, 'assets/suits', f), { force: true });
  }

  for (const pk of packed.packs) {
    const relFile = `assets/suits/macacao_gp_01.p${pk.index}.webp`;
    const outFull = path.join(OUT_ROOT, relFile);
    await sharp(Buffer.from(pk.rgba.buffer), { raw: { width: pk.width, height: pk.height, channels: 4 } })
      .webp({ lossless: true, effort: 5 })
      .toFile(outFull);

    const bytes = fs.statSync(outFull).size;
    totalBytes += bytes;
    const { data: rd, info } = await sharp(outFull).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    decoded.push({ index: pk.index, rgb: pk.rgb, rgba: rd, width: info.width, height: info.height });
    outPacks.push({ f: relFile, rgb: pk.rgb, bytes });
  }

  const check = verifyRoundTrip(maskMap, packed.rect, decoded, CANVAS_W);
  if (!check.ok) throw new Error('Round-trip FAILED: ' + check.errors.join('; '));

  // 6. Registra `macacao_gp_01` unificado (`includesNeck: true`, `neckBand: [445, 585]`) no catalog.json!
  const cat = JSON.parse(fs.readFileSync(CAT_PATH, 'utf8'));
  const entry = {
    id: 'macacao_gp_01',
    label: 'Macacão GP Mad Earth (c/ Pescoço)',
    gender: 'U',
    includesNeck: true,
    neckBand: [445, 585],
    tags: ['racer'],
    frequency: 1.5,
    allowed: { material1: ['silver', 'steel', 'gold', 'white', 'neon'] },
    fit: { x: 0, y: 0, scale: 1 },
    svgRefBytes: 0,
    rect: packed.rect,
    layers: packed.layers,
    packs: outPacks,
  };
  cat.suits = [entry, ...cat.suits.filter((s) => s.id !== 'macacao_gp_01')];
  fs.writeFileSync(CAT_PATH, JSON.stringify(cat, null, 2) + '\n', 'utf8');

  console.log(`✓ macacao_gp_01 (UNIFIED NECK+SUIT) packed & verified bit-exact! rect=${JSON.stringify(packed.rect)} | ${outPacks.length} packs (${(totalBytes / 1024).toFixed(1)} KB total)`);
}

main().catch((e) => { console.error(e); process.exit(1); });
