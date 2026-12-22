import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Check, Download, Play, Square } from 'lucide-react';
import type { Book } from '../audio/studioProject';
import { lines, pathOf, type Project } from '../audio/voiceManifest';
import { VoicePlayer } from '../audio/voicePlayer';
import { audioMixer } from '../audio/audioMixer';
import { validateTakes, defaultPause, estimate, invalid, markReview, auditionItems, patchEntry, plan, signature, stale, type Pack, type Script } from '../audio/studioBatch';
import { runQueue, splitSaved, type Change } from '../audio/studioRun';
import type { Queue } from './studio/useBatch';

type Props={book:Book;project:Project;initial:string[];queue:Queue;revision?:string;
  approved:(p:Project)=>void;back:()=>void;lock:(value:boolean)=>void};
type Info={model:string;configured:boolean};
const time=(seconds:number)=>Math.floor(Math.ceil(seconds)/60)+'m '+Math.ceil(seconds)%60+'s';
const cost=(n?:number)=>n===undefined?'Custo indisponível':n.toLocaleString('pt-BR',{style:'currency',currency:'USD',minimumFractionDigits:4,maximumFractionDigits:4});
function download(blob:Blob){
  const a=document.createElement('a');
  a.href=URL.createObjectURL(blob);a.download='studio-'+Date.now()+'.wav';a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),10000);
}

