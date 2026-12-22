export const K = '#100b13';
export const W = '#fff3ce';
export const mirror = 'translate(1080 0) scale(-1 1)';
export const clamp = (x, l, h) => Math.min(h, Math.max(l, x));

let instanceSeq = 0;
export function nextUid() {
  instanceSeq += 1;
  return `p${instanceSeq}_`;
}

export function createRng(seed = 123) {
  let s = (Math.abs(Math.floor(seed)) % 2147483646) || 123;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

/**
 * Helpers SVG isolados por instância (`uid`).
 * Todas as referências a patterns/clipPaths usam `h.url(name)` e nós animáveis
 * usam `data-part="..."` para evitar colisão de IDs quando há vários pilotos na página.
 */
export function createHelpers(uid = 'p0_', randSeed = 123) {
  const rand = createRng(randSeed);
  const id = (name) => `${uid}${name}`;
  const url = (name) => `url(#${uid}${name})`;
  const g = (s, t = '', a = '') => `<g ${t ? `transform="${t}" ` : ''}${a}>${s}</g>`;
  const both = (s) => s + g(s, mirror);
  const path = (d, f = K, a = '') => `<path d="${d}" fill="${f}" ${a}/>`;
  const ink = (d, w = 6, c = K) => path(d, 'none', `class="line" stroke="${c}" stroke-width="${w}"`);
  const fill = (d, c, w = 0) => path(d, c, 'class="base"') + (w ? ink(d, w) : '');
  const layer = (d, l, c = K, o = 1) => path(d, c, `class="${l}" opacity="${o}"`);
  const sh = (d, o = 0.38) => layer(d, 'shade', K, o);
  const bk = (d) => layer(d, 'black');
  const hi = (d, o = 0.4) => layer(d, 'shine', W, o);
  const ha = (d, o = 1) => layer(d, 'hatch', url('cuts'), o);
  const dots = (d, o = 1) => layer(d, 'hatch', url('dots'), o);
  const rim = (d) => layer(d, 'edge', 'var(--rim)');
  const part = (name, s, extra = '') => g(s, '', `data-part="${name}"${extra ? ' ' + extra : ''}`);
  const cls = (cl, s) => g(s, '', `class="${cl}"`);
  const mirrorPart = (name, s) => part(`${name}0`, s) + g(part(`${name}1`, s), mirror);

  /**
   * Hachuras clássicas em traço reto (preserva 100% do visual original do Marco Ribeiro).
   */
  function marks(x, y, dx, dy, n, sx, sy, w = 3) {
    let s = '';
    for (let i = 0; i < n; i++) {
      const a = x + dx * i;
      const b = y + dy * i;
      const r = 0.46 + rand() * 0.7;
      s += `M${a.toFixed(1)} ${b.toFixed(1)}l${(sx * r).toFixed(1)} ${(sy * r).toFixed(1)} ${w} 1Z`;
    }
    return layer(s, 'hatch');
  }

  /**
   * Hachuras orgânicas em cunha curva afinada nas pontas (estilo woodcut / contour hatching).
   * Ideal para novos assets estilizados em SVG chapado.
   */
  function organicMarks(x, y, dx, dy, n, sx, sy, bend = 8, w = 3.2) {
    let s = '';
    const len = Math.hypot(sx, sy) || 1;
    const nx = -sy / len;
    const ny = sx / len;
    for (let i = 0; i < n; i++) {
      const jitter = (rand() - 0.5) * 3;
      const r = 0.55 + rand() * 0.65;
      const x0 = x + dx * i + jitter;
      const y0 = y + dy * i + jitter * 0.5;
      const x1 = x0 + sx * r;
      const y1 = y0 + sy * r;
      const mx = (x0 + x1) * 0.5 + nx * bend * r;
      const my = (y0 + y1) * 0.5 + ny * bend * r;
      const hw = w * (0.45 + rand() * 0.35);
      s +=
        `M${x0.toFixed(1)} ${y0.toFixed(1)}` +
        `Q${(mx + nx * hw).toFixed(1)} ${(my + ny * hw).toFixed(1)} ${x1.toFixed(1)} ${y1.toFixed(1)}` +
        `Q${(mx - nx * hw).toFixed(1)} ${(my - ny * hw).toFixed(1)} ${x0.toFixed(1)} ${y0.toFixed(1)}Z`;
    }
    return layer(s, 'hatch');
  }

  /**
   * Renderiza um array de paths vetorizados `[[d, transform], ...]` gerado pelo VTracer,
   * com suporte a `mix-blend-mode: overlay` para sombra (#000), luz (#fff) e ambientação (var(--rim)).
   */
  function vec(paths, f = K, clsName = 'base', o = 1, blend = '') {
    if (!paths || !paths.length) return '';
    const opAttr = o !== 1 ? ` opacity="${o}"` : '';
    const stAttr = blend ? ` style="mix-blend-mode:${blend}"` : '';
    let out = '';
    for (let i = 0; i < paths.length; i++) {
      const [d, tr] = paths[i];
      const trAttr = tr ? ` transform="${tr}"` : '';
      out += `<path d="${d}" fill="${f}" class="${clsName}"${opAttr}${trAttr}${stAttr}/>`;
    }
    return out;
  }

  return {
    uid,
    K,
    W,
    mirror,
    rand,
    id,
    url,
    g,
    both,
    path,
    ink,
    fill,
    layer,
    sh,
    bk,
    hi,
    ha,
    dots,
    rim,
    part,
    cls,
    mirrorPart,
    marks,
    organicMarks,
    vec,
  };
}
