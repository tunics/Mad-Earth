/**
 * Mad Earth — Simulador de Malha 2.5D e Mola Amortecida para Cabelo (`motion.json`, base 540×720)
 *
 * - Módulo ES puro (sem dependências de DOM/WebGL — 100% testável em Node e reutilizável no jogo!).
 * - Suporta:
 *   1. `type: "grid"`   (grade 6×12 ou 8×12 sobre `piece.rect`): suporta 1 ou múltiplos rigs/guias
 *      na mesma peça (mistura suave por proximidade à curva guia — ideal para massa longa + mechas).
 *   2. `type: "strand"` (faixa 2×12 com cinemática que preserva o comprimento dos segmentos ao longo
 *      da guia — ideal para tranças/dreads individuais com anéis metálicos sem esticar como borracha!).
 * - Física de mola amortecida em subpassos <= 1/120 s, clamp pós-pausa, zero tremor em repouso,
 *   desacoplada de olhar isolado e piscada (só responde à virada/inércia da cabeça).
 */

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export function smoothstep(edge0, edge1, x) {
  const denom = edge1 - edge0;
  if (Math.abs(denom) < 1e-6) return x >= edge1 ? 1 : 0;
  const t = clamp((x - edge0) / denom, 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Amostra uma polilinha `guide` (`[[x,y], ...]`) em `count` pontos igualmente espaçados por comprimento de arco.
 */
export function resamplePolyline(guide, count = 13) {
  if (!guide || guide.length < 2) {
    const p = guide?.[0] || [270, 200];
    return Array.from({ length: count }, (_, i) => [p[0], p[1] + i * 10]);
  }
  const cum = [0];
  let total = 0;
  for (let i = 1; i < guide.length; i++) {
    total += Math.hypot(guide[i][0] - guide[i - 1][0], guide[i][1] - guide[i - 1][1]);
    cum.push(total);
  }
  if (total < 1e-4) {
    return Array.from({ length: count }, () => [guide[0][0], guide[0][1]]);
  }

  const pts = [];
  for (let k = 0; k < count; k++) {
    const target = (k / (count - 1)) * total;
    let seg = 0;
    while (seg < cum.length - 2 && cum[seg + 1] < target) seg++;
    const segLen = Math.max(1e-6, cum[seg + 1] - cum[seg]);
    const t = clamp((target - cum[seg]) / segLen, 0, 1);
    pts.push([
      guide[seg][0] + (guide[seg + 1][0] - guide[seg][0]) * t,
      guide[seg][1] + (guide[seg + 1][1] - guide[seg][1]) * t,
    ]);
  }
  return pts;
}

/**
 * Projeta um ponto (px, py) sobre uma polilinha `pts` e retorna:
 * - `s` ∈ [0, 1]: posição normalizada ao longo do comprimento de arco (0 = raiz, 1 = ponta)
 * - `dist`: distância perpendicular mínima até a polilinha
 * - `signedDist`: distância com sinal à normal local da curva (para reconstrução de `strand`)
 * - `segIdx`, `segT`: segmento mais próximo
 */
export function projectPointToPolyline(px, py, pts) {
  const n = pts.length;
  let totalLen = 0;
  const cum = new Float32Array(n);
  for (let i = 1; i < n; i++) {
    totalLen += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    cum[i] = totalLen;
  }
  if (totalLen < 1e-4) {
    return { s: 0, dist: Math.hypot(px - pts[0][0], py - pts[0][1]), signedDist: 0, segIdx: 0, segT: 0 };
  }

  let bestD2 = Infinity;
  let bestS = 0;
  let bestSigned = 0;
  let bestSeg = 0;
  let bestT = 0;

  for (let i = 0; i < n - 1; i++) {
    const ax = pts[i][0], ay = pts[i][1];
    const bx = pts[i + 1][0], by = pts[i + 1][1];
    const abx = bx - ax, aby = by - ay;
    const len2 = abx * abx + aby * aby;
    const t = len2 > 1e-6 ? clamp(((px - ax) * abx + (py - ay) * aby) / len2, 0, 1) : 0;
    const cx = ax + abx * t;
    const cy = ay + aby * t;
    const dx = px - cx, dy = py - cy;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD2) {
      bestD2 = d2;
      const segLen = Math.sqrt(len2);
      bestS = (cum[i] + segLen * t) / totalLen;
      // Normal unitária (-ty, tx)
      const nx = segLen > 1e-6 ? -aby / segLen : -1;
      const ny = segLen > 1e-6 ? abx / segLen : 0;
      bestSigned = dx * nx + dy * ny;
      bestSeg = i;
      bestT = t;
    }
  }

  return { s: bestS, dist: Math.sqrt(bestD2), signedDist: bestSigned, segIdx: bestSeg, segT: bestT };
}

/**
 * Constrói a geometria de repouso (vértices + UVs + índices de triângulos + índices wireframe
 * + pesos pré-calculados por rig) para uma peça de cabelo com `rigs[]`.
 */
export function buildPieceMesh(piece, rigs) {
  const [rx, ry, rw, rh] = piece.rect;
  const isPureStrand = rigs.length === 1 && rigs[0].type === 'strand';
  const cols = isPureStrand ? 3 : (rigs.length > 1 ? 8 : 6);
  const rows = 12;

  const vertCount = (cols + 1) * (rows + 1);
  const restPos = new Float32Array(vertCount * 2);
  const restUv  = new Float32Array(vertCount * 2);

  let vi = 0;
  for (let r = 0; r <= rows; r++) {
    const v = r / rows;
    const py = ry + v * rh;
    for (let c = 0; c <= cols; c++) {
      const u = c / cols;
      const px = rx + u * rw;
      restPos[vi * 2]     = px;
      restPos[vi * 2 + 1] = py;
      restUv[vi * 2]      = u;
      restUv[vi * 2 + 1]  = v;
      vi++;
    }
  }

  // Triângulos (2 por célula)
  const triIndices = new Uint16Array(cols * rows * 6);
  let ti = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const a = r * (cols + 1) + c;
      const b = a + 1;
      const d = a + (cols + 1);
      const e = d + 1;
      triIndices[ti++] = a; triIndices[ti++] = b; triIndices[ti++] = d;
      triIndices[ti++] = b; triIndices[ti++] = e; triIndices[ti++] = d;
    }
  }

  // Arestas de wireframe (para o modo debug "Ver malha / guias")
  const wireList = [];
  for (let r = 0; r <= rows; r++) {
    for (let c = 0; c <= cols; c++) {
      const a = r * (cols + 1) + c;
      if (c < cols) wireList.push(a, a + 1);
      if (r < rows) wireList.push(a, a + (cols + 1));
    }
  }
  const wireIndices = new Uint16Array(wireList);

  // Pré-calcula projeções dos vértices sobre cada guia
  const rigBindings = rigs.map((rig) => {
    const spine = resamplePolyline(rig.guide, 13);
    const segLens = new Float32Array(spine.length - 1);
    for (let i = 0; i < spine.length - 1; i++) {
      segLens[i] = Math.hypot(spine[i + 1][0] - spine[i][0], spine[i + 1][1] - spine[i][1]);
    }
    const pin = clamp(Number(rig.pin ?? 0.2), 0, 0.92);
    const weights = new Float32Array(vertCount);
    const sVals = new Float32Array(vertCount);
    const dists = new Float32Array(vertCount);
    const signedDists = new Float32Array(vertCount);

    for (let i = 0; i < vertCount; i++) {
      const proj = projectPointToPolyline(restPos[i * 2], restPos[i * 2 + 1], spine);
      sVals[i] = proj.s;
      weights[i] = smoothstep(pin, 1.0, proj.s);
      dists[i] = proj.dist;
      signedDists[i] = proj.signedDist;
    }

    return {
      rig,
      spine,
      segLens,
      pin,
      weights,
      sVals,
      dists,
      signedDists,
      influence: new Float32Array(vertCount), // preenchido abaixo
    };
  });

  // Influência espacial entre múltiplos rigs na mesma peça (soma 1 em cada vértice)
  if (rigBindings.length === 1) {
    rigBindings[0].influence.fill(1);
  } else {
    const falloff = Math.max(40, rw * 0.24);
    const f2 = falloff * falloff;
    for (let i = 0; i < vertCount; i++) {
      let sum = 0;
      for (const b of rigBindings) {
        const d = b.dists[i];
        const inf = 1 / (d * d + f2);
        b.influence[i] = inf;
        sum += inf;
      }
      if (sum > 0) {
        for (const b of rigBindings) b.influence[i] /= sum;
      }
    }
  }

  // Buffer intercalado reutilizável para upload na GPU: [px, py, u, v] × vertCount
  const gpuVerts = new Float32Array(vertCount * 4);
  for (let i = 0; i < vertCount; i++) {
    gpuVerts[i * 4]     = restPos[i * 2];
    gpuVerts[i * 4 + 1] = restPos[i * 2 + 1];
    gpuVerts[i * 4 + 2] = restUv[i * 2];
    gpuVerts[i * 4 + 3] = restUv[i * 2 + 1];
  }

  return {
    cols,
    rows,
    vertCount,
    isPureStrand,
    restPos,
    restUv,
    triIndices,
    wireIndices,
    rigBindings,
    gpuVerts,
    // Armazena as polilinhas deformadas atuais (para desenhar o debug overlay)
    deformedSpines: rigBindings.map((b) => b.spine.map(([x, y]) => [x, y])),
  };
}

