import { useEffect, useRef, useState } from 'react';
import { AudioLines, ChevronDown, Pause, Play, Repeat, SkipBack, SkipForward, SlidersHorizontal, Square, Star, Volume2, X } from 'lucide-react';
import { VoicePlayer } from '../../audio/voicePlayer';
import { joinClips, type Piece } from '../../audio/fragments';
import { audioMixer } from '../../audio/audioMixer';
import type { Project, Line } from '../../audio/voiceManifest';
import type { LocaleId } from '../../i18n';

export type Take = { line:Line; alt?:boolean; label?:string; preview?:AudioBuffer; assembly?:{text?:string;parts:Piece[];gap:number;files:Record<string,Blob>} };
export const roleName = (l:Line) => l.speaker === 'narrator' ? 'Narrador' : 'Comentarista';
export function voiceName(t:Take) {
  return t.label || (t.line.speaker==='narrator' ? (t.alt?'Alternativa':'Fenrir') : (t.alt?'Alternativa':'Algenib'));
}
function peaks(buffer:AudioBuffer) {
  const data=buffer.getChannelData(0);
  return Array.from({length:120},(_,i)=>{
    let peak=0;
    for(let j=Math.floor(i*data.length/120);j<(i+1)*data.length/120;j++) peak=Math.max(peak,Math.abs(data[j]));
    return Math.max(6,Math.sqrt(peak)*100);
  });
}
export function useTransport(project:Project,locale:LocaleId) {
  const [take,setTake]=useState<Take>();
  const [playing,setPlaying]=useState(false);
  const [error,setError]=useState('');
  const [repeat,setRepeat]=useState(false);
  const [volume,setVolume]=useState(90);
  const [filters,setFilters]=useState({radio:0,metal:0,bypass:false});
  const [durations,setDurations]=useState<Record<string,number>>({});
  const [wave,setWave]=useState<number[]>([]);
  const [step,setStep]=useState([0,0]);
  const player=useRef<VoicePlayer|null>(null);
  const state=useRef({index:0,queue:[] as Take[],repeat:false,auto:false,timer:0,epoch:0,ended:false});
  const s=state.current;
  const mix=useRef({filters,volume});
  mix.current={filters,volume};
  useEffect(()=>{s.repeat=repeat},[repeat,s]);
  useEffect(()=>{player.current?.setPreview(filters)},[filters]);
  useEffect(()=>{player.current?.setMonitor(volume/100)},[volume]);
  function stop(){
    s.epoch++;
    clearTimeout(s.timer);
    player.current?.stop();
    player.current=null;
    s.queue=[]; s.ended=false;
    setTake(undefined);setPlaying(false);setStep([0,0]);setWave([]);setError('');
  }
  useEffect(()=>{
    setDurations({});
    stop();
    return ()=>{ s.epoch++; clearTimeout(s.timer); player.current?.stop(); };
  },[project,locale,s]);

  async function start(i:number){
    const t=s.queue[i];
    if(!t)return;
    clearTimeout(s.timer);
    const id=++s.epoch;
    s.index=i;s.ended=false;
    setStep([i+1,s.queue.length]);setError('');setTake(t);setPlaying(true);setWave([]);
    audioMixer.unlock();
    const p=player.current??=new VoicePlayer(project,locale,()=>{});
    p.stop();
    p.pause(false);
    p.setPreview(mix.current.filters);p.setMonitor(mix.current.volume/100);
    let buffer:AudioBuffer|undefined;
    if(t.preview){
      buffer=t.preview;
    }else if(t.assembly){
      const preview=new VoicePlayer({catalog:{},files:{...(locale==='pt-BR'?project.files:{}),...t.assembly.files}},'pt-BR',()=>{});
      const clips=await Promise.all(t.assembly.parts.map(part=>preview.load({...t.line,audio:part.audio})));
      const ctx=audioMixer.ensureContext();
      if(ctx&&clips.every((b):b is AudioBuffer=>!!b))buffer=joinClips(ctx,clips,t.assembly.gap);
      else if(id===s.epoch)setError('Sem áudio local · '+t.assembly.parts.filter((_,j)=>!clips[j]).map(part=>part.audio).join(', '));
    }else buffer=await p.load(t.line,!!t.alt);
    if(id!==s.epoch)return;
    if(!buffer){
      if(!t.assembly)setError('Áudio indisponível · '+(t.alt?t.line.alternate:t.line.audio));
      setPlaying(false);s.ended=true;return;
    }
    setDurations(old=>({...old,[fileKey(t)]:buffer.duration}));
    setWave(peaks(buffer));
    await p.play(t.line,()=>{
      if(id!==s.epoch)return;
      s.ended=true;
      const compare=s.queue.length===2&&!!s.queue[1].preview;
      const next=compare?(i===0?1:s.repeat?0:-1):s.repeat?i:s.auto&&i+1<s.queue.length?i+1:-1;
      if(next>=0){
        s.timer=window.setTimeout(()=>{if(id===s.epoch)void start(next)},400);
      }else setPlaying(false);
    },!!t.alt,undefined,buffer);
  }
  function play(queue:Take[],i=0,auto=true){
    if(!queue.length)return;
    s.queue=queue;s.auto=auto;
    void start(i);
  }
  function toggle(){
    if(!s.queue.length)return;
    if(s.ended){
      if(playing){clearTimeout(s.timer);setPlaying(false)}
      else void start(s.index);
    }else{
      player.current?.pause(playing);setPlaying(!playing);
    }
  }
  function skip(delta:number){void start(s.index+delta)}
  function seek(time:number){
    if(s.ended && take){
      const id=s.epoch+1;
      void start(s.index).then(()=>{if(s.epoch===id) player.current?.seek(time)});
    }else player.current?.seek(time);
  }
  return {play,stop,toggle,skip,seek,player,take,playing,error,wave,step,repeat,setRepeat,volume,setVolume,
    filters,setFilters,durations,ended:()=>s.ended};
}
export type Transport=ReturnType<typeof useTransport>;
export const fileKey=({line,alt,assembly}:Take)=>assembly?"preview/"+assembly.parts.map(p=>p.audio).join("+")+"/"+assembly.gap:line.speaker+'/'+(alt?line.alternate:line.audio??line.id);
const clock=(s:number)=>Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0');

