import { channels } from '../portraits/engine/materials.js';
import { artCSS } from '../portraits/engine/art-css.js';
// Somente vetores estáticos. O SVG importado nunca entra no DOM do editor.
const SVG = 'http://www.w3.org/2000/svg';
const tags = new Set(['svg', 'g', 'path', 'title', 'desc', 'style']);
const layers = new Set(['base', 'shade', 'shine', 'ink', 'hatch', 'rim', 'lip', 'teeth', 'tongue',
  'cavity', 'sclera', 'iris', 'pupil', 'clip', 'socket', 'lash','secondary','tertiary',...channels]);
const aliases = new Map([['black', 'ink'], ['edge', 'rim'], ['line', 'ink']]);
const color = /^(?:#[\da-f]{3,4}|#[\da-f]{6}(?:[\da-f]{2})?|black|white|none|var\(--[a-z]+\))$/i;
const opacity = /^(?:0|1|0?\.\d+|1\.0+)$/;
const styles = new Map([
  ['fill', color], ['clip-rule', /^(evenodd|nonzero)$/], ['fill-rule', /^(evenodd|nonzero)$/], ['opacity', opacity], ['fill-opacity', opacity],
  ['isolation', /^isolate$/], ['mix-blend-mode', /^(overlay|multiply|normal)$/],
  ['stroke-miterlimit', /^(?:\d+(?:\.\d+)?|\.\d+)$/],
  ['stroke', /^none$/], ['stroke-linecap', /^(butt|round|square)$/], ['stroke-linejoin', /^(round|miter|bevel)$/],
]);

function fail(message) { throw new Error(message); }

// O Affinity exporta cores sólidas em RGB. O rig aplica a paleta por camada.
export function normalizeFill(value) {
  const rgb = /^rgb\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\)$/i.exec(value);
  if (!rgb) return value;
  const channels = rgb.slice(1).map(Number);
  if (channels.some(n => n > 255)) fail('Use valores RGB entre 0 e 255.');
  return '#' + channels.map(n => n.toString(16).padStart(2, '0')).join('');
}

function checkAttribute(node, name, value) {
  if (['id', 'class'].includes(name) && /^[\w .-]+$/.test(value)) return;
  if (name === 'transform' && /^(?:(?:matrix|translate|scale|rotate|skew[XY])\([\d\s,+.eE-]+\)[ ,]*)+$/.test(value)) return;
  if (name === 'd' && node.localName === 'path') {
    if (!/^[Mm][MmLlHhVvCcSsQqTtAaZz0-9eE+.,\s-]+[Zz]$/.test(value) || !/\d/.test(value))
      fail('Use caminhos fechados, começando com M e terminando em Z.');
    return;
  }
  if (name === 'style') {
    for (const rule of value.split(';').filter(s => s.trim())) {
      const [key, val, ...extra] = rule.split(':').map(v => v.trim());
      if (extra.length || !styles.get(key)?.test(val)) fail('Estilo não permitido. Confira ' + key + '.');
    }
    return;
  }
  if (!styles.get(name)?.test(value)) fail('Atributo não permitido ou inválido em ' + name + '.');
}

function layerName(name) {
  const token = name.toLowerCase().split('_').pop();
  return aliases.get(token) || token;
}

