import {MixRoom} from './studio/MixRoom';
import {NameLibrary} from './NameLibrary';
import { takePath, patchEntry, markReview, reviewOf } from '../audio/studioBatch';
import { useBatch } from './studio/useBatch';
import { LineEditor, newId } from './studio/LineEditor';
import { Publication } from './studio/Publication';
import { linkedFiles, projectRequest, type Status } from '../audio/studioPublish';
import { assetsFor, checkStudio } from '../audio/studioRules';
import { Deck, useTransport } from './studio/Transport';
import { Library, useView } from './studio/Library';
import { changes, indexCatalog, openStudio, workingKey, bookKey, type Book, type StudioRow } from '../audio/studioProject';
import seed from '../audio/cabin.json';
import './studio/studio.css';
import './studio/queue.css';
import { Retakes } from './Retakes';
import {piecesFor} from '../audio/fragments';
import { WritingRoom } from './WritingRoom';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Mic, X, AudioLines, PanelLeft, LibraryBig, FlaskConical, Users, NotebookPen, SlidersHorizontal, ListMusic, Headphones, Download, Save, ChevronDown } from 'lucide-react';
import { useI18n, type LocaleId } from '../i18n';
import {
  voiceStore,
  draft,
  lines,
  loadProject,
  pathOf,
  recording,
  type Project,
  type Cue,
  type Catalog,
} from '../audio/voiceManifest';
import { audioMixer } from '../audio/audioMixer';
import { button } from './Booth';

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
function download(blob: Blob, name: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
function Lab({ close,locale,switchLocale }: { close:()=>void;locale:LocaleId;switchLocale:(id:LocaleId)=>void }) {
  const [project,setProject]=useState<Project>({catalog:{},files:{}});
  const [published,setPublished]=useState<Catalog>({});
  const [book,setBook]=useState<Book>(seed);
  const [local,setLocal]=useState(false);
  const [ready,setReady]=useState(false);
  const [retake,showRetake]=useState<string[]|null>(null);
  const [tab,setTab]=useState('Falas');
  const [mini,collapse]=useState(false);
  const [editingId,select]=useState('');
  const [status,setStatus]=useState<Status>();
  const [publishing,review]=useState(false);
  const queue=useBatch(locale);
  const batch=Object.keys(queue.batch.entries).filter(k=>!k.includes('/test_studio_')&&(queue.batch.entries[k].selected||queue.batch.entries[k].phase));
  function enqueue(keys:string[],toggle=false){
    void queue.commit(b=>keys.reduce((next,k)=>patchEntry(next,k,{selected:toggle?!next.entries[k]?.selected:true}),b)).catch(()=>{});
  }
  const [msg,say]=useState('Carregando catálogo…');
  const [dirty,mark]=useState(false);
  const [busy,lock]=useState(false);
  const [storageError,fail]=useState('');
  const [saving,setSaving]=useState(false);
  const [pendingBooks,pending]=useState(0);
  const restoreDialog=useRef<HTMLDialogElement>(null);
  const cat=project.catalog;
  const deck=useTransport(project,locale);
  const viewState=useView(locale);
  const first=useRef<()=>void>(()=>{});
  const rows=useMemo(()=>indexCatalog(cat,locale==='pt-BR'?book:undefined),[cat,book,locale]);
  const unfinished=rows.filter(r=>!r.line.text?.trim()||!['narrator','commentator'].includes(r.line.speaker));
  const selectedRow=rows.find(r=>r.line.id===editingId);
  const changed=useMemo(()=>changes(project,published),[project,published]);
  const canGenerate=import.meta.env.DEV && locale==='pt-BR';
  const stop=deck.stop;
  const failSave=(e:unknown)=>fail('Falha no armazenamento local. Exporte antes de sair. '+String(e));
  function saveBook(next:Book){
    setBook(next);
    pending(n=>n+1);
    void voiceStore(bookKey,next).catch(failSave).finally(()=>pending(n=>n-1));
  }
  function leave(){
    return !storageError || confirm('O salvamento falhou. Sair mesmo assim?');
  }
  function open(p:Project){
    stop();setProject(p);mark(false);select('');say('');
  }
  function getStatus(){
    return import.meta.env.DEV?projectRequest(locale,{action:'status'}):Promise.resolve(undefined);
  }
  useEffect(()=>{
    let mounted=true;
    getStatus().catch(()=>undefined).then(info=>openStudio(locale,info)).then(data=>{
      if(!mounted)return;
      setPublished(data.published.catalog);setStatus(data.status);
      setBook(data.book);setLocal(data.local);
      open(data.working??data.active);
      mark(!!data.working);
      setReady(true);
    }).catch(e=>{if(mounted)say('Erro ao abrir o Studio · '+String(e))});
    return ()=>{mounted=false};
  },[locale]);
  useEffect(()=>{
    if(!ready||!dirty)return;
    let latest=true;
    setSaving(true);
    void voiceStore(workingKey(locale),project).catch(failSave).finally(()=>{if(latest)setSaving(false)});
    return ()=>{latest=false};
  },[project,ready,dirty,locale]);
  function save(next:Project){
    setProject({...next,studioVersion:1,revision:next.revision??status?.revision});
    mark(true);say('');
  }
  function navigate(title:string){
    if(title==='Mixagem')deck.setFilters({radio:0,metal:0,bypass:false});
    select('');setTab(title);
  }
  function editRow(row?:StudioRow){
    if(row){select(row.line.id);return}
    const event=viewState.view.cue as Cue||'start';
    const speaker=viewState.view.role==='commentator'||event==='aside'?'commentator':'narrator';
    const id=newId();
    save({...project,catalog:{...cat,[event]:[...cat[event]??[],{id,speaker,text:''}]}});
    select(id);
  }
  function prepare(keys:string[]){
    if(keys.length)enqueue(keys);
    stop();showRetake(keys);
  }
  async function run(action:()=>Promise<void>){
    lock(true);say('');
    try{await action()}catch(e){say('Erro · '+String(e))}
    finally{lock(false)}
  }
  function check(){checkStudio(cat)}
  async function applied(result:Status){
    setPublished(result.catalog);setStatus(result);
    open({catalog:result.catalog,files:{},revision:result.revision});
    setLocal(false);setSaving(false);navigate('Falas');review(false);
    try{
      await voiceStore(locale,null,false,workingKey(locale));
      say('Projeto atualizado · backup disponível no histórico.');
    }catch(e){fail('Projeto gravado. Falha ao limpar a versão local · '+String(e))}
  }
  async function restore(){
    restoreDialog.current?.close();
    await run(async()=>{
      const info=await getStatus();
      const original=info?{catalog:info.catalog,files:{}}:await loadProject(locale,true);
      await voiceStore('studio:before-restore:'+locale,{project,active:await draft(locale)});
      await voiceStore(locale,null,false,workingKey(locale));
      setPublished(original.catalog);setStatus(info);
      open(original);setLocal(false);setSaving(false);navigate('Falas');
    });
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
    if (missing.length) throw Error('Ausentes ou inválidos ('+missing.length+') · '+ missing.slice(0,6).join(', ')+(missing.length>6?' …':''));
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
  const nav=[
    ['Falas',Mic],['Biblioteca',LibraryBig],['Testes de voz',FlaskConical],
    ['Personagens',Users],['Roteiros',NotebookPen],['Mixagem',SlidersHorizontal],['Ferramentas',AudioLines],
  ] as const;
  const audit=useMemo(()=>{
    if(tab!=='Ferramentas'||!status?.inventory)return;
    const used=assetsFor(cat);
    const disk=status.inventory.filter(k=>k!=='broadcast.json');
    return {count:used.size,unused:disk.filter(k=>!used.has(k)),missing:[...used].filter(k=>!disk.includes(k)&&!project.files[k])};
  },[tab,status,project,cat]);
  const editorial=['Personagens','Roteiros'].includes(tab);
  const take=deck.take;

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="Mad Earth Studio" className={'ms-root '+(mini?'ms-mini':'')}>
      <header className="ms-top">
        <div className="ms-brand"><span><AudioLines size={22}/></span><b>MAD EARTH <em>STUDIO</em></b></div>
        <span className="ms-source" title="Salve no navegador ou no jogo para usar as mudanças na próxima corrida">
          <i/>{saving||pendingBooks||queue.pending?'Salvando…':dirty?'Rascunho':local?'Navegador':'Arquivos do jogo'}
          {changed.size>0?' · '+changed.size+(changed.size===1?' alteração':' alterações'):''}
        </span>
        <select title="Idioma do catálogo" aria-label="Idioma da cabine" value={editorial?'pt-BR':locale} disabled={busy||saving||!!pendingBooks||!!queue.pending||!ready||editorial}
          onChange={e=>{if(leave())switchLocale(e.target.value as LocaleId)}}>
          <option value="pt-BR">PT-BR</option><option value="en">EN</option>
        </select>
        {!editorial&&ready&&<>
          <button className="ms-btn" disabled={busy||saving||!dirty}
            title="Usar o catálogo editado na próxima corrida deste navegador"
            onClick={()=>run(async()=>{
              check();await inspect();
              const next={...project,files:linkedFiles(project)};
              await voiceStore(locale,next,false,workingKey(locale));
              mark(false);setLocal(true);setProject(next);say('Salvo no navegador · ativo na próxima corrida');
            })}><Save/> Salvar no navegador</button>
          {import.meta.env.DEV&&<button className="ms-primary" disabled={busy||saving||!status} title={status?'Revisar alterações e histórico':'Use o Vite em localhost para publicar'}
            onClick={()=>{stop();review(true)}}><Save/> Salvar no jogo</button>}
          <details className="ms-menu" onKeyDown={e=>{if(e.key==='Escape')e.currentTarget.open=false}} onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))e.currentTarget.open=false}}>
            <summary className="ms-btn"><Download/> Exportar <ChevronDown/></summary>
            <div onClick={e=>e.currentTarget.parentElement?.removeAttribute('open')}>
              <button disabled={busy} onClick={()=>run(async()=>{check();download(new Blob([JSON.stringify(cat,null,2)],{type:'application/json'}),'broadcast.json')})}>Catálogo JSON</button>
              <button disabled={busy} onClick={()=>run(()=>inspect(true))}>Catálogo e áudios ZIP</button>
            </div>
          </details>
          <button className="ms-btn" title="Recuperar o catálogo original deste idioma" disabled={busy||saving||(!dirty&&!local)} onClick={()=>restoreDialog.current?.showModal()}>Restaurar do jogo</button>
          <dialog ref={restoreDialog} className="ms-restore" aria-labelledby="ms-restore-title">
            <h2 id="ms-restore-title">Restaurar falas em {locale}?</h2>
            <p>Os arquivos do jogo vão substituir o rascunho e as falas salvas neste navegador. A próxima corrida usará o catálogo original.</p>
            <p>Personagens, roteiros e favoritos serão mantidos. Para guardar uma cópia das falas, cancele e exporte o ZIP.</p>
            <div className="ms-actions">
              <button className="ms-btn" autoFocus onClick={()=>restoreDialog.current?.close()}>Cancelar</button>
              <button className="ms-primary" onClick={()=>void restore()}>Restaurar catálogo</button>
            </div>
          </dialog>
        </>}
        <button title="Fechar Studio" disabled={busy||saving||!!pendingBooks||!!queue.pending} onClick={()=>{if(leave())close()}}><X/></button>
      </header>
      {storageError&&<div role="alert" className="bg-red-950 p-2">{storageError}</div>}
      {queue.error&&<div role="alert">{queue.error}</div>}
      {!ready||!queue.ready?<div className="ms-empty">{msg}</div>:<>
      <div className="ms-body">
        <nav className="ms-nav">
          <button className="ms-collapse" title="Recolher ou expandir menu" onClick={()=>collapse(!mini)}><PanelLeft/><span>NAVEGAÇÃO</span></button>
          {nav.map(([name,Icon],i)=><button key={name} disabled={busy} title={name} aria-pressed={tab===name}
            className={i===3?'ms-break':''} onClick={()=>navigate(name)}><Icon/><span>{name}</span>
            {i===0&&<small>{rows.length}</small>}</button>)}
          <div className="ms-spacer"/>
          {import.meta.env.DEV&&locale==='pt-BR'&&<button title="Abrir tomadas e preparar lote" disabled={busy} onClick={()=>prepare([])}><ListMusic/><span>Fila de geração{batch.length?' · '+batch.length:''}</span></button>}
          <div className="ms-local"><Headphones/><span>Audição local<br/><small>Sem gastar créditos</small></span></div>
        </nav>
        <main className="ms-work">
        {busy&&<div className="ms-busy">Processando…</div>}
        {msg&&<div role="status" className="ms-feedback"><span>{msg}</span><button title="Fechar aviso" onClick={()=>say('')}><X/></button></div>}
        {tab==='Falas'&&!selectedRow&&unfinished.length>0&&<div className="ms-feedback">
          <span>{unfinished.length} fala(s) incompleta(s) · {names[unfinished[0].cue]} · {unfinished[0].line.id}. Corrija antes de publicar.</span>
          <button className="ms-btn" onClick={()=>editRow(unfinished[0])}>Abrir fala</button>
        </div>}
        <Library inventory={status?.inventory} marks={queue.batch} onMark={(l,status)=>void queue.commit(b=>markReview(b,l,status)).catch(()=>{})} rows={rows} project={project} locale={locale} names={names} deck={deck} first={first}
          viewState={viewState} changed={changed} active={tab==='Falas'&&retake===null} blocked={!!selectedRow||publishing||busy} edit={editRow} retake={canGenerate?prepare:undefined}/>
        {tab==='Biblioteca'&&(locale==='pt-BR'?<NameLibrary project={project} save={save} published={published} inventory={status?.inventory}
          deck={deck} queue={queue} prepare={canGenerate?prepare:undefined} enqueue={enqueue} names={names} book={book}/>:
          <div className="ms-empty">Selecione PT-BR para editar nomes e equivalências em inglês. O catálogo EN ainda não tem montagens.</div>)}
        {editorial&&<WritingRoom book={book} save={saveBook} profiles={tab==='Personagens'} names={names}/>}
        {(tab==='Testes de voz'||tab==='Mixagem')&&<MixRoom tests={tab==='Testes de voz'} deck={deck} rows={rows} queue={queue} prepare={canGenerate?prepare:undefined} book={book}/>}
        {tab==='Ferramentas'&&<div className="ms-tests">
          <div className="ms-kicker">Catálogo · {locale}</div><h1>Ferramentas</h1>
          {audit&&<section><b>Auditoria do rascunho</b>
            <p>{rows.length} falas · {audit.count} áudios vinculados · {audit.missing.length} ausentes</p>
            {audit.missing.length>0&&<details><summary>Ver ausentes</summary>{audit.missing.map(k=><div key={k}>{k}</div>)}</details>}
            <details><summary>Arquivos fora do catálogo · {audit.unused.length}</summary>
              <p>Podem estar em outras versões ou rascunhos. A publicação preserva esses arquivos.</p>
              {audit.unused.map(k=><div key={k}>{k}</div>)}
            </details></section>}
          <section>
            <div className="ms-actions">
              <button className="ms-btn" disabled={busy} onClick={()=>run(()=>inspect())}>Verificar catálogo e áudios</button>
              <label className="ms-btn ms-import">Importar JSON
                <input className="sr-only" type="file" accept=".json" onChange={e=>{
                  const file=e.target.files?.[0];e.target.value='';
                  if(!file||!confirm('Substituir o catálogo do rascunho pelo JSON importado?'))return;
                  void run(async()=>{
                    const catalog:Catalog=JSON.parse(await file.text());
                    checkStudio(catalog);
                    save({...project,catalog});navigate('Falas');
                  });
                }}/>
              </label>
            </div>
            <p>O JSON inclui o catálogo. O ZIP também contém os áudios vinculados.</p>
          </section>
        </div>}
        {selectedRow&&tab==='Falas'&&<LineEditor dynamic={locale==='pt-BR'} inventory={status?.inventory} batch={queue.batch} key={editingId} row={selectedRow} project={project} names={names} deck={deck}
          book={book} save={save} select={select} prepare={prepare} queued={!!queue.batch.entries[takePath(selectedRow.line)]?.selected}
          reserved={!!queue.batch.entries[takePath(selectedRow.line)]?.phase}
          review={reviewOf(queue.batch,selectedRow.line)}
          mark={status=>void queue.commit(b=>markReview(b,selectedRow.line,status)).catch(()=>{})}
          enqueue={k=>enqueue([k],true)}
          close={()=>select('')} original={lines(published).find(l=>l.id===editingId)} generation={canGenerate}/>}
        </main>
      </div>
      <Deck deck={deck} first={()=>{if(selectedRow?.line.audio)deck.play([{line:selectedRow.line}]);else first.current()}}
        starred={!!take&&viewState.view.stars.includes(take.line.id)}
        star={()=>{if(take)viewState.star(take.line.id)}}/>
      {retake!==null&&<Retakes initial={retake} book={book} project={project} queue={queue} revision={status?.revision} approved={save} lock={lock} back={()=>showRetake(null)}/>}
      {publishing&&status&&<Publication status={status} project={project} locale={locale} inspect={inspect}
        lock={lock} close={()=>review(false)} applied={applied}/>}

      </>}
    </div>,document.body);
}

export function VoiceLab() {
  const [locale,switchLocale]=useState<LocaleId>(useI18n().locale);
  const [open,set]=useState(false);
  return <>
    <button className={button+' flex items-center gap-2'} onClick={()=>set(true)}><Mic size={15}/> Dublagem</button>
    {open&&<Lab key={locale} locale={locale} switchLocale={switchLocale} close={()=>set(false)}/>}
  </>;
}
