// O catálogo do jogo é a fonte dos desenhos. Só o trabalho local vai para o IndexedDB.
export const slots = [
  ['face', 'Rosto', 'faces'],
  ['hair', 'Cabelo', 'hair'],
  ['eyes', 'Olhos', 'eyes'],
  ['brows', 'Sobrancelhas', 'brows'],
  ['nose', 'Nariz', 'noses'],
  ['mouth', 'Boca', 'mouths'],
  ['headgear', 'Orelhas', 'headgear'],
  ['neck', 'Pescoço', 'necks'],
  ['suit', 'Tronco e uniforme', 'suits'],
];

export function libraryItems(catalog) {
  return slots.flatMap(([slot, category, group]) => catalog[group].map(({ id, label, gender, tags, frequency }) => ({
    key: group + '/' + id, slot, category, id, gender, label, tags, frequency,
    name: label.replace(/ \([^)]*expr\)$/, '').replace(/ \((Masculino|Feminino)\)$/, ''),
  })));
}

const normalize = value => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

export function filterItems(items, records, { slot, favorites, query }) {
  const words = normalize(query).split(/\s+/);
  return items.filter(item => {
    const record = records.get(item.key);
    if (slot && item.slot !== slot) return false;
    if (favorites && !record?.favorite) return false;
    const haystack = normalize([item.category, item.label, item.key, ...(item.tags || []), record?.note].join(' '));
    return words.every(word => haystack.includes(word));
  });
}

export function openLibrary() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('mad-earth-pilot-lab', 3);
    request.onupgradeneeded = event => {
      const db = request.result;
      if (event.oldVersion < 1) db.createObjectStore('library', { keyPath: 'key' });
      db.createObjectStore('catalog', { keyPath:'key' });
      if (event.oldVersion < 2) db.createObjectStore('drafts', { keyPath: 'key' });
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('Biblioteca em uso'));
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => db.close();
      const transaction = (mode, run, table = 'library') => new Promise((done, fail) => {
        const tx = db.transaction(table, mode);
        const op = run(tx.objectStore(table));
        tx.oncomplete = () => done(op.result);
        tx.onabort = () => fail(tx.error ?? new DOMException('Rascunho alterado', 'AbortError'));
      });
      resolve({
        state: () => transaction('readonly', store => store.get('current'), 'catalog'),
        commit: (revision, changes, remove, put, clearNotes) => new Promise((done, fail) => {
          const tx = db.transaction(['catalog','drafts','library'],'readwrite');
          tx.onabort = () => fail(tx.error || Error('Dados alterados. Recarregue o Lab.'));
          tx.oncomplete = () => done();
          const store = tx.objectStore('catalog');
          const drafts = tx.objectStore('drafts');
          const current = store.get('current');
          current.onsuccess = () => {
            if ((current.result?.revision || 0) !== revision) return tx.abort();
            if (remove) {
              const old = drafts.get(remove.key);
              old.onsuccess = () => {
                if (!old.result || old.result.fitRevision !== remove.fitRevision) tx.abort();
              };
              drafts.delete(remove.key);
            }
            if (put) drafts.add(put);
            for (const key of clearNotes) tx.objectStore('library').delete(key);
            store.put({ key:'current', revision:revision + 1, changes });
          };
        }),
        drafts: () => transaction('readonly', store => store.getAll(), 'drafts'),
        saveFit: (item, fit) => transaction('readwrite', store => {
          const read = store.get(item.key);
          read.onsuccess = () => {
            const current = read.result;
            if (!current || current.fitRevision !== item.fitRevision) {
              store.transaction.abort();
              return;
            }
            current.fit = fit;
            current.fitRevision = (current.fitRevision || 0) + 1;
            store.put(current);
          };
          return read;
        }, 'drafts'),
        addDraft: item => transaction('readwrite', store => store.add(item), 'drafts'),
        read: () => transaction('readonly', store => store.getAll()),
        save: record => transaction('readwrite', store =>
          record.favorite || record.note ? store.put(record) : store.delete(record.key)),
      });
    };
  });
}
