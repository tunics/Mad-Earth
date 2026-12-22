import {previewCall} from '../../audio/studioDynamics';
import {splitCall} from '../../audio/fragments';
import { reviews, reviewOf, type Review, type Batch } from '../../audio/studioBatch';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, AudioLines, Check, ChevronsRight, ListMusic, MessageCircle, MoreHorizontal, Pause, Pencil, Play, Plus, Search, Star, X } from 'lucide-react';
import { base, events, pathOf, type Line, type Project, type Cue } from '../../audio/voiceManifest';
import { fold, type StudioRow } from '../../audio/studioProject';
import { preferredTake } from '../../audio/voicePlayer';
import { fileKey, roleName, voiceName, type Take, type Transport } from './Transport';
import type { LocaleId } from '../../i18n';

const defaults={query:'',role:'',cue:'',state:'',format:'',favorites:false,stars:[] as string[]};
export function useView(locale:LocaleId){
  const key='mad-earth-studio-view-v1-'+locale;
  const [view,set]=useState(()=>{
    try{return {...defaults,...JSON.parse(localStorage.getItem(key)||'{}')} as typeof defaults}
    catch{return defaults}
  });
  useEffect(()=>{try{localStorage.setItem(key,JSON.stringify(view))}catch{/* session only */}},[view,key]);
  function patch(p:Partial<typeof defaults>){set(v=>({...v,...p}))}
  function star(id:string){set(v=>({...v,stars:v.stars.includes(id)?v.stars.filter(i=>i!==id):[...v.stars,id]}))}
  return {view,patch,star};
}

const audible=(l:Line)=>!!l.audio;
type Props={
  inventory?:string[]; marks:Batch;onMark:(line:Line,status:Review)=>void;
  rows:StudioRow[]; project:Project; locale:LocaleId; names:Record<Cue,string>; deck:Transport;
  viewState:ReturnType<typeof useView>; changed:Set<string>; active:boolean; blocked:boolean;
  edit:(row?:StudioRow)=>void; retake?:(keys:string[])=>void; first:React.MutableRefObject<()=>void>;
};
function Duration({t,project,locale,known}:{t:Take;project:Project;locale:LocaleId;known?:number}){
  const ref=useRef<HTMLSpanElement>(null);
  const [value,set]=useState('');
  const file=fileKey(t),blob=project.files[file];
  useEffect(()=>{
    if(known||!ref.current)return;
    set('');
    let tag:HTMLAudioElement|undefined,url='';
    const io=new IntersectionObserver(entries=>{
      if(!entries.some(e=>e.isIntersecting))return;
      io.disconnect();
      tag=new Audio();
      tag.preload='metadata';
      tag.onloadedmetadata=()=>set(tag&&Number.isFinite(tag.duration)?tag.duration.toFixed(1)+'s':'—');
      tag.onerror=()=>set('Falha');
      tag.src=blob?(url=URL.createObjectURL(blob)):base(locale)+file.split('/').map(encodeURIComponent).join('/');
    });
    io.observe(ref.current);
    return ()=>{io.disconnect();if(tag){tag.onloadedmetadata=null;tag.onerror=null;tag.removeAttribute('src');tag.load()}if(url)URL.revokeObjectURL(url)};
  },[file,locale,blob,known]);
  return <span ref={ref} className="ms-duration">{known?known.toFixed(1)+'s':value||'…'}</span>
}

