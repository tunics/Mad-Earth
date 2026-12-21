import { validPattern, applicable, type Variant } from './fragments.ts';
import type { LocaleId } from '../i18n';

export const events = [
  'start',
  'weapons',
  'kill',
  'multi',
  'famous',
  'lucky',
  'final',
  'finish',
  'underdog',
  'poor',
  'oil',
  'wreck_hit',
  'drop',
  'idle', 'rear', 'evade', 'gun', 'mine', 'selfMine', 'doubleMine', 'aside',
  'survivor',
  'end',
] as const;
export type Cue = (typeof events)[number];
export const cueLimit=(cue:Cue)=>['kill','multi','famous'].includes(cue)?3:['idle','aside','lucky'].includes(cue)?2:1;
export type Speaker = 'narrator' | 'commentator';
export type Conditions = {
  track?: string;
  team?: string;
  driver?: string;
  personality?: string;
  weapon?: string;
  position?: number;
  lap?: number | 'final';
  hpBelow?: number;
  killsAbove?: number;
  cashBelow?: number;
  isPlayerTeam?: boolean;
  isFamous?: boolean;
  isChampion?: boolean;
};
export interface Line {
  id: string;
  speaker: Speaker;
  text: string;
  audio?: string;
  alternate?: string;
  variant?: Variant;
  weight?: number;
  volume?: number;
  cooldown?: number;
  emotion?: string;
  maxPlays?: number;
  reading?: string;
  direction?: string;
  speed?: string;
  energy?: string;
  intensity?: number;
  conditions?: Conditions;
  responses?: string[];
  responseGroup?: Cue;
}
export type Catalog = Partial<Record<Cue, Line[]>>;
export type Project = { revision?:string; studioVersion?:number; catalog: Catalog; files: Record<string, Blob> };
export const lines = (cat: Catalog) => Object.values(cat).flat();
export const fileName = /^[^/\\?#:%\x00-\x1f]+\.(mp3|ogg|wav)$/i;
const simple = /^[\w-]+$/;
export function validate(cat: Catalog) {
  if (!cat || typeof cat !== 'object' || !Object.keys(cat).length) throw Error('Catálogo vazio');
  const ids = new Set<string>();
  for (const [key, list] of Object.entries(cat)) {
    if (!events.includes(key as Cue) || !Array.isArray(list)) throw Error('Evento inválido · ' + key);
    for (const l of list) {
      if (!l || typeof l.id !== 'string' || !simple.test(l.id) || ids.has(l.id))
        throw Error('ID inválido ou repetido · ' + l?.id);
      ids.add(l.id);
      if(l.maxPlays!==undefined && (!Number.isInteger(l.maxPlays)||l.maxPlays<1||l.maxPlays>20))
        throw Error('Limite de repetições inválido · '+l.id);
      for(const value of [l.emotion,l.reading,l.direction,l.speed,l.energy])
        if(value!==undefined && (typeof value!=='string'||value.length>800))throw Error('Direção inválida · '+l.id);
      if (l.variant !== undefined) {
        const v = l.variant;
        if (!v || l.speaker !== 'narrator' || !l.audio || typeof v.pattern !== 'string' ||
            !validPattern(v.pattern) || !Number.isFinite(v.gap) || v.gap < 0 || v.gap > 500 ||
            !Array.isArray(v.entries) || !v.entries.length ||
            v.entries.some(e=>!e || !['team','title'].includes(e.kind) || !applicable(v.pattern,e) ||
              !['o','a',''].includes(e.article) || ![e.name,e.key,e.speech].every(x=>typeof x==='string' && x.trim())))
          throw Error('Montagem inválida · '+l.id);
      }
      if (!['narrator', 'commentator'].includes(l.speaker) || typeof l.text !== 'string' || !l.text.trim())
        throw Error('Personagem ou texto · ' + l.id);
      for (const name of [l.audio, l.alternate])
        if (name !== undefined && (typeof name !== 'string' || !fileName.test(name)))
          throw Error('Arquivo inválido · ' + l.id);
      for (const [v, max] of [
        [l.volume, 2],
        [l.weight, 100],
        [l.cooldown, 3600],
        [l.intensity, 1],
      ] as const)
        if (v !== undefined && (!Number.isFinite(v) || v < 0 || v > max))
          throw Error('Valor fora do limite · ' + l.id);
      if (
        l.conditions !== undefined &&
        (!l.conditions || typeof l.conditions !== 'object' || Array.isArray(l.conditions))
      )
        throw Error('Condições · ' + l.id);
      for (const [k, v] of Object.entries(l.conditions ?? {})) {
        const ok = ['team', 'driver', 'track', 'personality', 'weapon'].includes(k)
          ? typeof v === 'string'
          : ['isPlayerTeam', 'isFamous', 'isChampion'].includes(k)
            ? typeof v === 'boolean'
            : (k === 'lap' && v === 'final') ||
              (['position', 'lap', 'cashBelow', 'killsAbove', 'hpBelow'].includes(k) &&
                typeof v === 'number' &&
                Number.isFinite(v) &&
                (k !== 'hpBelow' || (v >= 0 && v <= 1)));
        if (!ok) throw Error('Condição inválida · ' + k);
      }
    }
  }
  const speakers = new Map(lines(cat).map(l=>[l.id,l.speaker]));
  for (const l of lines(cat)) {
    if (
      l.responses !== undefined &&
      (!Array.isArray(l.responses) || l.responses.some((id) => !speakers.has(id) || speakers.get(id) === l.speaker))
    )
      throw Error('Resposta ausente · ' + l.id);
    if (l.responseGroup !== undefined && !cat[l.responseGroup]?.some((r) => r.speaker !== l.speaker))
      throw Error('Grupo sem resposta · ' + l.id);
  }
}
export function matches(l: Line, ctx: Conditions & { last?: boolean }) {
  return Object.entries(l.conditions ?? {}).every(([key, v]) => {
    const actual = ctx[key as keyof Conditions];
    if (key === 'lap' && v === 'final') return ctx.last;
    if (key === 'killsAbove') return typeof actual === 'number' && actual > Number(v);
    if (key === 'cashBelow' || key === 'hpBelow') return typeof actual === 'number' && actual < Number(v);
    return actual === v;
  });
}
export function replies(cat: Catalog, line: Line) {
  return (
    line.responseGroup
      ? (cat[line.responseGroup] ?? [])
      : lines(cat).filter((r) => line.responses?.includes(r.id))
  ).filter((r) => r.speaker !== line.speaker);
}

export const base = (locale: LocaleId) => './audio/voice/' + locale + '/';
export const pathOf = (l: Line, alternate = false) => l.speaker + '/' + (alternate ? l.alternate : l.audio);
export async function recording(project: Project, locale: LocaleId, l: Line, alternate = false) {
  const path = pathOf(l, alternate);
  if (project.files[path]) return project.files[path];
  const res = await fetch(
    base(locale) + l.speaker + '/' + encodeURIComponent((alternate ? l.alternate : l.audio)!), {cache:'no-cache'},
  );
  if (!res.ok || res.headers.get('content-type')?.includes('html')) throw Error(path);
  return res.blob();
}

// Store the editable catalog and imported clips together, only on explicit save.
export function draft(locale: LocaleId, value?: Project | null) {
  return voiceStore<Project>(locale,value);
}

// Studio keys never shadow the locale keys read by the race.
export function voiceStore<T>(key:string, value?:T|null, once=false, clearKey?:string):Promise<T|undefined> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('mad-earth-voice-lab', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('projects');
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const db = req.result,
        tx = db.transaction('projects', value === undefined ? 'readonly' : 'readwrite');
      const store = tx.objectStore('projects');
      // Applying or restoring a catalog must also clear its working copy atomically.
      if (clearKey && value !== undefined) store.delete(clearKey);
      const op =
        value === undefined
          ? store.get(key)
          : value === null
            ? store.delete(key)
            : once ? store.getKey(key) : store.put(value, key);
      if (once && value != null) op.onsuccess = () => {
        if (op.result === undefined) store.add(value,key);
      };
      tx.oncomplete = () => {
        db.close();
        resolve(value === undefined ? op.result : undefined);
      };
      tx.onabort = () => {
        db.close();
        reject(tx.error);
      };
    };
  });
}
export async function loadProject(locale: LocaleId, original = false): Promise<Project> {
  const saved = original ? undefined : await draft(locale).catch(() => undefined);
  if (saved) {
    validate(saved.catalog);
    if(saved.studioVersion)return saved;
    // Offer the new take to existing drafts only for the unchanged original recording.
    if (locale === 'pt-BR') {
      const originalLine = saved.catalog.weapons?.find(l => l.id === 'weapons_4' && l.speaker === 'commentator');
      if (originalLine?.audio === 'weapons_4.wav' && (!originalLine.alternate || (originalLine.alternate === 'weapons_4_dark.wav' && !saved.files[pathOf(originalLine, true)])) &&
          !saved.files[pathOf(originalLine)] && originalLine.text === 'Eu gostava mais quando eles só dirigiam.') {
        originalLine.alternate = 'weapons_4_whisper.wav';
      }
    }
    // Bring the new broadcast into pre-release drafts once, preserving local edits.
    if(locale==='pt-BR' && !lines(saved.catalog).some(l=>l.id.startsWith('br02_'))){
      const published=await loadProject(locale,true).catch(()=>undefined);
      if(published) for(const cue of events){
        const existing=new Set(lines(saved.catalog).map(l=>l.id));
        const additions=published.catalog[cue]?.filter(l=>/^br0[12]_/.test(l.id) && !existing.has(l.id))??[];
        if(additions.length)saved.catalog[cue]=[...additions,...(saved.catalog[cue]??[])];
      }
    }
    return saved;
  }
  const res = await fetch(base(locale) + 'broadcast.json', { cache: 'no-cache' });
  if (!res.ok) throw Error('broadcast.json · ' + res.status);
  const catalog = await res.json();
  validate(catalog);
  return { catalog, files: {} };
}
