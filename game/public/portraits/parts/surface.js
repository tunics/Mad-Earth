// Coordenadas finais da prancha, sem correções por personagem.
export function surface(h, art, includeBase = true) {
  return (includeBase ? h.vec(art.base, 'var(--skin)', 'base') : '') +
    h.vec(art.shade, '#000000', 'shade', 0.56, 'overlay') +
    h.vec(art.shine, '#ffffff', 'shine', 0.62, 'overlay') +
    h.vec(art.ink, '#100b13', 'black');
}

export function rim(h, art) {
  return h.vec(art.rim, 'var(--rim)', 'edge', 0.85, 'overlay');
}
