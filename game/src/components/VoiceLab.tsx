import { Retakes } from './Retakes';
import {piecesFor} from '../audio/fragments';
import { WritingRoom } from './WritingRoom';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Mic, Play, Plus, Square, X } from 'lucide-react';
import { useI18n, type LocaleId } from '../i18n';
import {
  base,
  draft,
  events,
  fileName,
  lines,
  loadProject,
  pathOf,
  recording,
  replies,
  validate,
  type Project,
  type Cue,
  type Line,
  type Catalog,
} from '../audio/voiceManifest';
import { audioMixer } from '../audio/audioMixer';
import { VoicePlayer, settings, configure, preferredTake } from '../audio/voicePlayer';
import { button, VoiceSettings } from './Booth';

const names: Record<Cue, string> = {
  start: 'Largada',
  weapons: 'Armas liberadas',
  kill: 'Eliminação',
  multi: 'Eliminações em série',
  famous: 'Celebridade',
  lucky: 'Sorte / ejeção',
  final: 'Última volta',
  finish: 'Bandeirada',
  underdog: 'Zebra na ponta',
  poor: 'Equipe em crise',
  oil: 'Óleo',
  wreck_hit: 'Destroços',
  drop: 'Patrocínio',
  idle: 'Mundo de Mad Earth',
  rear:'Míssil na traseira', evade:'Desvio de míssil', gun:'Rajada', mine:'Mina',
  selfMine:'Própria mina', doubleMine:'Duas minas', aside:'Comentarista espontâneo',
  survivor: 'Último sobrevivente',
  end: 'Encerramento',
};
const field =
  'w-full rounded border border-zinc-700 bg-zinc-950 px-2.5 py-2 text-sm text-zinc-100 focus:border-amber-500 outline-none';