export function Retakes({project,initial,approved,back,lock,book,queue,revision}:Props){
  const {batch,commit}=queue;
  const {entries}=batch;
  const items=useMemo(()=>auditionItems(project,book),[project,book]);
  const testing=initial.some(k=>items.get(k)?.kind==='Teste');
  const inScope=(k:string)=>(items.get(k)?.kind==='Teste')===testing;
  const keys=Object.keys(entries).filter(k=>inScope(k)&&(entries[k].selected||entries[k].phase));
  const [search,filter]=useState('');
  const [kind,group]=useState(keys.length?'Fila':'Todos');
  const [focus,open]=useState(initial[0]||keys[0]||[...items.keys()].find(inScope)||'');
  const [progress,status]=useState('');
  const [clock,tick]=useState(Date.now);
  const waiting=!!keys.length&&clock<batch.available;
  useEffect(()=>{
    if(!waiting)return;
    const timer=window.setInterval(()=>tick(Date.now()),1000);
    return ()=>clearInterval(timer);
  },[waiting]);
  const [running,run]=useState(false);
  const [pause,threshold]=useState(defaultPause);
  const [info,configure]=useState<Info>();
  const [review,setReview]=useState<Pack[]>([]);
  const dialog=useRef<HTMLDialogElement>(null);
  const player=useRef<VoicePlayer|null>(null);
  const cancel=useRef(false);
  const mounted=useRef(true);
  const rawPlayer=useRef<HTMLAudioElement>(null);
  const stop=()=>{player.current?.stop();rawPlayer.current?.pause()};
  const original=entries[focus]?.raw;
  const recut=entries[focus]?.order?.every(k=>entries[k]?.request===entries[focus].request);
  useEffect(()=>{
    const player=rawPlayer.current;
    if(!player||!original||running||review.length||!recut)return;
    const url=URL.createObjectURL(original);
    player.src=url;
    return ()=>URL.revokeObjectURL(url);
  },[original,running,review.length,recut]);
  useEffect(()=>{
    mounted.current=true;
    const abort=new AbortController();
    fetch('/__voice/take',{method:'POST',headers:{'Content-Type':'application/json','X-Voice-Lab':'take'},
      body:JSON.stringify({action:'info'}),signal:abort.signal}).then(async r=>{
      if(!r.ok)throw Error();
      const data=await r.json();
      if(!data?.model)throw Error();
      if(mounted.current)configure(data);
    }).catch(()=>{if(!abort.signal.aborted)status('Servidor de geração indisponível. Confira o Vite local.')});
    const modal=dialog.current!;
    modal.showModal();
    return ()=>{mounted.current=false;abort.abort();cancel.current=true;player.current?.stop();modal.close()};
  },[]);
  useEffect(()=>{
    if(!running&&!queue.pending)return;
    const warn=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue=true};
    window.addEventListener('beforeunload',warn);
    return ()=>window.removeEventListener('beforeunload',warn);
  },[running,queue.pending]);

  const entry=entries[focus]??{};
  const base=items.get(focus);
  const current=base&&{...base,...entry.edit};
  const model=info?.model??'';
  const ready=keys.filter(k=>entries[k].phase==='ready'&&!stale(items.get(k),entries[k]));
  const blocked=(k:string)=>{
    const item=items.get(k),e=entries[k];
    return stale(item,e)||e?.phase==='raw'||e?.phase==='sending'||!!item&&invalid({...item,...e?.edit});
  };
  const problems=keys.filter(blocked);
  const chosen=keys.filter(k=>entries[k].selected&&!entries[k].phase&&!blocked(k));
  const packs=plan(chosen,items,batch,model);
  const stats=estimate(review.length?review:packs,model);
  const disabled=!!queue.error||running;
  const canSend=!disabled&&!queue.pending&&info?.configured;
  const mode=(k:string)=>{
    const e=entries[k];
    if(e?.phase==='sending')return running?'Em andamento':'Sem confirmação';
    if(e?.phase==='raw')return 'Revisar cortes';
    if(blocked(k))return 'Revisar dados';
    if(e?.phase==='ready')return 'Comparar';
    return e?.selected?'Na fila':'';
  };
  const list=[...new Set([...keys,...items.keys()])].filter(k=>{
    if(!inScope(k))return false;
    const i=items.get(k);
    if(!(kind==='Todos'||kind===i?.kind||kind==='Fila'&&keys.includes(k)||
        kind==='Comparar'&&ready.includes(k)||kind==='Pendências'&&problems.includes(k)))return false;
    return [k,i?.text,i?.line.text,entries[k]?.edit?.text].join(' ').toLowerCase().includes(search.trim().toLowerCase());
  });
  function save(change:Change){
    void commit(change).catch(e=>status(String(e)));
  }
  function edit(patch:Partial<Script>){
    if(!base)return;
    save(b=>patchEntry(b,focus,{source:signature(base),edit:{...b.entries[focus]?.edit,...patch},error:undefined}));
  }
  function select(key:string){
    stop();open(key);threshold(defaultPause);
  }
  function listen(test:boolean){
    if(!current)return;
    stop();audioMixer.unlock();
    const files=test&&entry.blob?{...project.files,[focus]:entry.blob}:project.files;
    player.current=new VoicePlayer({...project,files},'pt-BR',()=>{});
    void player.current.play(current.line,()=>{});
  }
  function clear(){
    const affected=entry.phase==='raw'?entry.order??[focus]:[focus];
    const question=entry.phase==='sending'?'O Google pode ter cobrado este pedido. Conferiu o uso e quer liberar esta fala para gerar novamente?':
      entry.phase==='raw'?'Descartar a gravação inteira de '+affected.length+' itens? Baixe uma cópia antes de continuar.':
      'Descartar a tomada e os ajustes deste item?';
    if(!confirm(question))return;
    stop();
    save(b=>{
      const next={...b.entries};
      for(const k of affected)delete next[k];
      return {...b,entries:next};
    });
    status('Removido da fila. Nenhuma chamada feita.');
  }
  async function task(fn:()=>Promise<void>){
    stop();lock(true);run(true);cancel.current=false;
    try{await fn()}catch(e){status(String(e))}
    finally{if(mounted.current){run(false);lock(false)}}
  }
  function generate(){
    if(!canSend||!review.length)return;
    const requests=review;
    setReview([]);
    select(requests[0].keys[0]);
    void task(async()=>{
      validateTakes(requests.flatMap(p=>p.keys),items,batch);
      tick(Date.now());
      const execute=()=>runQueue({packs:requests,items,model,available:batch.available,commit,
        cancelled:()=>cancel.current,progress:status,onStart:select});
      const done=navigator.locks?await navigator.locks.request('mad-earth-voice-send',{ifAvailable:true},async token=>{
        if(!token)throw Error('Outra aba está gerando áudio. Aguarde e reabra a fila.');
        return execute();
      }):await execute();
      status((done<requests.length?'Fila pausada. ':'')+done+' de '+requests.length+' pedidos concluídos.');
      if(done){select(requests[0].keys[0]);filter('');group('Comparar')}
    });
  }
  function accept(){
    if(!current||current.kind==='Teste'||!entry.blob||entry.phase!=='ready'||stale(base,entry))return;
    const blob=entry.blob;
    void task(async()=>{
      const next:Project={...project,studioVersion:1,revision:project.revision??revision,
        catalog:structuredClone(project.catalog),files:{...project.files}};
      const line=lines(next.catalog).find(l=>l.id===current.line.id);
      let file=focus;
      if(current.kind==='Fala'&&line){
        if(line.reading)line.reading=current.text.trim();else line.text=current.text.trim();
        line.audio=/\.wav$/i.test(focus)?current.line.audio:'studio_'+crypto.randomUUID()+'.wav';
        file=pathOf(line);
      }else if(current.kind==='Alternativa'&&line&&!/\.wav$/i.test(focus)){
        line.alternate='studio_'+crypto.randomUUID()+'.wav';
        file=pathOf(line,true);
      }
      next.files[file]=blob;
      validateTakes([focus],items,batch);
      await commit(b=>{
        const rest={...b.entries};
        delete rest[focus];
        const updated={...b,entries:rest};
        return line&&current.kind==='Fala'?markReview(updated,line,'Aprovada'):updated;
      },next);
      approved(next);
      const another=ready.find(k=>k!==focus);
      if(another){filter('');group('Comparar');select(another)}
      else{group('Fila');select(keys.find(k=>k!==focus)||'')}
      status('Tomada aprovada no rascunho. Salve no jogo para publicar.');
    });
  }
  function close(){
    if(running||queue.pending)return;
    stop();
    if(review.length)setReview([]);else back();
  }
  return <dialog ref={dialog} className="ms-queue" aria-label="Fila de geração" onCancel={e=>{e.preventDefault();close()}}>
    <div className="mq-shell">
      <header className="ms-between">
        <div><div className="ms-kicker">Mad Earth Studio · PT-BR</div><h1>{review.length?'Revisar envio':testing?'Testes de voz':'Fila de geração'}</h1></div>
        <div className="ms-actions"><small>{queue.error?'Falha ao salvar':queue.pending?'Salvando…':'Salvo neste navegador'}</small>
          <button className="ms-btn" onClick={stop}><Square/> Parar áudio</button>
          <button className="ms-btn" disabled={running||!!queue.pending} onClick={close}><ArrowLeft/> {review.length?'Editar fila':'Voltar'}</button>
        </div>
      </header>
      <div className="mq-bar">
        <div><strong>{review.length?review.reduce((n,p)=>n+p.keys.length,0):chosen.length}</strong> para gerar</div>
        <div><strong>{review.length||packs.length}</strong> pedidos</div>
        <div><strong>{time(stats.seconds)}</strong> de áudio</div>
        <div><strong>{time(stats.wait+(waiting?Math.max(0,Math.ceil((batch.available-clock)/1000)):0))}</strong> de intervalo</div>
        <div><strong>{cost(stats.usd)}</strong> estimativa</div>
        {!review.length&&<select disabled={disabled} aria-label="Modo de geração" value={batch.individual?'single':'group'} onChange={e=>save(b=>({...b,individual:e.target.value==='single'}))}>
          <option value="group">Agrupar compatíveis</option><option value="single">Um por pedido</option></select>}
      </div>
      <small>{model||'Conferindo modelo…'} · {stats.usd===undefined?'Modelo sem estimativa. Envio individual.':'Custo aproximado em dólar pela duração da leitura e das pausas, mais o texto e a direção.'} O tempo de resposta do Google é adicional.</small>
      {info&&!info.configured&&<p role="alert">Chave do Gemini ausente no Vite. A revisão local continua disponível.</p>}
      {queue.error&&<p role="alert">{queue.error}</p>}
      {progress&&<p role="status">{progress}</p>}
      {review.length?<div className="mq-review">
        <p>O Google pode cobrar cada pedido. Confira o texto e as pausas. Só as tomadas que você aprovar entram no rascunho.</p>
        {review.map((p,index)=><section key={p.keys[0]}>
          <b>{index+1} · {p.voice} · {p.kind} · {p.keys.length} {p.keys.length===1?'item':'itens'}</b>
          <p>{p.style}</p>
          {p.keys.map(k=><div key={k}>{entries[k]?.edit?.text??items.get(k)?.text}</div>)}
        </section>)}
      </div>:<div className="mq-grid">
        <div className="mq-list">
          <div className="ms-actions">
            <input type="search" aria-label="Buscar na fila" placeholder="Buscar texto ou arquivo" value={search} onChange={e=>filter(e.target.value)}/>
            <select aria-label="Mostrar itens" value={kind} onChange={e=>group(e.target.value)}>
              {['Fila','Comparar','Pendências','Todos',...(testing?[]:['Fala','Alternativa','Equipe','Título','Trecho'])].map(s=><option key={s} value={s}>
                {s}{s==='Fila'?' · '+keys.length:s==='Comparar'?' · '+ready.length:s==='Pendências'?' · '+problems.length:''}
              </option>)}
            </select>
          </div>
          <div className="mq-rows">
          {list.map(k=>{
            const i=items.get(k),e=entries[k];
            return <div className={'mq-row'+(k===focus?' mq-on':'')} key={k}>
              <input type="checkbox" disabled={disabled||!!e?.phase||!i} aria-label={'Selecionar '+(i?.text||k)}
                checked={!!e?.selected} onChange={()=>save(b=>patchEntry(b,k,{selected:!e?.selected}))}/>
              <button className="ms-text" onClick={()=>select(k)}>
                <small>{i?.kind||'Fora do catálogo'} · {e?.edit?.voice||i?.voice} {mode(k)&&' · '+mode(k)}</small>
                <span>{e?.edit?.text||i?.text||k}</span>
              </button>
            </div>
          })}
          {!list.length&&<div className="ms-empty">Nenhum item nesta seleção.<button className="ms-btn" onClick={()=>{group('Todos');filter('')}}>Mostrar catálogo</button></div>}
          </div>
        </div>
        <section className="mq-editor">
          {!focus?<p>Escolha uma gravação para revisar.</p>:<>
          <div className="ms-between"><small>{focus}</small><b>{mode(focus)}</b></div>
          {entry.error&&<p role="alert">{entry.error}</p>}
          {entry.phase==='sending'&&!running&&<p role="alert">Pedido sem confirmação. Confira o consumo no Google antes de liberar um novo envio.</p>}
          {stale(base,entry)&&<p role="alert">A fala ou o perfil mudou desde a seleção. Baixe a gravação, se houver, e descarte o item antes de preparar outro.</p>}
          {original&&recut&&!running&&<details className="mq-recut" open={entry.phase==='raw'}>
            <summary>Conferir cortes · original com {entry.order?.length} itens</summary>
            <p>Confira a ordem das falas. Ajuste a pausa antes de aprovar ou descartar o primeiro trecho do grupo.</p>
            <audio controls preload="none" ref={rawPlayer}/>
            <label>Pausa mínima · {pause} ms<input type="range" min={200} max={1500} step={50} value={pause} onChange={e=>threshold(+e.target.value)}/></label>
            <button className="ms-btn" disabled={disabled} onClick={()=>void task(async()=>{
              await splitSaved(entry,commit,pause);status('Cortes prontos para conferir.');group('Comparar');
            })}>Recortar sem gastar créditos</button>
          </details>}
          {current&&<>
            {invalid(current)&&<p role="alert">Confira o texto (até 800 caracteres), a direção (até 740) e a voz.</p>}
            <fieldset disabled={disabled||!!entry.phase||stale(base,entry)}>
              <label>{current.kind==='Teste'?'Teste isolado · fica na fila para ouvir ou baixar':current.kind==='Fala'&&!current.line.reading?'Texto e legenda':'Leitura · mantém a legenda'}
                {['Equipe','Título'].includes(current.kind)&&<small> · Edite a pronúncia na Biblioteca</small>}
                {current.kind==='Trecho'&&<small> · Edite o trecho em Falas</small>}
                <textarea readOnly={['Equipe','Título','Trecho'].includes(current.kind)} rows={3} maxLength={800} value={current.text} onChange={e=>edit({text:e.target.value})}/>
              </label>
              <label>Direção vocal<textarea rows={4} maxLength={740} value={current.style} onChange={e=>edit({style:e.target.value})}/></label>
              <div className="ms-actions">
                {([['voice','Voz',['Fenrir','Algenib']],['speed','Ritmo',['Natural','Lento','Ágil']],['energy','Energia',['Normal','Baixa','Alta']]] as const).map(([k,label,values])=>
                  <label key={k}>{label}<select value={current[k]} onChange={e=>edit({[k]:e.target.value})}>{values.map(v=><option key={v}>{v}</option>)}</select></label>)}
              </div>
            </fieldset>
            <div className="ms-actions">
              {current.kind!=='Teste'&&(current.kind!=='Fala'||lines(project.catalog).some(l=>l.id===current.line.id&&l.audio))&&<button className="ms-btn" onClick={()=>listen(false)}><Play/> Atual</button>}
              {entry.blob&&<button className="ms-btn" onClick={()=>listen(true)}><Play/> Nova</button>}
              {entry.blob&&current.kind!=='Teste'&&<button className="ms-primary" disabled={disabled||stale(base,entry)} onClick={accept}><Check/> Aprovar no rascunho</button>}
              {!entry.phase&&<button className="ms-btn" disabled={!canSend||blocked(focus)} onClick={()=>setReview(plan([focus],items,batch,model))}>Revisar só esta</button>}
            </div>
          </>}
          {entry.tokens&&<small>{entry.tokens} tokens no pedido completo</small>}
          <div className="ms-actions">
            {entry.blob&&<button className="ms-btn" onClick={()=>download(entry.blob!)}><Download/> Baixar trecho</button>}
            {original&&<button className="ms-btn" onClick={()=>download(original)}><Download/> Baixar original</button>}
            {(entry.phase||entry.edit||!base)&&<button className="ms-btn" disabled={disabled} onClick={clear}>{entry.phase==='sending'?'Liberar novo pedido':'Descartar'}</button>}
          </div>
          </>}
        </section>
      </div>}
      <footer className="ms-between">
        <div>{running?'Fechar a aba interrompe a geração.':review.length?'A confirmação envia somente os pedidos acima.':
          ready.length+' para comparar · '+problems.length+' com pendência · Apenas os itens prontos para gerar serão enviados.'}</div>
        {running?<button className="ms-btn" onClick={()=>{cancel.current=true}}>Pausar após o pedido atual</button>:
          review.length?<button className="ms-primary" disabled={!canSend} onClick={generate}>Confirmar {review.length} pedido(s) com cobrança</button>:
          <button className="ms-primary" disabled={!canSend||!packs.length} onClick={()=>setReview(packs)}>Revisar envio · {packs.length}</button>}
      </footer>
    </div>
  </dialog>
}
