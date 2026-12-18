import { applicable, validPattern } from '../src/audio/fragments.ts';
// Offline only. No file writes, billing or publication.
export function approvedCatalog(book) {
  if(book.version!==2) throw Error('Reabra o laboratório e exporte a revisão atual dos títulos.');
  const catalog = Object.create(null);
  const seen = new Set();
  for (const row of book.rows) {
    if (row.status !== 'Aprovado') continue;
    const { cue, id } = row;
    if (!/^[a-z_]+$/.test(cue) || !/^br01_[a-z_]+_\d+$/.test(id) ||
        !id.startsWith('br01_' + cue + '_') || seen.has(id) || !row.narrator.trim())
      throw Error('Roteiro inválido ' + id);
    seen.add(id);
    const group = catalog[cue] ??= [];
    const line = (speaker, suffix) => ({
      id: id + suffix, speaker, text: row[speaker].trim(), audio: id + suffix + '.wav',
    });
    const host = line('narrator', '_n');
    if (row.pattern) {
      if (!validPattern(row.pattern) || row.pattern.includes('{titleWithArticle}')) throw Error('Modelo inválido '+id);
      const entries=book.names.filter(e=>applicable(row.pattern,e) && e.category!=='mechanic');
      if (!entries.length || entries.some(e=>!e.speech.trim())) throw Error('Nomes inválidos '+id);
      host.variant={pattern:row.pattern,gap:book.gap,entries};
    }
    group.push(host);
    if (row.commentator.trim()) {
      const answer = line('commentator', '_c');
      host.responses = [answer.id];
      group.push(answer);
    }
  }
  return catalog;
}
