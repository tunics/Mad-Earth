/**
 * Mad Earth — Persistência do Lab WebGL Pixel (Vite Projeto Local + IndexedDB Fallback)
 *
 * - Quando rodando em `npm run dev` (Vite), grava diretamente em `game/public/portraits-pixel/`
 *   via `/__pixel/save`, convertendo os packs RGB para WebP lossless no disco.
 * - Quando aberto em servidor estático (sem Vite), salva rascunhos/edições no IndexedDB local
 *   (`mad-earth-pixel-lab`) e permite baixar os arquivos empacotados.
 */

const DB_NAME = 'mad-earth-pixel-lab';
const DB_VER = 1;

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VER);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('overrides')) db.createObjectStore('overrides', { keyPath: 'key' });
      if (!db.objectStoreNames.contains('blobs')) db.createObjectStore('blobs', { keyPath: 'key' });
      if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta', { keyPath: 'key' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function txRun(db, storeName, mode, fn) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, mode);
    const op = fn(tx.objectStore(storeName));
    tx.oncomplete = () => resolve(op?.result);
    tx.onerror = () => reject(tx.error);
  });
}

export async function createPixelStore() {
  let projectOnline = false;
  try {
    const res = await fetch('/__pixel/status', { cache: 'no-store' });
    if (res.ok) {
      const data = await res.json();
      projectOnline = Boolean(data?.online);
    }
  } catch {
    projectOnline = false;
  }

  let db = null;
  try {
    db = await openDb();
  } catch {
    db = null;
  }

  const blobUrls = new Map(); // assetPath -> objectURL

  async function hydrateLocalOverrides(catalog) {
    if (!db || projectOnline) return catalog;
    const overrides = (await txRun(db, 'overrides', 'readonly', (s) => s.getAll())) || [];
    const blobs = (await txRun(db, 'blobs', 'readonly', (s) => s.getAll())) || [];
    for (const b of blobs) {
      if (b.blob instanceof Blob) {
        const url = URL.createObjectURL(b.blob);
        blobUrls.set(b.key, url);
      }
    }
    const patchPackUrls = (packs) => {
      for (const pk of packs || []) {
        if (blobUrls.has(pk.f)) pk.f = blobUrls.get(pk.f);
      }
    };
    for (const ov of overrides) {
      const list = catalog[ov.group];
      if (!Array.isArray(list)) continue;
      const idx = list.findIndex((x) => x.id === ov.id);
      if (ov.deleted) {
        if (idx >= 0) list.splice(idx, 1);
        continue;
      }
      const item = structuredClone(ov.item);
      patchPackUrls(item.packs);
      patchPackUrls(item.left?.packs);
      patchPackUrls(item.right?.packs);
      for (const pc of item.pieces || []) patchPackUrls(pc.packs);
      for (const ps of Object.values(item.poses || {})) {
        patchPackUrls(ps.packs);
        patchPackUrls(ps.left?.packs);
        patchPackUrls(ps.right?.packs);
      }
      if (idx >= 0) list[idx] = item;
      else list.push(item);
    }
    return catalog;
  }

  /**
   * Salva (cria ou atualiza) uma peça no catálogo:
   * - Em Vite local: grava arquivos WebP lossless + catalog.json direto em `game/public/portraits-pixel/`.
   * - Em servidor estático: grava em IndexedDB e devolve ObjectURLs prontos para o WebGL.
   *
   * `filesMap`: { 'assets/hair/meu_cabelo/front.p0.webp': { blob, base64 } }
   */
  async function saveItem(group, item, filesMap = {}) {
    if (projectOnline) {
      const filesB64 = {};
      for (const [rel, entry] of Object.entries(filesMap)) {
        filesB64[rel] = entry.base64;
      }
      const res = await fetch('/__pixel/save', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-pixel-lab': 'project',
        },
        body: JSON.stringify({ action: 'upsert_item', group, item, files: filesB64 }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Erro ao gravar no projeto.');
      return { target: 'project', item: data.item, catalog: data.catalog };
    }

    if (!db) throw new Error('IndexedDB indisponível neste navegador.');
    const key = `${group}/${item.id}`;
    const savedItem = structuredClone(item);
    for (const [rel, entry] of Object.entries(filesMap)) {
      await txRun(db, 'blobs', 'readwrite', (s) => s.put({ key: rel, blob: entry.blob }));
      if (blobUrls.has(rel)) URL.revokeObjectURL(blobUrls.get(rel));
      blobUrls.set(rel, URL.createObjectURL(entry.blob));
    }
    await txRun(db, 'overrides', 'readwrite', (s) => s.put({ key, group, id: item.id, item: savedItem, deleted: false }));

    // Aplica blob URLs na cópia em memória para o WebGL renderizar imediatamente
    const liveItem = structuredClone(savedItem);
    const applyUrls = (packs) => {
      for (const pk of packs || []) {
        if (blobUrls.has(pk.f)) pk.f = blobUrls.get(pk.f);
      }
    };
    applyUrls(liveItem.packs);
    applyUrls(liveItem.left?.packs);
    applyUrls(liveItem.right?.packs);
    for (const pc of liveItem.pieces || []) applyUrls(pc.packs);
    return { target: 'local', item: liveItem };
  }

  async function deleteItem(group, id) {
    if (projectOnline) {
      const res = await fetch('/__pixel/save', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-pixel-lab': 'project',
        },
        body: JSON.stringify({ action: 'delete_item', group, id }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Erro ao excluir do projeto.');
      return { target: 'project', catalog: data.catalog };
    }
    if (!db) throw new Error('IndexedDB indisponível.');
    const key = `${group}/${id}`;
    await txRun(db, 'overrides', 'readwrite', (s) => s.put({ key, group, id, deleted: true }));
    return { target: 'local' };
  }

  async function getNotes() {
    if (!db) return new Map();
    const rows = (await txRun(db, 'meta', 'readonly', (s) => s.getAll())) || [];
    return new Map(rows.map((r) => [r.key, r]));
  }

  async function saveNote(key, data) {
    if (!db) return;
    await txRun(db, 'meta', 'readwrite', (s) => s.put({ key, ...data }));
  }

  return {
    isProjectOnline: () => projectOnline,
    hydrateLocalOverrides,
    saveItem,
    deleteItem,
    getNotes,
    saveNote,
  };
}