function download(blob: Blob, name: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
type Take = { line: Line; alt: boolean };
function Listen({ project, locale, retake }: { retake?:(key:string)=>void; project: Project; locale: LocaleId }) {
  const [current, setCurrent] = useState('');
  const [lengths, setLengths] = useState<Record<string, number>>({});
  const [whispering, setWhispering] = useState(settings.whisper);
  const session = useRef<{ player: VoicePlayer; timer?: number } | null>(null);
  const cat = project.catalog;
  const takes = lines(cat).flatMap((line) =>
    [false, true].filter((alt) => (alt ? line.alternate : line.audio)).map((alt) => ({ line, alt })),
  );
  const source = takes.find(t => locale === 'pt-BR' && t.alt && t.line.id === 'weapons_4' && t.line.alternate === 'weapons_4_whisper.wav');
  const dark = source && { line: { ...source.line, audio: 'weapons_4_dark.wav' }, alt: false };
  if (dark && source) takes.splice(takes.indexOf(source)+1, 0, dark);
  const key = (t: Take) => pathOf(t.line, t.alt);
  function stop() {
    const active = session.current;
    session.current = null;
    if (active) {
      clearTimeout(active.timer);
      active.player.stop();
    }
    setCurrent('');
  }
  useEffect(() => {
    let mounted = true;
    const urls: string[] = [];
    const tags: HTMLAudioElement[] = [];
    for (const t of takes) {
      const file = key(t),
        blob = project.files[file];
      const tag = new Audio();
      tags.push(tag);
      tag.preload = 'metadata';
      tag.onloadedmetadata = () => {
        if (mounted && Number.isFinite(tag.duration))
          setLengths((prev) => ({ ...prev, [file]: tag.duration }));
      };
      if (blob) {
        const url = URL.createObjectURL(blob);
        urls.push(url);
        tag.src = url;
      } else
        tag.src =
          base(locale) +
          t.line.speaker +
          '/' +
          encodeURIComponent((t.alt ? t.line.alternate : t.line.audio)!);
    }
    return () => {
      mounted = false;
      stop();
      for (const tag of tags) {
        tag.onloadedmetadata = null;
        tag.removeAttribute('src');
        tag.load();
      }
      urls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [project, locale]);
  function play(queue: Take[]) {
    stop();
    audioMixer.unlock();
    const active: { player: VoicePlayer; timer?: number } = {
      player: new VoicePlayer(project, locale, () => {}),
    };
    session.current = active;
    function next(i: number) {
      if (session.current !== active) return;
      if (i === queue.length) {
        stop();
        return;
      }
      const take = queue[i];
      setCurrent(key(take));
      void active.player.play(
        take.line,
        () => {
          active.timer = window.setTimeout(() => next(i + 1), 400);
        },
        take.alt,
      );
    }
    next(0);
  }
  function listen(t: Take, label: string) {
    const file = key(t),
      playing = current === file;
    return (
      <button
        key={file}
        aria-pressed={playing}
        className={button + ' flex items-center gap-2 aria-pressed:bg-amber-400 aria-pressed:text-black'}
        onClick={() => (playing ? stop() : play([t]))}
      >
        {playing ? <Square size={13} /> : <Play size={13} />}
        {label}
        <span className="opacity-75 tabular-nums">{lengths[file] ? lengths[file].toFixed(1)+' s' : '…'}</span>
      </button>
    );
  }
  const rows = events.flatMap((cue) => (cat[cue] ?? []).map((line) => ({ cue, line })));
  const special = rows.find((r) => r.line === source?.line);
  return (
    <div className="flex-1 overflow-auto">
      <div className="max-w-5xl mx-auto px-5 pb-6">
        <div className="sticky top-0 z-10 bg-[#0b0b0d] flex flex-wrap gap-2 items-center py-4">
          {retake && <button className={button} onClick={()=>{stop();retake("")}}>Regenerar em lote</button>}
          <button
            disabled={!takes.length}
            className={button + ' flex items-center gap-2 text-amber-300'}
            onClick={() => play(takes)}
          >
            <Play size={14} />
            Ouvir todas ({takes.length})
          </button>
          <button className={button + ' flex items-center gap-2'} disabled={!current} onClick={stop}>
            <Square size={13} />
            Parar
          </button>
          <span className="text-zinc-400 ml-auto">
            {takes.length ? 'Áudios locais · sem consumo de créditos' : 'Este idioma tem apenas legendas'}
          </span>
        </div>
        {special && (
          <section className="rounded-lg border border-amber-600/60 bg-amber-500/5 p-4 mb-4">
            <div className="text-amber-400 uppercase tracking-widest font-mono">
              Algenib / {names[special.cue]}
            </div>
            <p className="text-lg my-3">{special.line.text}</p>
            <div className="flex flex-wrap gap-2 items-center">
              {listen({ line: special.line, alt: false }, 'Original')}
              {source && listen(source, 'Meio-sussurro')}
              {dark && listen(dark, 'Sombrio')}
              <button
                className={button}
                onClick={() => play(takes.filter(t => t.line === special.line || t === dark))}
              >
                Comparar as três
              </button>
              <label className="ml-auto flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={whispering}
                  className="accent-amber-400"
                  onChange={(e) => {
                    setWhispering(e.target.checked);
                    configure({ whisper: e.target.checked });
                  }}
                />
                Usar meio-sussurro na corrida
              </label>
            </div>
          </section>
        )}
        {rows.map(({ cue, line }, i) => {
          const host = line.speaker === 'narrator',
            answer = replies(cat, line).find((r) => r.audio);
          return (
            <div key={i} className="flex flex-wrap gap-3 items-center border-b border-zinc-800 py-3">
              <div className="w-36">
                <div className="font-bold">{names[cue]}</div>
                <div className="text-zinc-400 mt-1">{host ? 'Narrador' : 'Comentarista'}</div>
              </div>
              <div className="flex-1 min-w-44 text-sm">{line.text}</div>
              {line.audio
                ? listen(
                    { line, alt: false },
                    host ? (line.alternate ? 'Fenrir' : 'Ouvir') : line.alternate ? 'Original' : 'Ouvir',
                  )
                : 'Só legenda'}
              {retake && line.audio && <button className={button} onClick={()=>{stop();retake(pathOf(line,preferredTake(line)))}}>Regenerar</button>}
              {line.alternate && listen({ line, alt: true }, host ? 'Puck' : 'Meio-sussurro')}
              {line.audio && answer && (
                <button
                  className={button + ' text-amber-300'}
                  onClick={() => play([line, answer, ...replies(cat,answer).filter(r=>r.audio).slice(0,1)].map((l) => ({ line: l, alt: preferredTake(l) })))}
                >
                  ▶ Diálogo
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Lab({ close }: { close: () => void }) {
  const [locale, setLocale] = useState<LocaleId>(useI18n().locale);
  const [project, setProject] = useState<Project>({ catalog: {}, files: {} });
  const [retake,showRetake]=useState<string|null>(null);
  const [tab,setTab] = useState('Audição');
  const editing = tab === 'Editor avançado';
  const [cue, setCue] = useState<Cue>('start');
  const [idx, select] = useState(0);
  const [role, filter] = useState('');
  const [msg, say] = useState('Carregando…');
  const [dirty, mark] = useState(false);
  const [busy, lock] = useState(false);
  const [live, show] = useState<Line | null>(null);
  const player = useRef<VoicePlayer | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const [conditions, edit] = useState('');
  const cat = project.catalog;
  const list = cat[cue] ?? [];
  const line = list[idx];
  function stop() {
    window.clearTimeout(timer.current);
    player.current?.stop();
    player.current = null;
  }
  function leave() {
    return !dirty || window.confirm('Descartar alterações que ainda não foram salvas?');
  }
  function open(p: Project) {
    stop();
    setProject(p);
    mark(false);
    filter('');
    select(0);
    setCue(events.find((k) => p.catalog[k]?.length) ?? 'start');
    say('Catálogo carregado · ' + lines(p.catalog).length + ' falas');
  }
  useEffect(() => {
    let mounted = true;
    loadProject(locale)
      .then((p) => {
        if (mounted) open(p);
      })
      .catch((e) => {
        if (mounted) say(String(e));
      });
    return () => {
      mounted = false;
      stop();
    };
  }, [locale]);
  useEffect(() => {
    edit(JSON.stringify(line?.conditions ?? {}, null, 2));
  }, [cue, idx, line?.conditions]);
  function change(next: Line[], files = project.files) {
    stop();
    mark(true);
    say('Alterações locais · salve para testar na corrida');
    setProject({ catalog: { ...cat, [cue]: next }, files });
  }
  function patch(fields: Partial<Line>, files = project.files) {
    change(
      list.map((l, i) => (i === idx ? { ...l, ...fields } : l)),
      files,
    );
  }
  async function run(action: () => Promise<void>) {
    lock(true);
    try {
      await action();
    } catch (e) {
      say(String(e));
    } finally {
      lock(false);
    }
  }
  function check() {
    validate(cat);
    if (line && JSON.stringify(JSON.parse(conditions || '{}')) !== JSON.stringify(line.conditions ?? {}))
      throw Error('Aplique as condições antes de continuar');
  }
  function play(alt = false, dialog = false) {
    try {
      validate(cat);
    } catch (err) {
      say(String(err));
      return;
    }
    stop();
    audioMixer.unlock();
    const instance = (player.current = new VoicePlayer(project, locale, show));
    const options = replies(cat, line);
    const answer = options[Math.floor(Math.random() * options.length)];
    say(alt ? 'Prévia alternativa' : line.audio ? 'Prévia com efeitos' : 'Somente legenda');
    void instance.play(
      line,
      () => {
        if (dialog && answer)
          timer.current = window.setTimeout(
            () => void instance.play(answer, () => {}, preferredTake(answer)),
            450,
          );
      },
      alt,
    );
  }
  async function inspect(zip = false) {
    check();
    const entries: Record<string, Uint8Array> = {
      'broadcast.json': new TextEncoder().encode(JSON.stringify(cat, null, 2)),
    };
    const missing: string[] = [],
      silent: string[] = [];
    const ctx = audioMixer.ensureContext();
    const assets=lines(cat).flatMap(l=>[l,...(l.variant?piecesFor(l.variant).map(p=>({...l,audio:p.audio,alternate:undefined})):[])]);
    for (const l of assets)
      for (const alt of [false, true]) {
        if (!(alt ? l.alternate : l.audio)) continue;
        const key = pathOf(l, alt);
        if (entries[key]) continue;
        try {
          const bytes = await (await recording(project, locale, l, alt)).arrayBuffer();
          if (ctx) {
            const b = await ctx.decodeAudioData(bytes.slice(0));
            const n = Math.floor(b.sampleRate * 0.12);
            if (
              Array.from({ length: b.numberOfChannels }, (_, i) => b.getChannelData(i).subarray(0, n)).every(
                (a) => a.every((x) => Math.abs(x) < 0.006),
              )
            )
              silent.push(key);
          }
          entries[key] = new Uint8Array(bytes);
        } catch {
          missing.push(key);
        }
      }
    if (missing.length) throw Error('Ausentes ou inválidos · ' + missing.join(', '));
    if (zip) {
      const { zipSync } = await import('fflate');
      download(new Blob([new Uint8Array(zipSync(entries, { level: 0 }))]), 'cabine-' + locale + '.zip');
    }
    say(
      Object.keys(entries).length -
        1 +
        ' arquivos válidos' +
        (silent.length ? ' · Início baixo por 120 ms ou mais em ' + silent.join(', ') : ''),
    );
  }
  const selectRole = (value: string) => {
    filter(value);
    select(list.findIndex((l) => !value || l.speaker === value));
  };
  return createPortal(
    <div
      role="dialog"
      aria-label="Laboratório de Dublagem"
      className="fixed inset-0 z-[300] bg-[#0b0b0d] text-zinc-100 flex flex-col font-sans text-xs"
    >
      <header hidden={retake!==null} className="flex flex-wrap items-center gap-2 border-b border-zinc-800 bg-zinc-900 px-5 py-3">
        <Mic className="text-amber-400" />
        <h2 className="text-base font-bold mr-auto">Laboratório de Dublagem {dirty ? '· *' : ''}</h2>
        {['Audição','Personagens','Roteiros','Biblioteca de nomes','Editor avançado'].map(title=>
        <button key={title} disabled={busy}
          className={button + ' aria-pressed:text-amber-400 aria-pressed:border-amber-500'}
          aria-pressed={tab===title} onClick={()=>{stop();setTab(title)}}>{title}</button>)}
        <select
          hidden={tab==="Personagens" || tab==="Roteiros" || tab==="Biblioteca de nomes"} aria-label="Idioma da cabine"
          className={button}
          value={locale}
          disabled={busy}
          onChange={(e) => {
            if (leave()) {
              stop();
              setProject({ catalog: {}, files: {} });
              mark(false);
              setLocale(e.target.value as LocaleId);
            }
          }}
        >
          <option value="pt-BR">PT-BR</option>
          <option value="en">EN</option>
        </select>
        {editing && (
          <>
            <button
              className={button}
              disabled={busy}
              onClick={() =>
                run(async () => {
                  check();
                  await inspect();
                  const used = new Set(lines(cat).flatMap((l) => [pathOf(l), pathOf(l, true), ...(l.variant?piecesFor(l.variant).map(p=>l.speaker+"/"+p.audio):[])]));
                  await draft(locale, {
                    catalog: cat,
                    files: Object.fromEntries(Object.entries(project.files).filter(([k]) => used.has(k))),
                  });
                  mark(false);
                  say('Salvo neste navegador · ativo na próxima corrida');
                })
              }
            >
              Salvar neste navegador
            </button>
            <button
              className={button}
              disabled={busy}
              onClick={() =>
                run(async () => {
                  check();
                  download(
                    new Blob([JSON.stringify(cat, null, 2)], { type: 'application/json' }),
                    'broadcast.json',
                  );
                })
              }
            >
              JSON
            </button>
            <button
              className={button + ' text-amber-400'}
              disabled={busy}
              onClick={() => run(() => inspect(true))}
            >
              Exportar ZIP
            </button>
          </>
        )}
        <button
          title="Fechar"
          className={button}
          onClick={() => {
            if (leave()) close();
          }}
        >
          <X size={16} />
        </button>
      </header>
      {tab==="Audição" && !lines(cat).length && <div className="p-4 text-amber-300">{msg}</div>}
      {tab==="Personagens" || tab==="Roteiros" || tab==="Biblioteca de nomes" ? <WritingRoom library={tab==="Biblioteca de nomes"} profiles={tab==="Personagens"} names={names}/> : !editing ? (
        import.meta.env.DEV && retake!==null ? <Retakes initial={retake} project={project} approved={setProject} lock={lock} back={()=>showRetake(null)}/> :
        <Listen project={project} locale={locale} retake={import.meta.env.DEV && locale==='pt-BR' && !dirty ? showRetake : undefined} />
      ) : (
        <>
          <div className="flex-1 overflow-auto">
            <div className="grid lg:grid-cols-[260px_minmax(340px,1fr)_260px] gap-5 max-w-7xl mx-auto p-5">
              <section className="space-y-3">
                <h3 className="uppercase tracking-widest text-amber-400">01 / Acontecimento</h3>
                <select
                  aria-label="Evento"
                  className={field}
                  value={cue}
                  onChange={(e) => {
                    stop();
                    setCue(e.target.value as Cue);
                    select(0);
                    filter('');
                  }}
                >
                  {events.map((k) => (
                    <option key={k} value={k}>
                      {names[k]} ({cat[k]?.length ?? 0})
                    </option>
                  ))}
                </select>
                <select
                  className={field}
                  aria-label="Filtrar personagem"
                  value={role}
                  onChange={(e) => selectRole(e.target.value)}
                >
                  <option value="">Toda a cabine</option>
                  <option value="narrator">Narrador</option>
                  <option value="commentator">Comentarista</option>
                </select>
                {list.map(
                  (l, i) =>
                    (!role || l.speaker === role) && (
                      <button
                        key={i}
                        onClick={() => {
                          stop();
                          select(i);
                        }}
                        className={
                          button +
                          ' text-left w-full ' +
                          (idx === i ? 'border-amber-500 bg-amber-950/40' : '')
                        }
                      >
                        <span className="font-mono text-amber-400">
                          {l.speaker === 'narrator' ? 'N' : 'C'} / {l.id}
                        </span>
                        <span className="block mt-1">{l.text || 'Sem texto'}</span>
                      </button>
                    ),
                )}
                <button
                  className={button + ' w-full flex gap-2 justify-center'}
                  onClick={() => {
                    const id = cue + '_' + Date.now().toString(36);
                    if (cue === 'idle') filter('');
                    select(list.length);
                    change([
                      ...list,
                      {
                        id,
                        speaker: role === 'commentator' || cue === 'idle' ? 'commentator' : 'narrator',
                        text: '',
                      },
                    ]);
                  }}
                >
                  <Plus size={15} /> Nova fala
                </button>
                <label className={button + ' block text-center'}>
                  Importar JSON
                  <input
                    type="file"
                    accept=".json"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (file && leave())
                        void run(async () => {
                          const catalog: Catalog = JSON.parse(await file.text());
                          validate(catalog);
                          open({ catalog, files: project.files });
                          mark(true);
                        });
                    }}
                  />
                </label>
                <button
                  className={button + ' w-full'}
                  disabled={busy}
                  onClick={() => {
                    if (confirm('Apagar o catálogo local deste idioma e voltar aos arquivos do jogo?'))
                      void run(async () => {
                        const original = await loadProject(locale, true);
                        await draft(locale, null);
                        open(original);
                      });
                  }}
                >
                  Restaurar catálogo do jogo
                </button>
              </section>
              <fieldset disabled={busy} className="space-y-3 min-w-0">
                <h3 className="uppercase tracking-widest text-amber-400">02 / Roteiro</h3>
                {line ? (
                  <>
                    <div className="grid grid-cols-2 gap-3">
                      <label>
                        ID
                        <input
                          className={field}
                          value={line.id}
                          onChange={(e) => patch({ id: e.target.value })}
                        />
                      </label>
                      <label>
                        Personagem
                        <select
                          className={field}
                          value={line.speaker}
                          onChange={(e) =>
                            patch({
                              speaker: e.target.value as Line['speaker'],
                              audio: undefined,
                              alternate: undefined,
                            })
                          }
                        >
                          <option value="narrator">Narrador</option>
                          <option value="commentator">Comentarista</option>
                        </select>
                      </label>
                    </div>
                    <label className="block">
                      Legenda
                      <textarea
                        className={field}
                        rows={3}
                        value={line.text}
                        onChange={(e) => patch({ text: e.target.value })}
                      />
                    </label>
                    <div className="flex gap-2 flex-wrap items-center">
                      <label className={button}>
                        Importar áudio
                        <input
                          className="hidden"
                          type="file"
                          accept=".mp3,.wav,.ogg"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            e.target.value = '';
                            if (!file) return;
                            if (!fileName.test(file.name)) {
                              say('Use MP3, WAV ou OGG');
                              return;
                            }
                            const path = line.speaker + '/' + file.name;
                            if (
                              lines(cat).some(
                                (l) => l !== line && (pathOf(l) === path || pathOf(l, true) === path),
                              )
                            ) {
                              say('Nome já usado em outra fala');
                              return;
                            }
                            patch(
                              { audio: file.name, alternate: undefined },
                              { ...project.files, [path]: file },
                            );
                          }}
                        />
                      </label>
                      <span className="text-zinc-400 break-all">{line.audio ?? 'Somente legenda'}</span>
                      {line.audio && (
                        <button
                          className={button}
                          onClick={() => patch({ audio: undefined, alternate: undefined })}
                        >
                          Desvincular
                        </button>
                      )}
                    </div>
                    <div className="flex gap-2 flex-wrap">
                      <button className={button + ' flex gap-2 text-amber-400'} onClick={() => play()}>
                        <Play size={14} />
                        {line.alternate ? (line.speaker === 'narrator' ? 'Fenrir' : 'Original') : 'Prévia'}
                      </button>
                      {line.alternate && (
                        <button className={button} onClick={() => play(true)}>
                          {line.speaker === 'narrator' ? 'Puck' : 'Meio-sussurro'}
                        </button>
                      )}
                      {replies(cat, line).length > 0 && (
                        <button className={button} onClick={() => play(preferredTake(line), true)}>
                          Ouvir diálogo
                        </button>
                      )}
                      <button className={button} title="Parar" onClick={stop}>
                        <Square size={13} />
                      </button>
                    </div>
                    <div className="grid grid-cols-3 gap-3">
                      {(['volume', 'weight', 'cooldown'] as const).map((key, i) => (
                        <label key={key}>
                          {['Volume ×', 'Peso', 'Intervalo (s)'][i]}
                          <input
                            type="number"
                            min="0"
                            step=".1"
                            max={[2, 100, 3600][i]}
                            className={field}
                            value={line[key] ?? ''}
                            placeholder={i === 2 ? 'Auto' : '1'}
                            onChange={(e) =>
                              patch({ [key]: e.target.value === '' ? undefined : +e.target.value })
                            }
                          />
                        </label>
                      ))}
                    </div>
                    <label className="block">
                      Emoção
                      <input
                        className={field}
                        value={line.emotion ?? ''}
                        onChange={(e) => patch({ emotion: e.target.value })}
                      />
                    </label>
                    {(
                      <details open>
                        <summary className="text-amber-400 cursor-pointer">Respostas {line.speaker==='narrator'?'do comentarista':'do narrador'}</summary>
                        <select
                          className={field + ' mt-2'}
                          aria-label="Grupo de respostas"
                          value={line.responseGroup ?? ''}
                          onChange={(e) =>
                            patch({
                              responseGroup: (e.target.value as Cue) || undefined,
                              responses: undefined,
                            })
                          }
                        >
                          <option value="">Selecionar individualmente</option>
                          {events
                            .filter((k) => cat[k]?.some((l) => l.speaker !== line.speaker))
                            .map((k) => (
                              <option value={k} key={k}>
                                {names[k]}
                              </option>
                            ))}
                        </select>
                        {!line.responseGroup && (
                          <div className="max-h-32 overflow-y-auto">
                            {lines(cat)
                              .filter((l) => l.speaker !== line.speaker)
                              .map((r, i) => (
                                <label className="block mt-2" key={i}>
                                  <input
                                    type="checkbox"
                                    className="accent-amber-400"
                                    checked={line.responses?.includes(r.id) ?? false}
                                    onChange={(e) =>
                                      patch({
                                        responses: e.target.checked
                                          ? [...(line.responses ?? []), r.id]
                                          : line.responses?.filter((id) => id !== r.id),
                                      })
                                    }
                                  />{' '}
                                  {r.text}
                                </label>
                              ))}
                          </div>
                        )}
                      </details>
                    )}
                    <details>
                      <summary className="text-amber-400 cursor-pointer">Condições em JSON</summary>
                      <p className="my-2 text-zinc-400">
                        Exemplo · {'{"position":1,"hpBelow":0.15,"lap":"final"}'}
                      </p>
                      <textarea
                        aria-label="Condições"
                        className={field + ' font-mono'}
                        value={conditions}
                        onChange={(e) => {
                          edit(e.target.value);
                          mark(true);
                        }}
                      />
                      <button
                        className={button}
                        onClick={() =>
                          run(async () => {
                            const value = JSON.parse(conditions || '{}');
                            validate({
                              [cue]: [
                                {
                                  ...line,
                                  id: 'test',
                                  text: 'test',
                                  conditions: value,
                                  responses: undefined,
                                  responseGroup: undefined,
                                },
                              ],
                            });
                            patch({ conditions: value });
                          })
                        }
                      >
                        Aplicar condições
                      </button>
                    </details>
                    <button
                      className={button + ' text-red-300'}
                      onClick={() => {
                        if (confirm('Excluir esta fala do rascunho?')) {
                          select(0);
                          change(list.filter((_, i) => i !== idx));
                        }
                      }}
                    >
                      Excluir fala
                    </button>
                  </>
                ) : (
                  <p>Adicione uma fala ou altere o filtro.</p>
                )}
              </fieldset>
              <section className="space-y-4">
                <h3 className="uppercase tracking-widest text-amber-400">03 / Mixagem</h3>
                <VoiceSettings />
                <button disabled={busy} className={button + ' w-full'} onClick={() => run(() => inspect())}>
                  Verificar catálogo e áudios
                </button>
                <p className="text-zinc-400 leading-relaxed">
                  O ZIP reúne o JSON e os áudios vinculados. Extraia em{' '}
                  <code>public/audio/voice/{locale}/</code> para publicar com o jogo.
                </p>
              </section>
            </div>
          </div>
          <footer
            role="status"
            className="border-t border-amber-900 bg-zinc-950 px-6 py-4 font-mono text-amber-300 break-words"
          >
            {live ? live.text : busy ? 'Processando…' : msg}
          </footer>
        </>
      )}
    </div>,
    document.body,
  );
}
export function VoiceLab() {
  const [open, set] = useState(false);
  return (
    <>
      <button className={button + ' flex items-center gap-2'} onClick={() => set(true)}>
        <Mic size={15} />
        Dublagem
      </button>
      {open && <Lab close={() => set(false)} />}
    </>
  );
}