export function Deck({deck:d,first,starred,star}:{deck:Transport;first:()=>void;starred:boolean;star:()=>void}){
  const [time,tick]=useState(0);
  const [panel,show]=useState(false);
  const t=d.take,filters=d.filters;
  const total=t?d.durations[fileKey(t)]||0:0;
  useEffect(()=>{
    const update=()=>tick(d.ended()?total:d.player.current?.position??0);
    update();
    if(!d.playing)return;
    const timer=setInterval(update,55);
    return ()=>clearInterval(timer);
  },[d.playing,t,total,d.player]);
  const mix=filters.radio>0||filters.metal>0;
  return <footer className="ms-deck">
    <div className="ms-now">
      <span className={'ms-avatar '+(t?.line.speaker||'')}><AudioLines size={22}/></span>
      <div className="min-w-0">
        <b>{t?roleName(t.line)+' · '+voiceName(t):'Player da cabine'}</b>
        <p className="truncate" title={d.error||t?.assembly?.text||t?.line.text}>{d.error || t?.assembly?.text||t?.line.text || 'Escolha uma fala para ouvir'}</p>
      </div>
      {t&&!t.assembly&&!t.line.id.startsWith('test_')&&<button title="Marcar para revisão" aria-pressed={starred} onClick={star}><Star size={16} fill={starred?'currentColor':'none'}/></button>}
    </div>
    <div className="ms-controls">
      <button title="Anterior" disabled={d.step[0]<=1} onClick={()=>d.skip(-1)}><SkipBack/></button>
      <button className="ms-mainplay" title={d.playing?'Pausar':'Reproduzir'} onClick={t?d.toggle:first}>{d.playing?<Pause/>:<Play/>}</button>
      <button title="Próxima" disabled={d.step[0]>=d.step[1]} onClick={()=>d.skip(1)}><SkipForward/></button>
      <button title="Parar" disabled={!t} onClick={d.stop}><Square/></button>
      <button title="Repetir fala" aria-pressed={d.repeat} onClick={()=>d.setRepeat(!d.repeat)}><Repeat/></button>
    </div>
    <div className="ms-time">
      <span>{clock(time)}</span>
      <div className="ms-wave">
        {d.wave.map((height,i)=><i key={i} style={{height:height+'%',background:i*total<time*d.wave.length?'var(--gold)':undefined}}/>)}
        <input aria-label="Posição do áudio" type="range" disabled={!total} min={0} max={total} step={0.01} value={Math.min(time,total)} onChange={e=>d.seek(e.target.valueAsNumber)}/>
      </div>
      <span>{clock(total)}</span>
    </div>
    <div className="ms-controls">
      <Volume2 size={16}/><input aria-label="Volume de monitoração" type="range" className="w-20" value={d.volume} onChange={e=>d.setVolume(+e.target.value)}/>
      <button className="ms-btn" aria-expanded={panel} aria-pressed={mix&&!filters.bypass} onClick={()=>show(!panel)}><SlidersHorizontal/> Filtros <ChevronDown/></button>
    </div>
    {panel&&<section className="ms-effects" onKeyDown={e=>{if(e.key==='Escape')show(false)}}>
      <div className="ms-between"><b>Filtros de monitoração</b><button title="Fechar filtros" onClick={()=>show(false)}><X/></button></div>
      <p>Prévia temporária sobre a mixagem da corrida</p>
      {(['radio','metal'] as const).map(k=><label key={k}>
        {k==='radio'?'Rádio antigo · todos':'Metalizado · todos'} <strong>{filters[k]}%</strong>
        <input className="w-full" type="range" value={filters[k]} onChange={e=>d.setFilters({...filters,bypass:false,[k]:+e.target.value})}/>
      </label>)}
      <div className="ms-between">
        <button className="ms-btn" onClick={()=>d.setFilters({...filters,bypass:!filters.bypass})}>{filters.bypass?'Voltar aos filtros':'Sem rádio e metal'}</button>
        <button className="ms-btn" onClick={()=>d.setFilters({metal:0,radio:0,bypass:false})}>Zerar</button>
      </div>
    </section>}
  </footer>
}
