import { preferences } from '../portraits/engine/affinity.js';
import { finishes, channels } from '../portraits/engine/materials.js';
import { unzipSync } from './vendor/fflate-unzip.js';

export const categories = {
  head: { slot: 'face', label: 'Cabeça', roles: ['head_base', 'ear_left', 'ear_right', 'neck', 'torso'] },
  mouth: { slot: 'mouth', label: 'Boca', roles: ['neutral', 'surprise', 'sad', 'angry', 'happy', 'insane'] },
  eyes: { slot: 'eyes', label: 'Olhos', roles: ['open', 'narrow', 'wide', 'blink'] },
  brows: { slot: 'brows', label: 'Sobrancelhas', roles: ['neutral', 'raised', 'sad', 'angry'] },
  nose: { slot: 'nose', label: 'Nariz', roles: ['nose'] },
  hair: { slot: 'hair', label: 'Cabelo', roles: ['back', 'front'] },
  ears: { slot: 'headgear', label: 'Orelhas', roles: ['ear_left', 'ear_right'] },
  neck: { slot: 'neck', label: 'Pescoço', roles: ['neck'] },
  torso: { slot: 'suit', label: 'Tronco e uniforme', roles: ['torso'] },
};

export const roleNames = {
  head_base: 'Cabeça', ear_left: 'Orelha esquerda', ear_right: 'Orelha direita', neck: 'Pescoço', torso: 'Tronco',
  neutral: 'Padrão', surprise: 'Surpreso', sad: 'Triste', angry: 'Furioso', happy: 'Feliz', insane: 'Insano',
  open: 'Abertos', narrow: 'Semicerrados', wide: 'Arregalados', blink: 'Piscada', raised: 'Elevadas',
  nose: 'Nariz', back: 'Trás', front: 'Frente',
};

const MB = 1024 * 1024;
export const maxSvg = 2 * MB;
export const maxZip = 10 * MB;
export const validId = id => typeof id === 'string' && /^[a-z0-9_]{1,64}$/.test(id);
const isPoint = p => Array.isArray(p) && p.length === 2 &&
  p.every((n, i) => Number.isFinite(n) && n >= 0 && n <= (i ? 1440 : 1080));
const safePath = name => typeof name === 'string' && name.length <= 255 &&
  !/[:\\\x00-\x1f]/.test(name) && name.split('/').every(s => s && s !== '.' && s !== '..');

export function decodeFile(bytes) {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
  catch { throw new Error('Salve o arquivo em UTF-8.'); }
}

function unpack(bytes) {
  if (bytes.length > maxZip) throw new Error('O ZIP ultrapassa 10 MB.');
  const names = new Set();
  let total = 0;
  try {
    const files = unzipSync(bytes, { filter({ name, originalSize, size }) {
      const key = name.replace(/\/$/, '').toLowerCase();
      if (!safePath(key) || names.has(key)) throw new Error('Caminho inválido ou duplicado no ZIP.');
      names.add(key);
      total += Math.max(originalSize, size);
      if (total > 24 * MB || names.size > 100) throw new Error('Limite de 24 MB descompactados ou 100 entradas.');
      if (key.startsWith('__macosx/') || name.endsWith('/')) return false;
      if (!/(\.svg|(^|\/)manifest\.json)$/i.test(name)) return false;
      if (Math.max(originalSize, size) > maxSvg) throw new Error('Arquivo maior que 2 MB em ' + name);
      return true;
    } });
    return { files, names };
  } catch (error) {
    throw new Error('ZIP inválido. ' + (error.code == null ? error.message : 'Confira o formato e a compactação.'));
  }
}