export function Library({inventory,marks,onMark,rows,project,locale,names,deck:d,viewState,changed,active,blocked,edit,retake,first}:Props){
  function take(line:Line):Take{
    const v=line.variant;
    if(locale==='pt-BR'&&v?.entries.length){
      const {parts,text}=splitCall(v.pattern,v.entries[0]);
      return {line,label:'Montagem',assembly:{parts,text,gap:v.gap,files:{}}};
    }
    return {line,alt:preferredTake(line)};
  }
  const {view:v,patch,star}=viewState;
  const [selected,select]=useState<string[]>([]);
  const [detail,show]=useState('');
  const [focus,point]=useState('');
  const [conversations,group]=useState(false);
  const input=useRef<HTMLInputElement>(null);
  const list=useRef<HTMLDivElement>(null);
  const visible=useMemo(()=>{
    const q=fold(v.query.trim());
    return rows.filter(({line:l,cue,next,prev,search,suggestion})=>
      (!q || (search+' '+fold(names[cue])).includes(q)) &&
      (!v.role||l.speaker===v.role) && (!v.cue||cue===v.cue) &&
      (!v.favorites||v.stars.includes(l.id)) &&
      (!v.state||(reviews.includes(v.state as Review)?reviewOf(marks,l)===v.state:v.state==='audio'?l.audio:v.state==='text'?!l.audio:v.state==='review'?suggestion:
        v.state==='local'?project.files[pathOf(l)]:changed.has(l.id))) &&
      (!v.format||(v.format==='dynamic'?l.variant:v.format==='dialog'?next.length+prev.length:!next.length&&!prev.length)));
  },[v,rows,names,project,changed,marks]);
  const ordered=useMemo(()=>{
    if(!conversations)return visible;
    const matches=new Map(visible.map(r=>[r.line,r]));
    const sequence:StudioRow[]=[];
    function add(entry:StudioRow){
      if(!matches.delete(entry.line))return;
      sequence.push(entry);
      for(const l of entry.next){
        const answer=matches.get(l);
        if(answer)add(answer);
      }
    }
    const roots=visible.filter(r=>!r.prev.some(l=>matches.has(l)));
    roots.forEach(add);
    matches.forEach(add);
    return sequence;
  },[visible,conversations]);
  const playable=ordered.map(r=>r.line).filter(audible);
  const queue=playable.map(take);
  const focused=ordered.find(r=>r.line.id===focus)??ordered[0];
  const item=rows.find(r=>r.line.id===detail);
  const starred=(id:string)=>v.stars.includes(id);
  const chosen=rows.filter(r=>r.line.audio&&selected.includes(r.line.id)).map(r=>take(r.line));
  const cycle=new Set<string>();
  const chain:Line[]=[];
  if(item){
    chain.push(item.line);
    cycle.add(item.line.id);
    for(const back of [true,false]){
      let row:StudioRow|undefined=item;
      while(row){
        const link:Line|undefined=(back?row.prev:row.next).find(l=>!cycle.has(l.id));
        if(!link)break;
        cycle.add(link.id);
        if(back)chain.unshift(link);else chain.push(link);
        row=rows.find(r=>r.line===link);
      }
    }
  }
  function listen(l:Line){
    point(l.id);
    if(d.take?.line===l && (d.take.assembly||!!d.take.alt===preferredTake(l)))d.toggle();
    else if(l.audio)d.play(queue,playable.indexOf(l),false);
  }
  first.current=()=>{if(focused?.line.audio)listen(focused.line);else if(queue.length)d.play(queue,0,false)};
  useEffect(()=>{
    if(!active||blocked){show('');return}
    function key(e:KeyboardEvent){
      const target=e.target as HTMLElement;
      if(target.closest('dialog'))return;
      if(e.key==='Escape'){show('');input.current?.blur();return}
      if((e.ctrlKey||e.metaKey)&&e.key==='f'){e.preventDefault();input.current?.select();return}
      if(e.ctrlKey||e.metaKey||e.altKey||target.closest('input,textarea,select,[contenteditable]'))return;
      if(e.key===' '&&!target.closest('button:focus-visible')){e.preventDefault();if(focus&&focused&&focused.line.id!==d.take?.line.id&&focused.line.audio)listen(focused.line);else if(d.take)d.toggle();else first.current();return}
      if(!focused||item)return;
      if(e.key==='ArrowDown'||e.key==='ArrowUp'){
        e.preventDefault();
        const i=Math.max(0,Math.min(ordered.length-1,ordered.indexOf(focused)+(e.key==='ArrowDown'?1:-1)));
        point(ordered[i].line.id);
        list.current?.focus({preventScroll:true});
        list.current?.querySelectorAll('.ms-row')[i]?.scrollIntoView({block:'nearest'});
      }else if(e.key==='Enter'&&!target.closest('button'))edit(focused);
      else if(e.key.toLowerCase()==='f')star(focused.line.id);
      else if(e.key.toLowerCase()==='r')d.setRepeat(!d.repeat);
      else if(['a','b'].includes(e.key.toLowerCase())&&focused.line.audio){
        const alt=e.key.toLowerCase()==='b';
        if(!alt||focused.line.alternate)d.play([{line:focused.line,alt}]);
      }
    }
    window.addEventListener('keydown',key);
    return ()=>window.removeEventListener('keydown',key);
  });
  function reset(){group(false);patch({...defaults,stars:v.stars})}
  function checkAll(){
    const ids=playable.map(l=>l.id);
    select(ids.every(id=>selected.includes(id))?selected.filter(i=>!ids.includes(i)):[...new Set([...selected,...ids])]);
  }
  const count=chosen.length;
  const missing=[...new Set(chosen.flatMap(t=>t.assembly&&t.line.variant
    ?previewCall(project,t.line.variant,0,inventory).missing.filter(k=>!marks.entries[k]?.phase):[]))];
  const pending=rows.filter(r=>reviewOf(marks,r.line)==='Pendente').length;
  return <section className="ms-library" hidden={!active}>
    <div className="ms-heading ms-between">
      <div><div className="ms-kicker">Transmissão de corrida</div>
        <h1>Falas <span>{visible.length===rows.length?rows.length:visible.length+' / '+rows.length}</span></h1><small className="ms-review-total">{rows.length-pending} de {rows.length} conferidas</small>
      </div>
      <div className="ms-actions">
        <button className="ms-btn" disabled={!queue.length} onClick={()=>d.play(queue)}><ListMusic/> Ouvir lista</button>
        <button className="ms-primary" onClick={()=>edit()}><Plus/> Nova fala</button>
      </div>
    </div>
    <div className="ms-filters">
      <label className="ms-search"><Search/><input ref={input} aria-label="Pesquisar falas" placeholder="Buscar fala, evento, ID ou arquivo" value={v.query} onChange={e=>patch({query:e.target.value})}/>
        {v.query?<button title="Limpar busca" onClick={()=>patch({query:''})}><X/></button>:<kbd>Ctrl F</kbd>}
      </label>
      <select aria-label="Personagem" value={v.role} onChange={e=>patch({role:e.target.value})}>
        <option value="">Personagens</option><option value="narrator">Narrador</option><option value="commentator">Comentarista</option>
      </select>
      <select aria-label="Acontecimento" value={v.cue} onChange={e=>patch({cue:e.target.value})}>
        <option value="">Acontecimentos</option>{events.filter(c=>project.catalog[c]?.length).map(c=><option key={c} value={c}>{names[c]}</option>)}
      </select>
      <select aria-label="Estrutura" value={v.format} onChange={e=>patch({format:e.target.value})}>
        <option value="">Estrutura</option><option value="dialog">Diálogo</option><option value="solo">Individual</option><option value="dynamic">Dinâmica</option>
      </select>
      <select aria-label="Situação" value={v.state} onChange={e=>patch({state:e.target.value})}>
        <option value="">Situação</option>{reviews.map(r=><option key={r}>{r}</option>)}<option value="audio">Com áudio</option><option value="text">Só legenda</option><option value="changed">Modificada</option><option value="local">Áudio local</option><option value="review">Revisar roteiro</option>
      </select>
      <button className="ms-btn" aria-pressed={conversations} title="Ordenar respostas junto às chamadas" onClick={()=>group(!conversations)}><MessageCircle/> Conversas</button>
      <button className="ms-btn" title="Somente favoritas" aria-pressed={v.favorites} onClick={()=>patch({favorites:!v.favorites})}><Star fill={v.favorites?'currentColor':'none'}/></button>
      {visible.length!==rows.length&&<button title="Limpar filtros" onClick={reset}><X/></button>}
    </div>
    {count>0&&<div className="ms-batch ms-actions"><b>{count} na seleção</b>
      <button onClick={()=>d.play(chosen)}><Play/> Ouvir seleção</button>
      {retake&&missing.length>0&&<button onClick={()=>retake(missing)}>Preparar trechos ausentes ({missing.length})</button>}
      {retake&&<button onClick={()=>{retake(chosen.map(t=>pathOf(t.line,!!t.alt)));select([])}}><ChevronsRight/> Preparar lote{chosen.some(t=>t.assembly)?' (reserva nas dinâmicas)':''}</button>}
      <button className="ml-auto" onClick={()=>select([])}>Limpar <X/></button>
    </div>}
    <div ref={list} tabIndex={-1} className="ms-table" role="table" aria-label="Catálogo de falas">
      <div className="ms-cols ms-head" role="row">
        <input type="checkbox" aria-label="Selecionar áudios visíveis" disabled={!playable.length} checked={!!playable.length&&playable.every(l=>selected.includes(l.id))} onChange={checkAll}/>
        <span/><span>Personagem</span><span>Fala</span><span className="ms-event">Acontecimento</span><span className="ms-duration">Tempo</span><span className="text-right">Ações</span>
      </div>
      {ordered.map(({line:l,cue,next,prev,suggestion},i)=>{
        const on=d.take?.line===l,dialog=next.length+prev.length>0,id=l.id;
        const t=take(l),review=reviewOf(marks,l);
        return <div key={id+'-'+i} className={'ms-cols ms-row'+(on?' is-on':'')+(focus===id?' is-focused':'')} role="row" onClick={()=>point(id)}>
          <input type="checkbox" disabled={!l.audio} aria-label={'Selecionar '+id} checked={selected.includes(id)} onChange={()=>select(selected.includes(id)?selected.filter(x=>x!==id):[...selected,id])}/>
          <button className="ms-listen" title={l.audio?(on&&d.playing?'Pausar':t.assembly?'Ouvir montagem':'Ouvir fala'):'Somente legenda'} disabled={!l.audio} onClick={()=>listen(l)}>
            {on&&d.playing?<Pause/>:<Play/>}
          </button>
          <div><span className={'ms-role '+l.speaker}><i/>{roleName(l)}</span>
            <select className="ms-review rounded" aria-label={'Revisão de '+l.text} value={review} data-status={review}
              onChange={e=>onMark(l,e.target.value as Review)}>
              {reviews.map(r=><option key={r}>{r}</option>)}
            </select></div>
          <button className="ms-text" title={id+' · '+(l.audio||'Só legenda')} onClick={()=>show(id)}>
            <span>{conversations&&prev.length>0?'↳  ':''}{l.variant?.pattern||l.text||'Sem texto'}</span>
            {(!l.audio||l.variant||changed.has(id)||suggestion||l.alternate)&&<small>
              {[!l.audio?(l.variant?'Sem reserva':'Só legenda'):'',l.variant?'Dinâmica':'',changed.has(id)?'Modificada':'',suggestion?'Revisar roteiro':'',l.alternate?'2 versões':''].filter(Boolean).join(' · ')}
            </small>}
          </button>
          <span className="ms-event">{names[cue]}</span>
          {t.assembly?<span className="ms-duration">{d.durations[fileKey(t)]?.toFixed(1)??"—"}</span>:l.audio?<Duration t={t} project={project} locale={locale} known={d.durations[fileKey(t)]}/>:<span className="ms-duration">—</span>}
          <div className="ms-actions">
            <button title="Marcar para revisão" aria-pressed={starred(id)} onClick={()=>star(id)}><Star fill={starred(id)?'currentColor':'none'}/></button>
            <button title={dialog?'Ver diálogo':'Detalhes'} onClick={()=>show(id)}>{dialog?<MessageCircle/>:<MoreHorizontal/>}</button>
            <button title="Editar fala" onClick={()=>edit(ordered[i])}><Pencil/></button>
          </div>
        </div>
      })}
      {!visible.length&&<div className="ms-empty"><Search/><b>Nenhuma fala encontrada</b><button className="ms-btn" onClick={reset}>Limpar filtros</button></div>}
    </div>
    {item&&<div className="ms-shade" onMouseDown={e=>{if(e.target===e.currentTarget)show('')}}>
      <aside className="ms-detail" role="dialog" aria-label="Detalhes da fala">
        <div className="ms-between"><div className="ms-kicker">{names[item.cue]}</div><button title="Fechar detalhes" onClick={()=>show('')}><X/></button></div>
        <h2>{chain.length>1?'Diálogo':'Detalhes da fala'}</h2>
        {chain.length>1&&<button className="ms-primary" disabled={!chain.every(audible)} onClick={()=>d.play(chain.map(take))}><Play/> Ouvir sequência</button>}
        {chain.map(l=><section key={l.id} className={l===item.line?'current':''}>
          <div className="ms-between"><b className={l.speaker}>{roleName(l)}</b><span>{l.audio?voiceName(take(l)):'Só legenda'}</span></div>
          <p>{l.variant&&<><b>{l.variant.pattern}</b><br/>Reserva · </>}{l.text}</p>
          <div className="ms-actions">
            {l.audio&&<button className="ms-btn" onClick={()=>d.play([{line:l}])}><Play/> {l.variant?'Ouvir reserva':l.alternate?'Original':'Ouvir'}</button>}
            {l.alternate&&<button className="ms-btn" onClick={()=>d.play([{line:l,alt:true}])}><Play/> {voiceName({line:l,alt:true})}</button>}
            <button title="Editar fala" onClick={()=>edit(rows.find(r=>r.line===l))}><Pencil/></button>
            {l!==item.line&&<button title="Selecionar esta fala" onClick={()=>show(l.id)}><ArrowRight/></button>}
          </div>
          {l===item.line&&<small>{l.id} · {l.audio||'Sem áudio'}</small>}
        </section>)}
        {[...item.prev,...item.next].filter(l=>!cycle.has(l.id)).map(l=><button key={l.id} onClick={()=>show(l.id)}><ArrowRight/> {l.text}</button>)}
        {item.suggestion&&<section><b>Roteiro local para revisar</b><p>{item.suggestion}</p><small>A legenda da corrida foi preservada.</small></section>}
        {item.line.variant&&<section><button className="ms-primary" onClick={()=>{show('');edit(item)}}>Editar montagem e testar nomes</button></section>}
        {retake&&item.line.audio&&<button className="ms-btn" onClick={()=>retake([pathOf(item.line,!!take(item.line).alt)])}><AudioLines/> {item.line.variant?"Preparar reserva":"Preparar nova tomada"}</button>}
        <button className="ms-btn" onClick={()=>show('')}><Check/> Concluir</button>
      </aside>
    </div>}
  </section>
}
