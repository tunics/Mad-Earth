import {useReducer,useState} from 'react';
import {Play,RotateCcw,Upload} from 'lucide-react';
import {audioMixer} from '../../audio/audioMixer';
import {settings,configure,defaults,type Settings} from '../../audio/voicePlayer';
import type {Book,StudioRow} from '../../audio/studioProject';
import type {Speaker} from '../../audio/voiceManifest';
import type {Queue} from './useBatch';
import type {Transport,Take} from './Transport';
import './mix.css';

type Props={rows:StudioRow[];deck:Transport;queue:Queue;tests:boolean;prepare?:(keys:string[])=>void;book:Book};
const roles=['narrator','commentator'] as const;
const names={narrator:'Narrador',commentator:'Comentarista'};
const channels={narrator:['narrator','narratorRate','narratorRadio','narratorMetal'],commentator:['commentator','commentatorRate','commentatorRadio','commentatorMetal','robot']} as const;
const labels=['Volume','Participação','Rádio antigo','Metalizado','Eco robótico'];
type Knob=typeof channels[Speaker][number]|'engineCut'|'musicCut';

export function MixRoom({rows,deck,queue,tests,prepare,book}:Props){
  const [,draw]=useReducer(n=>n+1,0);
  const [selected,set]=useState<Partial<Record<Speaker,string>>>({});
  const [samples,store]=useState<Partial<Record<Speaker,Take>>>({});
  const [error,say]=useState('');
  const [dialog,pick]=useState('');
  const pairs=rows.filter(r=>r.line.audio&&r.next.some(l=>l.audio));
  const pair=pairs.find(r=>r.line.id===dialog)??pairs[0];
  function change(values:Partial<Settings>){
    configure(values);draw();
  }
  function slider(k:Knob,label:string){
    const value=Math.round(settings[k]*100);
    return <label key={k}><span>{label}<b>{value}%</b></span>
      <input type="range" aria-label={label+' '+k} min={0} max={100} value={value} onChange={e=>change({[k]:+e.target.value/100})}/>
    </label>;
  }
  async function sample(speaker:Speaker,blob:Blob,label:string){
    deck.stop();say('');
    try{
      const ctx=audioMixer.ensureContext();
      if(!ctx)throw Error();
      const preview=await ctx.decodeAudioData(await blob.arrayBuffer());
      const id='test_'+crypto.randomUUID();
      const take={line:{speaker,id,text:label,audio:id+'.wav'},label,preview};
      store(old=>({...old,[speaker]:take}));
      deck.play([take]);
    }catch{say('Não consegui abrir esta amostra. Confira o arquivo de áudio.')}
  }
  const override=deck.filters.bypass||deck.filters.radio>0||deck.filters.metal>0;
  return <div className="mx-room">
    <header className="ms-between"><div><div className="ms-kicker">Cabine de transmissão</div><h1>{tests?'Testes de voz':'Mixagem'}</h1></div>
      {!tests&&<button className="ms-btn" onClick={()=>{change({...defaults});deck.setFilters({radio:0,metal:0,bypass:false})}}><RotateCcw/> Restaurar padrões</button>}
    </header>
    <p>{tests?'Compare a voz da corrida com uma amostra local ou uma nova interpretação. Importações de teste duram até sair do Studio.':'Os ajustes são salvos neste navegador e valem na corrida. O volume do player controla apenas a monitoração.'}</p>
    {override&&<button className="ms-btn" onClick={()=>deck.setFilters({radio:0,metal:0,bypass:false})}>Desligar prévia de filtros e ouvir a mixagem</button>}
    {error&&<p role="alert">{error}</p>}
    <div className="mx-pair">{roles.map(s=>{
      const choices=rows.filter(r=>r.line.speaker===s&&r.line.audio);
      const line=(choices.find(r=>r.line.id===selected[s])??choices[0])?.line;
      const test=samples[s];
      const key=s+'/test_studio_'+s+'.wav';
      const entry=queue.batch.entries[key];
      const blob=entry?.blob;
      return <section key={s}>
        <div className="ms-between"><h2 className={s}>{names[s]}</h2><small>{book[s].voice}</small></div>
        <select aria-label={'Fala do '+names[s]} disabled={!line} value={line?.id??''} onChange={e=>set({...selected,[s]:e.target.value})}>
          {!line&&<option>Sem gravações neste idioma</option>}
          {choices.map(r=><option key={r.line.id} value={r.line.id}>{r.line.text}</option>)}
        </select>
        <div className="ms-actions">
          {line&&<button className="ms-btn" onClick={()=>deck.play([{line}])}><Play/> Ouvir atual</button>}
          {tests&&<label className="ms-btn ms-import"><Upload/> Importar teste<input className="sr-only" type="file" accept=".mp3,.ogg,.wav" onChange={e=>{
            const f=e.target.files?.[0];e.target.value='';if(f)void sample(s,f,f.name);
          }}/></label>}
        </div>
        {tests?<div className="mx-sample">
          {test&&<><p>{test.label}</p><div className="ms-actions">
            <button className="ms-btn" onClick={()=>deck.play([test])}>Ouvir teste</button>
            {line&&<button className="ms-primary" onClick={()=>deck.play([{line,label:'Atual'},test])}>Atual → teste</button>}
            <button className="ms-btn" onClick={()=>{deck.stop();store({...samples,[s]:undefined})}}>Remover</button>
          </div></>}
          {prepare&&<><p>Experimente texto, voz, ritmo e direção na fila. A cobrança exige confirmação.</p>
            <div className="ms-actions"><button className="ms-btn" onClick={()=>prepare([key])}>{entry?.phase?'Abrir teste na fila':'Preparar teste'}</button>
            {blob&&<button className="ms-primary" onClick={()=>void sample(s,blob,entry.edit?.text||'Teste gerado')}>Carregar tomada</button>}</div></>}
        </div>:<>{channels[s].map((k,i)=>slider(k,labels[i]))}
          <p>{s==='narrator'?'Participação controla as chamadas opcionais. Largada, bandeirada e outros marcos continuam ativos.':'Participação controla respostas e comentários espontâneos. A prioridade da corrida continua valendo.'}</p></>}
      </section>;
    })}</div>
    <section>
      <h2>Ouvir em sequência</h2>
      {pair&&<><select value={pair.line.id} aria-label="Diálogo da corrida" onChange={e=>pick(e.target.value)}>{pairs.map(r=><option key={r.line.id} value={r.line.id}>{r.line.text}</option>)}</select>
        <div className="ms-actions"><button className="ms-primary" onClick={()=>deck.play([{line:pair.line},{line:pair.next.find(l=>l.audio)!}])}><Play/> Diálogo da corrida</button>
        {tests&&samples.narrator&&samples.commentator&&<button className="ms-btn" onClick={()=>deck.play([samples.narrator!,samples.commentator!])}>Dupla em teste</button>}</div></>}
      {!tests&&<>
        <div className="mx-pair">{slider('musicCut','Redução da música')}{slider('engineCut','Redução dos motores')}</div>
        <div className="ms-actions">
          <label>Frequência geral <select value={settings.frequency} onChange={e=>change({frequency:+e.target.value})}>{['Baixa','Normal','Alta'].map((v,i)=><option key={v} value={i}>{v}</option>)}</select></label>
          <label><input type="checkbox" checked={settings.enabled} onChange={e=>change({enabled:e.target.checked})}/> Cabine ativa</label>
          <label><input type="checkbox" checked={settings.captions} onChange={e=>change({captions:e.target.checked})}/> Legendas</label>
        </div>
      </>}
    </section>
  </div>;
}
