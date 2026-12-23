import { poseFor } from './pilot-fit.js';
import { manage } from './pilot-admin.js';
import { setupBench } from './pilot-bench.js';
import { setupImport, draftImage, draftDetails } from './pilot-import.js';
import { catalog, characterPresets, createPortrait, presets } from '../portraits/driver.js';
import { slots, libraryItems, filterItems, openLibrary } from './pilot-library-model.js';

const $ = id => document.getElementById(id);
const crops = {
  face: '0 122 1080 1000', hair: '50 100 980 650',
  eyes: '215 443 650 394', brows: '215 357 650 394',
  nose: '292 563 496 300', mouth: '295 748 490 297',
  headgear: '0 508 410 330', neck: '120 810 840 510', suit: '0 920 1080 520',
};
const features = {
  eyes: ['orb0', 'orb1', 'socket0', 'socket1'],
  brows: ['brow0', 'brow1'], nose: ['nose'], mouth: ['lips'],
};

// Renderização neutra e estática. Cada miniatura usa os recortes e IDs do próprio rig.
function thumbnail(item, entry) {
  if (entry && ['blink','front','back','ear_right','ear_left'].includes(entry.pose))
    return draftImage(entry, item.slot);
  if (item.draft) return draftImage(item.entries[0], item.type);
  const reference = characterPresets.find(p => p.dna.gender === item.gender) || characterPresets[0];
  const dna = structuredClone(reference.dna);
  dna.parts[item.slot] = item.id;
  const host = document.createElement('div');
  const expression = entry && Object.values(presets).find(p => poseFor(item.slot,p,[entry],null) === entry.pose);
  const instance = createPortrait(host, { dna, ...expression, idle: false, blink: false, back: false });
  const svg = instance.svg;
  svg.remove();
  instance.destroy();
  svg.setAttribute('viewBox', crops[item.slot]);
  svg.setAttribute('aria-hidden', 'true');
  svg.querySelectorAll('[style*="display: none"]').forEach(node => node.remove());
  svg.querySelector('title')?.remove();
  const parts = features[item.slot];
  if (parts) {
    const keep = parts.map(part => svg.querySelector('[data-part="' + part + '"]'));
    svg.replaceChildren(svg.querySelector('defs'), ...keep);
    svg.style.background = dna.colors.skin;
  }
  if (item.slot === 'suit') svg.setAttribute('preserveAspectRatio', 'xMidYMax slice');
  return svg;
}

