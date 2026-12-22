import {useMemo,useState} from 'react';
import {Play,Shuffle,Upload,Plus,Check} from 'lucide-react';
import {audioMixer} from '../audio/audioMixer';
import {splitCall,type Entry,type Piece} from '../audio/fragments';
import {clip,convert,editName,entriesOf,file,identity,label,stateOf} from '../audio/studioNames';
import {fold,type Book} from '../audio/studioProject';
import {type Project,type Catalog,type Cue} from '../audio/voiceManifest';
import type {Queue} from './studio/useBatch';
import type {Transport} from './studio/Transport';
import './studio/names.css';

type Props={project:Project;published:Catalog;inventory?:string[];save:(p:Project)=>void;deck:Transport;
  queue:Queue;prepare?:(keys:string[])=>void;enqueue:(keys:string[],toggle?:boolean)=>void;names:Record<Cue,string>;book:Book};
const forms:Record<string,string>={M:'Masculino',F:'Feminino',any:'Forma única'};
export function NameLibrary({project,published,inventory,save,deck,queue,prepare,enqueue,names,book}:Props){
  const [kind,switchKind]=useState('team');
  const [filter,setFilter]=useState('');
  const [gender,setGender]=useState('');
  const [pending,onlyPending]=useState(false);
  const [selection,select]=useState('');
  const [model,setModel]=useState('');
  const [notice,say]=useState('');
  const [loading,load]=useState(false);
  const [candidate,compare]=useState<{blob:Blob;buffer:AudioBuffer;key:string}>();
  const {catalog,files}=project;
  const all=useMemo(()=>entriesOf(catalog),[catalog]);
  const originals=useMemo(()=>new Map(entriesOf(published).map(e=>[identity(e),e])),[published]);
  const disk=useMemo(()=>inventory?new Set(inventory):undefined,[inventory]);
  const status=(e:Entry)=>stateOf(project,e,originals.get(identity(e)),disk);
  const issues=(e:Entry)=>['Ausente','Regravar','Incompleto','Conferir'].includes(status(e));
  const group=all.filter(e=>e.kind===kind);
  const visible=group.filter(e=>(!gender||e.gender===gender)&&(!pending||issues(e))&&
    fold([e.key,label(e),e.speech,e.en,e.id].join(' ')).includes(fold(filter.trim())));
  const current=group.find(e=>identity(e)===selection)??visible[0];
  const title=kind==='title';
  function choose(id:string){
    deck.stop();select(id);compare(undefined);say('');
  }
  function reset(){
    choose('');setGender('');setFilter('');onlyPending(false);
  }
  const queued=(e:Entry)=>queue.batch.entries[file(e)];
  const keys=visible.filter(e=>status(e)!=='Incompleto'&&!queued(e)?.phase&&!queued(e)?.selected).map(file);
  const id=current&&identity(current);
  const models=Object.entries(catalog).flatMap(([cue,ls])=>ls.flatMap(line=>
    line.variant?.entries.some(e=>identity(e)===id)?[{cue:cue as Cue,line,v:line.variant}]:[]));
  const row=models.find(r=>r.line.id===model)??models[0];
  const old=originals.get(id);
  const key=current&&file(current);
  const shared=all.filter(e=>file(e)===key&&identity(e)!==id);
  const call=current&&row&&splitCall(row.v.pattern,current);
  const available=current&&(!!files[key]||!!disk?.has(key)||(!disk&&status(current)!=='Regravar'));
  const line=current&&{id:'lab-'+key,speaker:'narrator' as const,audio:clip(current).audio,text:label(current)};
  const preview=candidate&&candidate.key===key&&line?{line:{...line,audio:'preview_'+line.audio},label:'Nova importação',preview:candidate.buffer}:undefined;
  function update(patch:Parameters<typeof editName>[2]){
    choose(id);
    save({...project,catalog:editName(catalog,current,patch)});
  }
  function play(parts:Piece[],text:string,imported=false){
    deck.play([{line:{...line,id:'lab-'+crypto.randomUUID(),text},assembly:{parts,gap:row.v.gap,
      files:imported&&candidate?{[key]:candidate.blob}:{}}}]);
  }
  async function upload(f:File){
    deck.stop();compare(undefined);load(true);say('');
    try{
      const ctx=audioMixer.ensureContext();
      if(!ctx)throw Error('Áudio indisponível.');
      const blob=await convert(await ctx.decodeAudioData(await f.arrayBuffer()));
      compare({blob,buffer:await ctx.decodeAudioData(await blob.arrayBuffer()),key});
    }catch(e){say('Importação falhou · '+String(e))}
    finally{load(false)}
  }
  return <section className="mn-root">
    <header className="ms-between">
      <div><div className="ms-kicker">Narração dinâmica · {book.narrator.voice}</div><h1>Biblioteca de nomes</h1></div>
      <div className="ms-actions">{['team','title'].map(k=><button key={k} className="ms-btn" aria-pressed={k===kind} onClick={()=>{reset();switchKind(k)}}>
        {k==='team'?'Equipes':'Títulos'} · {all.filter(e=>e.kind===k).length}</button>)}</div>
    </header>
    <div className="mn-grid">
      <aside>
        <input type="search" placeholder="Buscar nome, leitura ou ID" aria-label="Buscar nome" value={filter} onChange={e=>{choose('');setFilter(e.target.value)}}/>
        <div className="ms-actions">
          {title&&<select aria-label="Forma do título" value={gender} onChange={e=>{choose('');setGender(e.target.value)}}>
            <option value="">Todas as formas</option>{Object.entries(forms).map(([k,v])=><option key={k} value={k}>{v}</option>)}
          </select>}
          <button className="ms-btn" aria-pressed={pending} onClick={()=>{choose('');onlyPending(!pending)}}>Pendências · {group.filter(issues).length}</button>
        </div>
        <div className="mn-list">
          {visible.map(e=><button key={identity(e)} className="ms-text" aria-pressed={identity(e)===id} onClick={()=>choose(identity(e))}>
            <span>{label(e)}</span><small>{title?forms[e.gender||'any']+' · ':''}{status(e)}{queued(e)?.phase==='ready'?' · Comparar':queued(e)?.selected?' · Na fila':''}</small>
          </button>)}
          {!visible.length&&<button className="ms-btn" onClick={reset}>Limpar filtros</button>}
        </div>
        {prepare&&<button className="ms-btn" disabled={!keys.length} onClick={()=>enqueue(keys)}><Plus/> Adicionar visíveis ao lote · {keys.length}</button>}
      </aside>
      {current&&call?<article key={id}>
        <div className="ms-between"><div className="ms-kicker">{current.id} · {title?forms[current.gender||'any']:'Equipe'}</div>
          <span className={issues(current)?'mn-warn':''}>{status(current)}</span></div>
        <h2>{label(current)}</h2>
        {title&&<div className="ms-actions">{group.filter(e=>e.key===current.key&&e.gender!==current.gender).map(e=>
          <button className="ms-btn" key={identity(e)} onClick={()=>{reset();select(identity(e))}}>Ver {label(e)}</button>)}</div>}
        <fieldset disabled={loading||!!preview}>
          {title&&<div className="mn-fields">
            <label>Artigo<select value={current.article} onChange={e=>update({article:e.target.value})}><option value="o">O</option><option value="a">A</option></select></label>
            <label>Título sem artigo<input value={current.name} maxLength={90} onChange={e=>update({name:e.target.value,...(current.speech===current.name?{speech:e.target.value}:{})})}/></label>
          </div>}
          <label>Pronúncia {title?'sem artigo':'da equipe'}<input value={current.speech} maxLength={150} onChange={e=>update({speech:e.target.value})}/></label>
          {title&&<label>Inglês · compartilhado pelas formas deste título<input value={current.en||''} maxLength={120} onChange={e=>update({en:e.target.value})}/></label>}
        </fieldset>
        <p>Leitura em PT-BR · <b>{clip(current).speech}</b></p>
        {title&&<p>O artigo entra na gravação. A equivalência em inglês fica no catálogo de narração para a futura cabine EN.</p>}
        {shared.length>0&&<p className="mn-warn">A mesma gravação também será usada por {shared.map(label).join(', ')}.</p>}
        {old&&file(old)!==key&&<p className="mn-warn">A leitura mudou. Confira a gravação antes de publicar.</p>}
        <div className="ms-actions">
          <button className="ms-btn" disabled={!available} onClick={()=>deck.play([{line,label:'Atual'}])}><Play/> Ouvir nome</button>
          {old&&file(old)!==key&&<button className="ms-btn" onClick={()=>deck.play([{line:{...line,audio:clip(old).audio,text:label(old)},label:'Anterior'}])}>Ouvir anterior</button>}
          <label className="ms-btn ms-import"><Upload/> {loading?'Convertendo…':'Importar'}
            <input type="file" className="sr-only" accept=".wav,.mp3,.ogg" disabled={loading||status(current)==='Incompleto'} onChange={e=>{
              const f=e.target.files?.[0];e.target.value='';if(f)void upload(f);
            }}/></label>
          {prepare&&<>
            <button className="ms-btn" disabled={!!preview||status(current)==='Incompleto'} onClick={()=>prepare([key])}>Abrir na fila</button>
            <button className="ms-btn" disabled={!!preview||!!queued(current)?.phase||status(current)==='Incompleto'} onClick={()=>enqueue([key],true)}>{queued(current)?.selected?'Remover do lote':'+ Lote'}</button>
          </>}
        </div>
        {preview&&candidate&&<div className="ms-actions mn-candidate">
          <button className="ms-btn" onClick={()=>deck.play([preview])}>Ouvir nova</button>
          {available&&<button className="ms-btn" onClick={()=>deck.play([{line,label:'Atual'},preview])}>Atual → nova</button>}
          <button className="ms-btn" onClick={()=>play(call.parts,call.text,true)}>Testar na frase</button>
          <button className="ms-primary" onClick={()=>{save({...project,files:{...files,[key]:candidate.blob}});compare(undefined)}}><Check/> Usar no rascunho</button>
          <button className="ms-btn" onClick={()=>{deck.stop();compare(undefined)}}>Descartar</button>
        </div>}
        {notice&&<p role="alert">{notice}</p>}
        <section>
          <div className="ms-between"><b>Na corrida · {models.length} frases</b>
            <button className="ms-btn" disabled={models.length<2} onClick={()=>{
              const others=models.filter(m=>m!==row);setModel(others[Math.floor(Math.random()*others.length)].line.id);
            }}><Shuffle/> Sortear frase</button></div>
          <select aria-label="Modelo de fala" value={row.line.id} onChange={e=>setModel(e.target.value)}>
            {models.map(m=><option value={m.line.id} key={m.line.id}>{names[m.cue]} · {m.v.pattern}</option>)}</select>
          <h3>{call.text}</h3>
          <div className="ms-actions">{call.parts.map((p,i)=><button key={i} className="ms-btn" onClick={()=>play([p],p.text)}><Play/>{p.text}</button>)}</div>
          <label>Pausa nesta frase · {row.v.gap} ms<input type="range" min="0" max="500" step="5" value={row.v.gap} onChange={e=>{
            const next=structuredClone(catalog);next[row.cue]!.find(l=>l.id===row.line.id)!.variant!.gap=+e.target.value;
            save({...project,catalog:next});
          }}/></label>
          <div className="ms-actions">
            <button className="ms-primary" disabled={!available} onClick={()=>play(call.parts,call.text)}><Play/> Ouvir montagem</button>
            <button className="ms-btn" onClick={()=>deck.play([{line:row.line}])}>Ouvir reserva</button>
            <button className="ms-btn" onClick={deck.stop}>Parar</button>
          </div>
        </section>
      </article>:<div className="ms-empty">Nenhum nome encontrado.</div>}
    </div>
  </section>
}
