import {piecesFor} from './fragments';
import type { Status } from './studioPublish';
import seed from './cabin.json';
import { retireAlternates, draft, events, loadProject, pathOf, replies, voiceStore, type Project, type Line, type Catalog } from './voiceManifest';
import type { LocaleId } from '../i18n';

export type Book = typeof seed;
const storage = 'mad-earth-cabin-writing-br01';
export function migrateBook(raw:string|null) {
  try {
    const saved = JSON.parse(raw || 'null') as Book | null;
    if(saved?.rows && saved.version!==seed.version) {
      const replaced = [
        'Fora da prova! Ele deu tudo de si!', 'Mais um eliminado! Vamos ver de novo?',
        'E lá se vai mais um dos seus criadores!', 'Por um triz! Tá vivo!',
        'Bandeirada! Temos um vencedor!', 'Vitória! Hoje esse humano entra pra história!',
        'Temos um único sobrevivente! O pódio é todo dele!', 'Sobrou um! Pode parar, a vitória é sua!',
        'Adeus a um ídolo! A loja oficial já tá de luto!', 'Deixa ele comemorar antes de contar que tem outra.',
        'Pode parar mesmo. Ele precisa ouvir isso duas vezes.', 'Uma vez já foi bastante pra ele.',
        'Adeus, {title}! Uma lenda se despede das pistas!', 'Olha o óleo, {title}! Segura essa traseira!',
        'Só sobrou você, {title}! Pode parar, a vitória é sua!'
      ];
      const previous = new Map(saved.rows.map(r=>[r.id,r]));
      return {...saved,version:seed.version,names:seed.names.map(n=>{const old=saved.names?.find(e=>e.key===n.key && e.name===n.name);return old && old.name===n.name && old.speech!==old.name?{...n,speech:old.speech}:n}),rows:seed.rows.map(r=>{const old=previous.get(r.id);if(!old)return r;
        const pattern=old.pattern===undefined||replaced.includes(old.pattern)?r.pattern:old.pattern.replaceAll('{titleWithArticle}','{title}');
        return {...old,pattern,narrator:replaced.includes(old.narrator)?r.narrator:old.narrator,
          commentator:replaced.includes(old.commentator)?r.commentator:old.commentator,
          status:old.status==='Descartado'?'Descartado':'Pendente'}})};
    }
    if (saved?.rows && saved.narrator && saved.commentator) return {...seed,...saved,rows:saved.rows.map(r=>{
      if(typeof r.pattern==='string') return r;
      const initial=seed.rows.find(x=>x.id===r.id);
      return {...r,pattern:initial?.narrator===r.narrator && r.status==='Pendente'?initial.pattern:''};
    })};
  } catch { /* storage unavailable */ }
  return seed;
}

export const workingKey = (locale:LocaleId) => 'studio:working:v1:' + locale;
export const bookKey = 'studio:book:v1';
export function fold(s:string) {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
}

export function indexCatalog(catalog:Catalog, book?:Book) {
  const notes = new Map<string, string>();
  for (const row of book?.rows ?? []) {
    const original = seed.rows.find(r=>r.id===row.id);
    for (const role of ['narrator','commentator'] as const) {
      if (row[role] && original?.[role] !== row[role]) notes.set(row.id+'_'+role[0],row[role]);
    }
  }
  const parents = new Map<string,Line[]>();
  const entries = events.flatMap(cue=>(catalog[cue]??[]).map((line,index)=>{
    const next = replies(catalog,line);
    for (const reply of next) parents.set(reply.id,[...parents.get(reply.id)??[],line]);
    const text = notes.get(line.id);
    return {cue,line,index,next,suggestion:text!==line.text ? text : undefined,
      search:fold([line.id,line.text,line.audio,line.alternate,line.variant?.pattern,text].join(' '))};
  }));
  return entries.map(row=>({...row,prev:parents.get(row.line.id)??[]}));
}
export type StudioRow = ReturnType<typeof indexCatalog>[number];

export function changes(project:Project, base:Catalog) {
  const previous = new Map(events.flatMap(cue=>(base[cue]??[]).map(l=>[l.id,JSON.stringify([cue,l])] as const)));
  const ids = new Set<string>();
  for (const cue of events) for (const l of project.catalog[cue]??[]) {
    if ((l.variant&&piecesFor(l.variant).some(p=>project.files['narrator/'+p.audio])) || previous.get(l.id)!==JSON.stringify([cue,l]) || (l.audio&&project.files[pathOf(l)]) ||
        (l.alternate&&project.files[pathOf(l,true)])) ids.add(l.id);
    previous.delete(l.id);
  }
  return new Set([...ids,...previous.keys()]);
}

// The old writing book contains only batch 01. Keep its reviews and never
// rebuild the race catalog from it (that would drop all later events).
export async function openStudio(locale:LocaleId,status?:Status) {
  const published:Project=status?{catalog:status.catalog,files:{}}:await loadProject(locale,true);
  const saved = await draft(locale);
  const legacy = locale==='pt-BR' ? localStorage.getItem(storage) : null;
  await voiceStore('studio:before-v1:'+locale,{saved,legacy},true);
  const active = saved ? await loadProject(locale) : published;
  const existing = await voiceStore<Book>(bookKey);
  const book = existing ?? migrateBook(localStorage.getItem(storage));
  if(!existing && locale==='pt-BR') await voiceStore(bookKey,book,true);
  const working = await voiceStore<Project>(workingKey(locale));
  if(working)retireAlternates(working);
  return {published,book,working,active,local:!!saved,status};
}