export function readPackage(bytes) {
  const { files, names: allNames } = unpack(bytes);
  const names = Object.keys(files);
  const manifests = names.filter(path => /(^|\/)manifest\.json$/i.test(path));
  if (manifests.length !== 1) throw new Error('Inclua um único manifest.json no ZIP.');
  const root = manifests[0].slice(0, -'manifest.json'.length);
  let manifest;
  try { manifest = JSON.parse(decodeFile(files[manifests[0]])); }
  catch { throw new Error('manifest.json inválido. Confira a sintaxe e a codificação UTF-8.'); }
  if (manifest?.version !== 1 || !validId(manifest.id)) throw new Error('Use versão 1 e um ID com até 64 letras minúsculas, números ou _.');
  if (JSON.stringify(manifest.viewBox) !== '[0,0,1080,1440]') throw new Error('O viewBox do manifesto deve ser [0, 0, 1080, 1440].');
  const { category } = manifest;
  if (typeof category !== 'string' || !Object.hasOwn(categories, category)) throw new Error('Categoria desconhecida no manifesto.');
  const { roles } = categories[category];
  if (!Array.isArray(manifest.files) || !manifest.files.length) throw new Error('Liste os SVGs em files no manifesto.');
  const used = new Set();
  const entries = manifest.files.map(entry => {
    const path = entry?.path;
    if (!safePath(path) || !/^svg\/.+\.svg$/i.test(path)) throw new Error('Cada path deve apontar para um SVG na pasta svg/.');
    const issue = message => { throw new Error(path + ' — ' + message); };
    if (!files[root + path]) issue('arquivo ausente no ZIP.');
    if (used.has(root + path)) issue('caminho repetido.');
    used.add(root + path);
    const stem = path.split('/').pop().slice(0, -4);
    const pose = ['head', 'neck', 'ears', 'torso', 'nose', 'hair'].includes(category) && roles.includes(stem)
      ? stem : entry.pose ?? stem;
    if (typeof pose !== 'string' || !roles.includes(pose)) issue('pose ou peça incompatível com a categoria.');
    if (entry.notes !== undefined && typeof entry.notes !== 'string') issue('notes deve ser texto.');
    if (!isPoint(entry.anchor)) issue('informe a âncora [x, y] dentro da prancha.');
    if (!Array.isArray(entry.layers) || !entry.layers.length ||
        !entry.layers.every(l => typeof l === 'string' && l.length > 0) ||
        new Set(entry.layers).size !== entry.layers.length) issue('lista de camadas inválida.');
    if (!['aprovado', 'revisar', 'regenerar'].includes(entry.qa)) issue('use aprovado, revisar ou regenerar em qa.');
    if (category === 'mouth' && (!Number.isFinite(entry.top) || entry.top < 0 || entry.top > 1440 ||
        !isPoint(entry.leftCorner) || !isPoint(entry.rightCorner) || entry.leftCorner[0] >= entry.rightCorner[0])) {
      issue('confira top, leftCorner e rightCorner.');
    }
    return { ...entry, pose, svg: decodeFile(files[root + path]) };
  });
  if (names.some(path => /\.svg$/i.test(path) && !used.has(path))) throw new Error('Há SVGs fora do manifesto. Liste cada arquivo uma vez.');
  const poses = new Set(entries.map(e => e.pose));
  if (poses.size !== entries.length) throw new Error('Há poses ou peças repetidas no pacote.');
  const warnings = [];
  const missing = roles.filter(role => !poses.has(role));
  if (missing.length && category !== 'hair') warnings.push('Conjunto parcial. Faltam ' + missing.map(role => roleNames[role]).join(', ') + '.');
  if (manifest.preview !== undefined && !safePath(manifest.preview)) throw new Error('Caminho de prévia inválido.');
  if (manifest.preview && !allNames.has((root + manifest.preview).toLowerCase()))
    warnings.push('Prévia ausente no ZIP. As miniaturas foram geradas dos SVGs.');
  const allowed = manifest.allowed ?? {};
  if (typeof allowed !== 'object' || Array.isArray(allowed) ||
      Object.entries(allowed).some(([k,v]) => !channels.includes(k) ||
        !entries.some(e => e.layers.some(l => l.split('_').pop() === k)) ||
        !Array.isArray(v) || !v.length || v.some(id => typeof id !== 'string' || !Object.hasOwn(finishes,id))))
    throw Error('Confira os canais e materiais em allowed.');
  return { id: manifest.id, category, entries, warnings, allowed,
    ...preferences(manifest.tags, manifest.frequency) };
}