/**
 * Cria o estado de mola amortecida para um conjunto de rigs.
 */
export function createSpringBank() {
  return new Map(); // rigKey -> { dx, dy, vx, vy }
}

/**
 * Avança a física da mola em subpassos estáveis (<= 1/120 s).
 * Responde SOMENTE à virada/inércia da cabeça (`x, y, lagX, lagY`), jamais a piscada ou olhar isolado.
 */
export function stepRigSpring(state, rig, dtSec, headInput) {
  const { x = 0, y = 0, lagX = 0, lagY = 0 } = headInput;
  const reach = clamp(Number(rig.reach ?? 14), 0, 48);
  const freq = clamp(Number(rig.frequencyHz ?? 2.5), 0.5, 8.0);
  const damp = clamp(Number(rig.dampingRatio ?? 0.8), 0.2, 1.8);

  // Reinicia com segurança se dt for gigante (ex.: aba ficou em segundo plano)
  if (dtSec <= 0 || dtSec > 0.25) {
    state.vx = 0;
    state.vy = 0;
    return state;
  }

  // Impulso principal: inércia da virada (-lag) + leve caimento gravitacional proporcional ao giro!
  // Em repouso (x=0, y=0, lag=0), alvo === (0, 0) -> zero oscilação infinita!
  const gainX = reach * 2.2;
  const gainY = reach * 1.4;
  let targetX = -lagX * gainX - x * reach * 0.22;
  let targetY = -lagY * gainY + Math.abs(x) * reach * 0.14 - y * reach * 0.18;

  const tLen = Math.hypot(targetX, targetY);
  if (tLen > reach && tLen > 1e-6) {
    targetX = (targetX / tLen) * reach;
    targetY = (targetY / tLen) * reach;
  }

  const omega = 2 * Math.PI * freq;
  const omega2 = omega * omega;
  const twoZetaOmega = 2 * damp * omega;

  const MAX_STEP = 1 / 120;
  let rem = Math.min(dtSec, 0.05);
  while (rem > 1e-6) {
    const h = Math.min(rem, MAX_STEP);
    const ax = omega2 * (targetX - state.dx) - twoZetaOmega * state.vx;
    const ay = omega2 * (targetY - state.dy) - twoZetaOmega * state.vy;
    state.vx += ax * h;
    state.vy += ay * h;
    state.dx += state.vx * h;
    state.dy += state.vy * h;

    // Limita raio a `reach` e zera componente radial de saída (evita rebote artificial na borda)
    const r = Math.hypot(state.dx, state.dy);
    if (r > reach && r > 1e-6) {
      const nx = state.dx / r;
      const ny = state.dy / r;
      state.dx = nx * reach;
      state.dy = ny * reach;
      const outVel = state.vx * nx + state.vy * ny;
      if (outVel > 0) {
        state.vx -= outVel * nx;
        state.vy -= outVel * ny;
      }
    }
    rem -= h;
  }

  // Snap suave pra zero em repouso absoluto (evita micro-tremor de ponto flutuante)
  if (tLen < 0.01 && Math.hypot(state.dx, state.dy) < 0.015 && Math.hypot(state.vx, state.vy) < 0.05) {
    state.dx = 0; state.dy = 0; state.vx = 0; state.vy = 0;
  }
  return state;
}