export function createLibrary({ getParts, getDNA, applyPart, refreshCatalog }) {
  const items = libraryItems(catalog);
  const cards = new Map();
  const records = new Map();
  const filters = { slot: '', favorites: false, query: '' };
  const history = [];
  let db;
  let selected;
  let loading;
  let draftsOnly = false;
  setupImport({
    exists: key => items.some(item => item.key === key),
    async save(item) {
      await db.addDraft(item);
      items.unshift(item);
      resetFilters(true);
      $('libMessage').textContent = 'Rascunho salvo. Clique na miniatura para ajustar.';
    },
  });
  const dialog = $('pieceInfo');
  const adjust = setupBench({
    getDNA,
    async save(item, fit) {
      const saved = await db.saveFit(item, fit);
      item.fit = saved.fit;
      item.fitRevision = saved.fitRevision;
      if (dialog.open) { draftDetails(selected); manage(selected, refresh); }
      updateCards();
    },
  });
  $('draftFit').onclick = () => adjust(selected, $('draftFile').selectedIndex);

  function warn() {
    $('libWarning').hidden = false;
    $('libWarning').textContent = 'Armazenamento indisponível. Notas e favoritos valem só nesta sessão. Para importar, habilite o armazenamento local e recarregue.';
  }

  async function change(item, update) {
    const record = { key: item.key, ...records.get(item.key), ...update };
    records.set(item.key, record);
    if (filters.favorites || filters.query) render();
    else updateCards();
    try {
      if (db) await db.save(record);
    } catch { warn(); }
  }

  function info(item) {
    selected = item;
    $('pieceTitle').textContent = item.name;
    $('pieceId').textContent = item.category + ' · ' + item.key;
    $('pieceNote').value = records.get(item.key)?.note || '';
    draftDetails(item);
    if (!item.draft) $('pieceImage').replaceChildren(thumbnail(item));
    manage(item, refresh, entry => $('pieceImage').replaceChildren(thumbnail(item,entry)));
    dialog.returnValue = '';
    dialog.showModal();
  }

  function refresh({remove,put,message,clear}) {
      dialog.close();
      history.length = 0;
      for (const key of clear) records.delete(key);
      const drafts = items.filter(i => i.draft && i !== remove);
      if (put) drafts.unshift(put);
      items.splice(0,items.length,...drafts,...libraryItems(catalog));
      observer?.disconnect();
      cards.clear();
      refreshCatalog();
      resetFilters(!!put);
      $('libMessage').textContent = message;

  }

  dialog.onclose = () => {
    if (dialog.returnValue === 'save') change(selected, { note: $('pieceNote').value.trim() });
    $('pieceImage').replaceChildren();
  };

  function fillThumb(node) {
    if (node.childElementCount === 0) node.append(thumbnail(items.find(i => i.key === node.dataset.key)));
  }

  const observer = typeof IntersectionObserver !== 'undefined' && new IntersectionObserver(entries => {
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting || !target.isConnected) continue;
      observer.unobserve(target);
      fillThumb(target);
    }
  }, { rootMargin: '150px' });

  function makeCard(item) {
    const card = document.createElement('div');
    card.className = 'lib-card';
    card.innerHTML = `
      <button class="lib-use">
        <span class="lib-thumb"></span>
        <span class="lib-caption"><small></small><strong></strong></span>
      </button>
      <button class="lib-star"></button>
      <button class="lib-note">Gerenciar</button>`;
    const use = card.querySelector('.lib-use');
    const star = card.querySelector('.lib-star');
    const note = card.querySelector('.lib-note');
    const thumb = card.querySelector('.lib-thumb');
    thumb.dataset.key = item.key;
    card.querySelector('small').textContent = item.category + (item.gender ? ' · ' + item.gender : '');
    if (item.draft) {
      const badge = document.createElement('span');
      badge.className = 'draft-label';
      badge.textContent = 'Rascunho';
      use.append(badge);
    }
    card.querySelector('strong').textContent = item.name;
    use.title = item.draft ? 'Ajustar rascunho · ' + item.name : 'Usar no piloto · ' + item.label;
    use.onclick = () => {
      if (item.draft) return adjust(item);
      const old = getParts()[item.slot];
      if (old === item.id) return;
      history.push([item.slot, old]);
      applyPart(item.slot, item.id);
      $('libMessage').textContent = item.category + ' · ' + item.name;
      updateCards();
    };
    star.setAttribute('aria-label', 'Favoritar ' + item.name);
    star.onclick = () => change(item, { favorite: !records.get(item.key)?.favorite });
    if (item.id === 'bald' && !item.draft) note.textContent = 'Notas';
    note.setAttribute('aria-label', 'Gerenciar ' + item.name);
    note.onclick = () => info(item);
    if (observer) observer.observe(thumb);
    else fillThumb(thumb);
    return { card, use, note, star };
  }

  function updateCards() {
    const parts = getParts();
    for (const item of items) {
      const refs = cards.get(item.key);
      if (!refs) continue;
      const record = records.get(item.key);
      if (item.draft) {
        const adjusted = Object.values(item.fit || {}).some(f => f.x || f.y || f.scale !== 100);
        refs.use.querySelector('.draft-label').textContent = adjusted ? 'Rascunho ✓' : 'Rascunho';
        refs.use.title = (adjusted ? 'Encaixe salvo · ' : 'Ajustar rascunho · ') + item.name;
      } else refs.use.setAttribute('aria-pressed', parts[item.slot] === item.id);
      refs.star.setAttribute('aria-pressed', !!record?.favorite);
      refs.star.textContent = record?.favorite ? '★' : '☆';
      refs.star.title = record?.favorite ? 'Remover das favoritas' : 'Favoritar';
      refs.note.title = record?.note || 'Gerenciar modelo e notas';
      refs.note.classList.toggle('filled', !!record?.note);
    }
    $('libUndo').disabled = history.length === 0;
  }

  $('libUndo').onclick = () => {
    const [slot, id] = history.pop();
    applyPart(slot, id);
    $('libMessage').textContent = 'Última troca desfeita.';
    updateCards();
  };

  for (const [slot, label] of [['', 'Todas'], ...slots]) {
    const button = document.createElement('button');
    button.dataset.slot = slot;
    button.append(label, document.createElement('span'));
    button.onclick = () => {
      filters.slot = slot;
      render();
    };
    $('libCategories').append(button);
  }

  function render() {
    const drafts = items.filter(i => i.draft);
    $('libDrafts').querySelector('span').textContent = drafts.length;
    $('libDrafts').classList.toggle('on', draftsOnly);
    $('libDrafts').setAttribute('aria-pressed', draftsOnly);
    const matches = filterItems(draftsOnly ? drafts : items, records, { ...filters, slot: '' });
    for (const button of $('libCategories').children) {
      const slot = button.dataset.slot;
      const active = slot === filters.slot;
      button.classList.toggle('on', active);
      button.setAttribute('aria-pressed', active);
      button.lastElementChild.textContent = matches.filter(i => !slot || i.slot === slot).length;
    }
    const visible = matches.filter(i => !filters.slot || i.slot === filters.slot);
    $('libCount').textContent = visible.length + ' / ' + items.length;
    $('libEmpty').hidden = visible.length > 0;
    $('libFavorites').classList.toggle('on', filters.favorites);
    $('libFavorites').setAttribute('aria-pressed', filters.favorites);
    const focused = document.activeElement;
    $('libCards').replaceChildren(...visible.map(item => {
      if (!cards.has(item.key)) cards.set(item.key, makeCard(item));
      return cards.get(item.key).card;
    }));
    if ($('libCards').contains(focused)) focused.focus({ preventScroll: true });
    updateCards();
  }

  $('libSearch').oninput = e => {
    filters.query = e.target.value;
    render();
  };
  $('libFavorites').onclick = () => {
    filters.favorites = !filters.favorites;
    render();
  };
  $('libDrafts').onclick = () => resetFilters(!draftsOnly);
  $('libClear').onclick = () => resetFilters(false);
  function resetFilters(showDrafts) {
    draftsOnly = showDrafts;
    $('libMessage').textContent = showDrafts ? 'Clique no rascunho para ajustar no piloto.' : 'Clique na peça para usar ou em Gerenciar para editar.';
    filters.query = filters.slot = $('libSearch').value = '';
    filters.favorites = false;
    render();
  }

  return async function open() {
    history.length = 0;
    $('libMessage').textContent = draftsOnly ? 'Clique no rascunho para ajustar no piloto.' : 'Clique na peça para usar ou em Gerenciar para editar.';
    updateCards();
    loading ??= openLibrary().then(async store => {
      db = store;
      const [rows, drafts] = await Promise.all([db.read(), db.drafts()]);
      for (const row of rows) if (!records.has(row.key)) records.set(row.key, row);
      items.unshift(...drafts.sort((a, b) => b.createdAt - a.createdAt));
      $('libImport').disabled = false;
    }).catch(warn);
    await loading;
    render();
  };
}
