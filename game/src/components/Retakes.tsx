import { useEffect, useRef, useState } from 'react';
import book from '../audio/cabin.json';
import { piecesFor } from '../audio/fragments';
import { draft, lines, pathOf, validate, type Project, type Line } from '../audio/voiceManifest';
import { VoicePlayer } from '../audio/voicePlayer';
import { audioMixer } from '../audio/audioMixer';
import { button } from './Booth';

type Item={line:Line; kind:string; voice:string; text:string; style:string; speed:string; energy:string; blob?:Blob; tokens?:string};
const field='w-full p-2 rounded bg-zinc-950 border border-zinc-700 text-sm';
function options(project:Project){
  const map=new Map<string,Item>();
  let profiles=book;
  try {
    const saved=JSON.parse(localStorage.getItem('mad-earth-cabin-writing-br01')||'null');
    if(saved?.narrator?.style && saved.commentator?.style) profiles=saved;
  } catch { /* use defaults */ }
  function add(line:Line,kind:string,voice:string,text=line.text){
    const id=pathOf(line);
    if(!map.has(id))map.set(id,{line,kind,voice,text,speed:'Natural',energy:'Normal',
      style:profiles[line.speaker].style+(kind==='Equipe'?' Pronuncie o nome em inglês, como anúncio de arena.':
        kind==='Título'?' Inclua o artigo, como apresentação de piloto.':
        kind==='Trecho'?' Leia só o fragmento, sem completar a frase.':'')});
  }
  for(const line of lines(project.catalog)){
    const profile=profiles[line.speaker];
    if(line.audio)add(line,'Fala',profile.voice);
    if(line.alternate)add({...line,audio:line.alternate},'Alternativa',line.speaker==='narrator'?'Puck':'Algenib');
    if(line.variant)for(const p of piecesFor(line.variant)){
      const kind=p.audio.startsWith('team_')?'Equipe':p.audio.startsWith('title_')?'Título':'Trecho';
      add({id:p.audio,speaker:'narrator',audio:p.audio,text:p.text},kind,profile.voice,p.speech);
    }
  }
  return map;
}
export function Retakes({project,initial,approved,back,lock}:{project:Project;initial:string;approved:(p:Project)=>void;back:()=>void;lock:(value:boolean)=>void}){
  const [items,set]=useState(()=>options(project));
  const [selected,select]=useState(()=>new Set(initial?[initial]:[]));
  const [search,filter]=useState('');
  const [kind,group]=useState('');
  const [focus,open]=useState(initial||items.keys().next().value||'');
  const [progress,status]=useState('');
  const [running,run]=useState(false);
  const current=items.get(focus);
  const player=useRef<VoicePlayer|null>(null);
  const cancel=useRef(false);
  const mounted=useRef(true);
  useEffect(()=>{mounted.current=true;return ()=>{mounted.current=false;cancel.current=true;player.current?.stop()}},[]);
  const chosen=[...selected].filter(k=>!items.get(k)?.blob);
  const pending=[...items.values()].filter(v=>v.blob).length;
  const stop=()=>player.current?.stop();
  function change(id:string,patch:Partial<Item>){
    set(old=>new Map(old).set(id,{...old.get(id)!,...patch}));
  }
  function listen(test:boolean){
    if(!current)return;
    stop();audioMixer.unlock();
    const files=test&&current.blob?{...project.files,[focus]:current.blob}:project.files;
    player.current=new VoicePlayer({...project,files},'pt-BR',()=>{});
    void player.current.play(current.line,()=>{});
  }
  async function generate(ids:string[]){
    if(!ids.length||running)return;
    if(!window.confirm('Enviar ao Gemini '+ids.length+' pedido(s) de áudio com cobrança? Cada item usa uma chamada.'))return;
    stop();run(true);lock(true);cancel.current=false;
    let done=0;
    try{
      for(const id of ids){
        if(cancel.current)break;
        const item=items.get(id)!;
        const start=Date.now();
        status('Gerando '+(done+1)+' de '+ids.length+' · '+item.text);
        const response=await fetch('/__voice/take',{method:'POST',headers:{'Content-Type':'application/json','X-Voice-Lab':'take'},
          body:JSON.stringify({voice:item.voice,text:item.text.trim(),style:item.style.trim()+' Ritmo '+item.speed+'. Intensidade '+item.energy+'.'})});
        if(!response.ok)throw Error((await response.text()).slice(0,160));
        if(!response.headers.get('content-type')?.includes('audio/wav'))throw Error('Use o servidor Vite local.');
        const blob=await response.blob();
        if(!mounted.current)return;
        change(id,{blob,tokens:response.headers.get('X-Voice-Tokens')||''});
        done++;
        if(done<ids.length && !cancel.current){
          status('Intervalo de cota · '+done+' de '+ids.length+' prontos');
          while(!cancel.current && Date.now()-start<12000)await new Promise(r=>setTimeout(r,250));
        }
      }
      status(done+' tomada(s) prontas para comparar.');
      open(ids[0]);
    }catch(err){status('Fila interrompida · '+String(err))}
    finally{run(false);lock(false)}
  }
  async function accept(){
    if(!current?.blob)return;
    stop();lock(true);run(true);
    try{
      const next:Project={catalog:structuredClone(project.catalog),files:{...project.files,[focus]:current.blob}};
      if(current.kind==='Fala'){
        const line=lines(next.catalog).find(l=>l.id===current.line.id)!;
        line.text=current.text.trim();
      }
      validate(next.catalog);
      await draft('pt-BR',next);
      approved(next);change(focus,{blob:undefined,tokens:undefined});
      select(old=>{const result=new Set(old);result.delete(focus);return result});
      status('Aprovada neste navegador. Exporte o ZIP no Editor avançado para publicar.');
    }catch(err){status(String(err))}finally{lock(false);run(false)}
  }
  const invalid=(item:Item)=>!item.text.trim()||!item.style.trim()||!['Fenrir','Algenib','Puck'].includes(item.voice);
  return <div className="absolute inset-0 z-30 bg-zinc-950 overflow-auto p-5">
    <div className="mx-auto max-w-5xl space-y-4">
      <div className="flex gap-2 items-center flex-wrap">
        <h2 className="text-lg text-amber-300 mr-auto">Novas tomadas · PT-BR</h2>
        <button className={button} onClick={stop}>Parar áudio</button>
        <button disabled={running} className={button} onClick={()=>{if(!pending||confirm('Descartar as tomadas ainda não aprovadas?'))back()}}>Voltar</button>
      </div>
      <p>Prévia e aprovação locais. O Google cobra pela geração. Os ajustes de ritmo e intensidade orientam a interpretação.</p>
      <div className="flex gap-2 flex-wrap items-center">
        <button className={button} disabled={running||!chosen.length||chosen.some(k=>invalid(items.get(k)!))} onClick={()=>void generate(chosen)}>Gerar seleção · {chosen.length} chamadas</button>
        {running&&<button className={button} onClick={()=>{cancel.current=true}}>Parar após a atual</button>}
        <span role="status" className="text-amber-300">{progress}</span>
      </div>
      <div className="grid md:grid-cols-2 gap-5">
        <div className="space-y-2">
          <input className={field} placeholder="Buscar texto, nome ou arquivo" value={search} onChange={e=>filter(e.target.value)}/>
          <select className={field} aria-label="Categoria" value={kind} onChange={e=>group(e.target.value)}>
            <option value="">Todos os áudios</option>
            {['Fala','Alternativa','Equipe','Título','Trecho','Para comparar','Selecionados'].map(s=><option key={s}>{s}</option>)}
          </select>
          <div className="max-h-[55vh] overflow-y-auto">
          {[...items].filter(([k,v])=>(!kind||kind===v.kind||(kind==='Para comparar'&&v.blob)||(kind==='Selecionados'&&selected.has(k)))&&
            (k+' '+v.text+' '+v.line.text).toLowerCase().includes(search.toLowerCase())).map(([k,v])=>
            <div key={k} className={'flex p-2 gap-3 border-b border-zinc-800 '+(k===focus?'bg-amber-500/15':'')}>
              <input type="checkbox" aria-label={'Selecionar '+v.text} disabled={running} checked={selected.has(k)} onChange={()=>{const next=new Set(selected);if(!next.delete(k))next.add(k);select(next)}}/>
              <button className="flex-1 text-left" onClick={()=>{stop();open(k)}}><span className="text-amber-300">{v.blob?'● Comparar · ':''}{v.kind} · {v.voice}</span><br/>{v.text}</button>
            </div>)}
          </div>
        </div>
        {current&&<section className="space-y-3">
          <p className="break-all text-zinc-400">{focus}</p>
          <fieldset disabled={running||!!current.blob} className="space-y-3">
            <label className="block">{current.kind==='Fala'?'Texto e legenda':'Leitura para esta gravação · mantém a legenda'}
              <textarea className={field} maxLength={400} value={current.text} onChange={e=>change(focus,{text:e.target.value})}/>
            </label>
            <label className="block">Direção vocal<textarea className={field} rows={5} maxLength={650} value={current.style} onChange={e=>change(focus,{style:e.target.value})}/></label>
            <div className="flex gap-2">
              {([['voice','Voz',['Fenrir','Algenib','Puck']],['speed','Ritmo',['Natural','Lento','Ágil']],['energy','Intensidade',['Normal','Baixa','Alta']]] as const).map(([k,label,list])=>
                <label key={k}>{label}<select className={field} value={current[k]} onChange={e=>change(focus,{[k]:e.target.value})}>{list.map(v=><option key={v}>{v}</option>)}</select></label>)}
            </div>
            <button className={button+' text-amber-300'} disabled={invalid(current)} onClick={()=>void generate([focus])}>Gerar só esta · 1 chamada</button>
          </fieldset>
          <div className="flex gap-2 flex-wrap">
            <button className={button} onClick={()=>listen(false)}>Ouvir atual</button>
            {current.blob&&<>
              <button className={button} onClick={()=>listen(true)}>Ouvir nova</button>
              <button className={button} disabled={running} onClick={()=>void accept()}>Aprovar no navegador</button>
              <button className={button} disabled={running} onClick={()=>{stop();change(focus,{blob:undefined,tokens:undefined});status('Descartada')}}>Descartar</button>
            </>}
          </div>
          {current.tokens&&<p>{current.tokens} tokens informados pelo Google</p>}
        </section>}
      </div>
    </div>
  </div>
}
