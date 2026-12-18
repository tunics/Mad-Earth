import { useState, useEffect, useRef } from 'react';
import type seed from '../audio/cabin.json';
import { applicable, splitCall, validPattern, type Entry } from '../audio/fragments';
import { VoicePlayer } from '../audio/voicePlayer';
import { button } from './Booth';

type Book=typeof seed;
export function NameLibrary({book,save}:{book:Book; save:(book:Book)=>void}) {
  const [kind,setKind]=useState('team');
  const [gender,setGender]=useState('F');
  const [selection,select]=useState('');
  const [model,setModel]=useState('br01_finish_1');
  const [batch,setBatch]=useState(true);
  const [message,say]=useState('');
  const [files,setFiles]=useState<Record<string,Blob>>({});
  const player=useRef<VoicePlayer|null>(null);
  const entries=book.names.filter(e=>e.kind===kind && (e.gender==="any"||e.gender===gender));
  const current=entries.find(e=>e.key===selection)??entries[0];
  const models=book.rows.filter(r=>validPattern(r.pattern)&&applicable(r.pattern,current));
  const row=models.find(r=>r.id===model)??models[0];
  const call=row && splitCall(row.pattern,current);
  const both=kind==='team' && ['bls','bmd','dnt'].includes(current.key);
  if(call && both && !batch){
    for(const part of call.parts) if(part.audio.startsWith('team_')) part.audio='solo_'+part.audio;
  }
  useEffect(()=>()=>player.current?.stop(),[]);
  function stop(){player.current?.stop();player.current=null;say('')}
  function update(patch:Partial<Entry>){
    stop();
    save({...book,names:book.names.map(e=>e===current?{...e,...patch}:e),
      rows:book.rows.map(r=>models.includes(r)&&r.status==='Aprovado'?{...r,status:'Pendente'}:r)});
  }
  async function preview(index?:number, fallback=false, full=false){
    stop();
    const parts=full?[{audio:'teams_fenrir_14.wav',text:'Equipes',speech:'Equipes'}]:fallback?[{text:row.narrator,speech:row.narrator,audio:row.id+'_n.wav'}]:index===undefined?call.parts:[call.parts[index]];
    const p=new VoicePlayer({catalog:{},files},'pt-BR',()=>{});
    player.current=p;
    const line={speaker:'narrator' as const,id:'lab',text:call.text};
    say('Carregando arquivos locais…');
    const clips=await Promise.all(parts.map(part=>p.load({...line,audio:part.audio})));
    if(player.current!==p)return;
    const missing=parts.filter((_,i)=>!clips[i]);
    if(missing.length){say('Sem áudio local · '+missing.map(m=>m.audio).join(', '));return}
    say('Reproduzindo');
    await p.play(line,()=>say('Fim da prévia'),false,{parts,text:call.text,gap:book.gap});
  }
  return <section className="space-y-4 py-5">
    <h3 className="text-lg font-bold">Biblioteca de nomes</h3>
    <div className="flex gap-2 items-center flex-wrap">
      <strong className="text-amber-300">Atalhos do Fenrir</strong>
      {['Blessed Slaughter','Blood Meridian','Dent Garage','O Ceifador','A Ceifadora','O Açougueiro','A Mão Pesada'].map((label,i)=>
        <button key={label} className={button} onClick={()=>{
          stop();setKind(i>=3?'title':'team');select(['bls','bmd','dnt','Ceifador','Ceifador','Açougueiro','Mão Pesada'][i]);
          setGender(i===4?'F':'M');setModel(i>=3?'br01_kill_3':'br01_finish_1');
        }}>{label}</button>)}
    </div>
    <div className="flex gap-2 flex-wrap">
      {['team','title'].map(k=><button key={k} className={button+' aria-pressed:text-amber-300'} aria-pressed={kind===k}
        onClick={()=>{stop();setKind(k);select('');setModel(k==='team'?'br01_finish_1':'br01_kill_3')}}>{k==='team'?'Equipes':'Títulos'} ({book.names.filter(n=>n.kind===k && (n.gender==="any"||n.gender===gender)).length})</button>)}
      {kind==='title' && <select aria-label="Gênero" className={button} value={gender} onChange={e=>{stop();setGender(e.target.value)}}>
        <option value="F">Feminino</option><option value="M">Masculino</option>
      </select>}
      <select className={button} aria-label="Nome" value={current.key} onChange={e=>{stop();select(e.target.value)}}>
        {entries.map(e=><option key={e.key} value={e.key}>{e.key===e.name?e.key:e.name} {e.category==='mechanic'?'· mecânico':''}</option>)}
      </select>
    </div>
    <div className="flex gap-2 items-center flex-wrap">
      <button className={button} onClick={()=>void preview(undefined,false,true)}>Ouvir as 14 equipes · 26 s</button>
      {both && <label className="flex gap-2 items-center"><input type="checkbox" checked={batch} onChange={e=>{stop();setBatch(e.target.checked)}}/> Usar recorte do lote na montagem</label>}
      {kind==='team'&&!both&&<span>Recorte do lote</span>}
    </div>
    <div className="flex gap-3 items-center flex-wrap">
      {kind==='title' && <label>Artigo <select disabled={current.gender!=="any"} className={button} value={current.article} onChange={e=>update({article:e.target.value})}>
        <option>o</option><option>a</option>
      </select></label>}
      <label>Pronúncia <input className={button} value={current.speech} onChange={e=>update({speech:e.target.value})}/></label>
      <label>Pausa entre clipes · {book.gap} ms <input type="range" min={0} max={500} step={5} value={book.gap} onChange={e=>{stop();save({...book,gap:+e.target.value})}}/></label>
    </div>
    <p className="text-zinc-400">Editar um nome devolve os roteiros afetados à revisão. Os títulos de mecânicos ficam fora das corridas.</p>
    {row ? <>
      <select aria-label="Modelo de fala" className={button+' max-w-full'} value={row.id} onChange={e=>{stop();setModel(e.target.value)}}>
        {models.map(m=><option key={m.id} value={m.id}>{m.pattern}</option>)}
      </select>
      <div className="rounded-lg bg-zinc-900 p-5 space-y-4">
        <p className="text-xl text-amber-300">{call.text}</p>
        <p className="text-sm">{row.commentator}</p>
        <div className="flex gap-2 flex-wrap">{call.parts.map((p,i)=><div key={i} className="border border-zinc-700 rounded p-3 space-y-2">
          <button className={button} onClick={()=>void preview(i)}>▶ {p.speech}</button>
          <p className="font-mono text-zinc-400">{p.audio}</p>
          <label className="cursor-pointer text-amber-300">{files['narrator/'+p.audio]?'Substituir teste':'Testar arquivo'}
            <input type="file" accept="audio/*" className="sr-only" onChange={e=>{
              const f=e.target.files?.[0]; if(f){stop();setFiles({...files,['narrator/'+p.audio]:f})}
            }}/>
          </label>
        </div>)}</div>
        <button className={button} onClick={()=>void preview()}>▶ Ouvir montagem</button>
        {row.pattern && <button className={button} onClick={()=>void preview(undefined,true)}>Ouvir reserva gravada</button>}
        <button className={button} onClick={stop}>Parar</button>
        <p role="status" className="text-amber-300">{message}</p>
      </div>
      <p className="text-zinc-400">A prévia procura clipes locais. Arquivos de teste duram só até sair da aba. Nenhuma síntese online.</p>
    </> : <p>Crie um modelo em Roteiros para testar este grupo.</p>}
  </section>
}