/**
 * Deforma uma malha (`mesh`) usando os estados atuais das molas (`springStates[]`).
 * - Para `strand`: cinemática com preservação de comprimento dos segmentos da guia!
 * - Para `grid`: deslocamento suave ponderado por `smoothstep(pin, 1, s)` × influência espacial!
 * - Suporta `rootComp = [cx, cy]` para compensar a diferença entre planos front/back na raiz!
 */
export function deformPieceMesh(mesh, springStates, enabled = true, rootComp = [0, 0]) {
  const { vertCount, restPos, restUv, gpuVerts, rigBindings, isPureStrand, deformedSpines } = mesh;

  if (!enabled) {
    for (let i = 0; i < vertCount; i++) {
      gpuVerts[i * 4]     = restPos[i * 2];
      gpuVerts[i * 4 + 1] = restPos[i * 2 + 1];
      gpuVerts[i * 4 + 2] = restUv[i * 2];
      gpuVerts[i * 4 + 3] = restUv[i * 2 + 1];
    }
    rigBindings.forEach((b, bi) => {
      for (let k = 0; k < b.spine.length; k++) {
        deformedSpines[bi][k][0] = b.spine[k][0];
        deformedSpines[bi][k][1] = b.spine[k][1];
      }
    });
    return gpuVerts;
  }

  // Atualiza a espinha deformada de cada rig (usada tanto pela cinemática `strand` quanto pelo debug overlay!)
  for (let bi = 0; bi < rigBindings.length; bi++) {
    const b = rigBindings[bi];
    const st = springStates[bi] || { dx: 0, dy: 0 };
    const sp = b.spine;
    const out = deformedSpines[bi];
    const m = sp.length;

    out[0][0] = sp[0][0] + rootComp[0];
    out[0][1] = sp[0][1] + rootComp[1];

    for (let k = 1; k < m; k++) {
      const s = k / (m - 1);
      const w = smoothstep(b.pin, 1.0, s);
      const tx = sp[k][0] + rootComp[0] * (1 - w) + st.dx * w;
      const ty = sp[k][1] + rootComp[1] * (1 - w) + st.dy * w;

      if (b.rig.type === 'strand') {
        // Preserva o comprimento exato do segmento (trança nunca estica como borracha!)
        const vx = tx - out[k - 1][0];
        const vy = ty - out[k - 1][1];
        const len = Math.hypot(vx, vy);
        const L = b.segLens[k - 1];
        if (len > 1e-5) {
          out[k][0] = out[k - 1][0] + (vx / len) * L;
          out[k][1] = out[k - 1][1] + (vy / len) * L;
        } else {
          out[k][0] = tx;
          out[k][1] = ty;
        }
      } else {
        out[k][0] = tx;
        out[k][1] = ty;
      }
    }
  }

  if (isPureStrand) {
    // Reconstrução de faixa pela tangente/normal local da espinha preservadora de comprimento
    const b = rigBindings[0];
    const out = deformedSpines[0];
    const m = out.length;

    // Normais locais por nó da espinha deformada
    const normsX = new Float32Array(m);
    const normsY = new Float32Array(m);
    for (let k = 0; k < m; k++) {
      const prev = out[Math.max(0, k - 1)];
      const next = out[Math.min(m - 1, k + 1)];
      const tx = next[0] - prev[0];
      const ty = next[1] - prev[1];
      const len = Math.hypot(tx, ty) || 1;
      normsX[k] = -ty / len;
      normsY[k] = tx / len;
    }

    for (let i = 0; i < vertCount; i++) {
      const s = b.sVals[i];
      const f = s * (m - 1);
      const k0 = Math.min(m - 2, Math.floor(f));
      const t = f - k0;
      const cx = out[k0][0] + (out[k0 + 1][0] - out[k0][0]) * t;
      const cy = out[k0][1] + (out[k0 + 1][1] - out[k0][1]) * t;
      const nx = normsX[k0] + (normsX[k0 + 1] - normsX[k0]) * t;
      const ny = normsY[k0] + (normsY[k0 + 1] - normsY[k0]) * t;
      const nLen = Math.hypot(nx, ny) || 1;
      const sd = b.signedDists[i];

      const w = b.weights[i];
      // Mistura suave perto da raiz (w=0 garante 100% fidelidade geométrica da implantação)
      const px = restPos[i * 2] + rootComp[0] * (1 - w);
      const py = restPos[i * 2 + 1] + rootComp[1] * (1 - w);
      const sx = cx + (nx / nLen) * sd;
      const sy = cy + (ny / nLen) * sd;

      gpuVerts[i * 4]     = px + (sx - px) * w;
      gpuVerts[i * 4 + 1] = py + (sy - py) * w;
      gpuVerts[i * 4 + 2] = restUv[i * 2];
      gpuVerts[i * 4 + 3] = restUv[i * 2 + 1];
    }
  } else {
    // Malha `grid` (1 ou múltiplos rigs com mistura espacial suave!)
    for (let i = 0; i < vertCount; i++) {
      let offX = 0;
      let offY = 0;
      let avgW = 0;
      for (let bi = 0; bi < rigBindings.length; bi++) {
        const b = rigBindings[bi];
        const st = springStates[bi] || { dx: 0, dy: 0 };
        const inf = b.influence[i];
        const w = b.weights[i];
        const factor = inf * w;
        offX += st.dx * factor;
        offY += st.dy * factor;
        avgW += factor;
      }
      gpuVerts[i * 4]     = restPos[i * 2] + rootComp[0] * (1 - clamp(avgW, 0, 1)) + offX;
      gpuVerts[i * 4 + 1] = restPos[i * 2 + 1] + rootComp[1] * (1 - clamp(avgW, 0, 1)) + offY;
      gpuVerts[i * 4 + 2] = restUv[i * 2];
      gpuVerts[i * 4 + 3] = restUv[i * 2 + 1];
    }
  }

  return gpuVerts;
}