// O Affinity acrescenta a DTD oficial do SVG 1.1. Remova-a antes de analisar o XML.
// Não aceite subconjuntos internos nem tente buscar a DTD.
export function cleanSvgHeader(text) {
  const cleaned = text.replace(/^(?:\uFEFF)?\s*(?:<\?xml\s[^?]*\?>\s*)?<!DOCTYPE\s+svg(?:\s+PUBLIC\s+["']-\/\/W3C\/\/DTD SVG 1\.1\/\/EN["']\s+["']https?:\/\/www\.w3\.org\/Graphics\/SVG\/1\.1\/DTD\/svg11\.dtd["'])?\s*>/, '');
  if (/<!ENTITY/i.test(cleaned)) fail('O SVG contém declarações de entidades. Exporte como SVG estático.');
  if (/<!DOCTYPE/i.test(cleaned)) fail('Tipo de documento não reconhecido. Exporte em SVG 1.1 sem entidades.');
  if (/<\?xml-stylesheet/i.test(cleaned)) fail('O SVG usa uma folha de estilo externa. Incorpore os estilos na exportação.');
  return cleaned;
}

// Reconstrua um documento independente. Nunca reutilize atributos ou nós do editor.
const attributes = new Set(['id','class','transform','d','style', ...styles.keys()]);
const unsupported = new Set(['filter','mask','clip-path','display','visibility','marker-start','marker-mid','marker-end']);
function extractDrawing(root) {
  const clean = document.implementation.createDocument(SVG, 'svg');
  const output = clean.documentElement;
  output.setAttribute('viewBox','0 0 1080 1440');
  let count = 0;
  function copy(source, target, depth) {
    if (++count > 6000 || depth > 32) fail('SVG muito complexo. Simplifique os grupos e caminhos.');
    for (const attr of source.attributes) {
      const name = attr.localName;
      if (attr.namespaceURI === 'http://www.w3.org/2000/xmlns/') continue;
      if (/^on/i.test(name) || name === 'href' || attr.name === 'xml:base')
        fail('Eventos e referências externas não são permitidos no SVG.');
      if (attr.namespaceURI) continue;
      if (unsupported.has(name)) fail('Converta o efeito ' + name + ' em caminhos antes de exportar.');
      if (!attributes.has(name)) continue;
      let value = attr.value.trim();
      if (name === 'fill') value = normalizeFill(value);
      if (name === 'style') {
        value = value.replace(/(^|;)(\s*fill\s*:\s*)([^;]+)/g,
          (_, start, property, fill) => start + property + normalizeFill(fill.trim()));
      }
      checkAttribute(source, name, value);
      target.setAttribute(name, value);
    }
    if (!target.id) {
      const label = source.getAttribute('affinity:id') || source.getAttribute('serif:id') || source.getAttribute('inkscape:label');
      if (label && /^[\w .-]+$/.test(label) && (layers.has(layerName(label)) || /^(left|right)$/.test(label))) target.id = label;
    }
    if (source.localName === 'style') {
      target.textContent = source.textContent;
      return;
    }
    for (const child of source.children) {
      const tag = child.localName;
      if (['title','desc','metadata'].includes(tag) || child.nodeName === 'sodipodi:namedview') continue;
      if (tag === 'defs' && !child.childElementCount) continue;
      if (child.namespaceURI !== SVG || !tags.has(tag) || tag === 'svg')
        fail('Elemento não permitido. Remova <' + tag + '> ou converta a forma em caminhos vetoriais.');
      const node = clean.createElementNS(SVG, tag);
      copy(child, node, depth + 1);
      target.append(node);
    }
  }
  copy(root, output, 0);
  return output;
}

export function inspectSvg(text, onPath) {
  text = cleanSvgHeader(text);

  const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
  let svg = doc.documentElement;
  if (doc.querySelector('parsererror') || svg.localName !== 'svg' || svg.namespaceURI !== SVG) fail('SVG inválido. Confira o XML e o namespace SVG.');
  const box = svg.getAttribute('viewBox')?.trim().split(/[\s,]+/).map(Number);
  if (JSON.stringify(box) !== '[0,0,1080,1440]') fail('Use viewBox="0 0 1080 1440".');
  svg = extractDrawing(svg);
  const ids = new Set();
  const found = new Set();
  const names = new Set();
  const sides = { left: new Set(), right: new Set() };
  for (const node of svg.querySelectorAll('*')) {
    if (node.id && ids.has(node.id)) fail('ID repetido no SVG. Confira ' + node.id + '.');
    if (node.id) ids.add(node.id);
    if (node.id === '99_GUIAS_NAO_EXPORTAR') fail('Remova as guias antes de exportar.');
    if (node.localName === 'style' && !/^:root\{(?:--[a-z]+:#[\da-f]{6};?)+\}$/i.test(node.textContent.replace(/\s/g, '')))
      fail('Use apenas cores locais nas camadas.');
    if (node.localName !== 'path') continue;
    if (!node.hasAttribute('d')) fail('Há um caminho sem desenho.');
    let layer, side;
    let depth = 0;
    for (let part = node; part && part !== svg; part = part.parentElement) {
      if (++depth > 32) fail('Simplifique o aninhamento de grupos.');
      if (part.id) {
        names.add(part.id);
        const owner = part.id.match(/(?:^|_)(left|right)(?:_|$)/)?.[1];
        if (owner && side && owner !== side) fail('Um caminho pertence aos dois lados. Confira left e right.');
        if (owner) side = owner;
        const key = layerName(part.id);
        if (!layer && layers.has(key)) layer = key;
      }
      layer ||= Array.from(part.classList, layerName).find(key => layers.has(key));
    }
    if (!layer) fail('Caminho sem camada. Use grupos como ink, base, shade ou lip.');
    onPath?.(node, layer, side);
    found.add(layer);
    if (side) sides[side].add(layer);
  }
  if (!found.size) fail('O SVG não contém caminhos vetoriais.');
  return { layers: [...found], names, sides, drawing:svg };
}

// Uma só regra para upload, substituição e renderização de rascunhos antigos.
export function paletteKey(category, layer) {
  if (layer === 'iris' || layer === 'rim') return layer;
  if (layer !== 'base') return null;
  if (category === 'hair') return 'hair';
  if (category === 'accessories') return 'gear';
  return 'skin';
}

// Guarde só a geometria, a regra de preenchimento e as classes semânticas.
export function classifyDrawing(text, category) {
  const result = inspectSvg(text, (path, layer) => {
    path.setAttribute('class', artClass(category, layer));
  });
  const root = result.drawing;
  root.querySelectorAll('style').forEach(node => node.remove());
  for (const node of [root, ...root.querySelectorAll('*')]) {
    for (const rule of ['fill-rule','clip-rule']) {
      const value = node.style.getPropertyValue(rule);
      if (value) node.setAttribute(rule, value);
    }
    for (const attr of ['fill','opacity','fill-opacity','mix-blend-mode','style']) node.removeAttribute(attr);
    if (node.localName !== 'path') node.removeAttribute('class');
  }
  return result;
}

export function artClass(category, layer) {
  const key = paletteKey(category, layer);
  return 'me-art ' + layer + (layer === 'base' ? ' ' + key : '');
}

export function validateLayers(entry, category) {
  const { layers: actual, names, sides, drawing } = classifyDrawing(entry.svg, category);
  const svg = new XMLSerializer().serializeToString(drawing);
  if (category !== 'hair' && actual.some(k => ['secondary','tertiary'].includes(k)))
    fail('Use secondary e tertiary apenas em cabelos. Para acessórios, use material1, material2 ou material3.');
  const required = ['ink'];
  if (['head', 'neck', 'torso', 'ears', 'hair'].includes(category)) required.push('base');
  if (category === 'mouth') required.push('lip');
  if (category === 'eyes' && entry.pose !== 'blink') required.push('sclera', 'iris', 'pupil');
  if (category === 'eyes' && entry.pose === 'blink' && actual.some(layer => ['iris', 'pupil', 'sclera'].includes(layer)))
    fail('A piscada deve conter somente o olho fechado.');
  const missing = required.filter(layer => !actual.includes(layer));
  if (missing.length) fail('Camadas obrigatórias ausentes ou vazias — ' + missing.join(', ') + '.');
  if (['eyes', 'brows'].includes(category)) {
    for (const side of ['left', 'right']) {
      const absent = required.filter(layer => !sides[side].has(layer));
      if (absent.length) fail('Camadas ausentes no grupo ' + side + ' — ' + absent.join(', ') + '.');
    }
  }
  if (entry.layers) {
    const absent = entry.layers.filter(name => !names.has(name) && !actual.includes(name));
    if (absent.length) fail('Camadas do manifesto ausentes no SVG — ' + absent.join(', ') + '.');
    const extra = actual.filter(layer => !entry.layers.some(name => layerName(name) === layer));
    if (extra.length) fail('Inclua no manifesto as camadas ' + extra.join(', ') + '.');
  }
  return { ...entry, svg, layers: actual };
}

// O arquivo de edição tem cores sólidas, sem efeitos que o editor rasterize.
// Calcule cada cor com o mesmo CSS do retrato, sem inserir a arte no documento.
export function editableSvg(entry, category) {
  const { drawing } = classifyDrawing(entry.svg, category);
  const host = document.createElement('div');
  host.hidden = true;
  const shadow = host.attachShadow({ mode:'closed' });
  const style = document.createElement('style');
  style.textContent = artCSS;
  const sample = document.createElementNS(SVG, 'path');
  shadow.append(style, sample);
  document.body.append(host);
  try {
    const colors = new Map();
    const paths = [...drawing.querySelectorAll('path')];
    const ids = new Set([...drawing.querySelectorAll('g[id]')].map(n => n.id));
    const prefix = ['eyes','brows','mouth'].includes(category) ? category : entry.pose;
    let previous;
    for (const path of paths) {
      const classes = path.getAttribute('class');
      if (!colors.has(classes)) {
        sample.setAttribute('class', classes);
        colors.set(classes, getComputedStyle(sample).fill);
      }
      path.setAttribute('fill', colors.get(classes));
      // A função fica no grupo, mesmo se o editor descartar todas as classes.
      // Só agrupe curvas consecutivas para preservar a ordem e as transformações.
      const layer = path.classList.item(1);
      const side = path.id.match(/(?:^|_)(left|right)(?:_|$)/)?.[1];
      path.removeAttribute('id');
      if (!side && layerName(path.parentElement.id) === layer) continue;
      const stem = side ? prefix + '_' + side : prefix;
      const key = stem + '_' + layer;
      if (previous?.key !== key || previous.group !== path.previousElementSibling) {
        const group = drawing.ownerDocument.createElementNS(SVG, 'g');
        let id = key;
        for (let n = 2; ids.has(id); n++) id = stem + '_' + n + '_' + layer;
        group.id = id;
        ids.add(id);
        path.before(group);
        previous = { key, group };
      }
      previous.group.append(path);
    }
    return new XMLSerializer().serializeToString(drawing);
  } finally {
    host.remove();
  }
}
