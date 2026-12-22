import {useState} from 'react';
import {Play,Upload} from 'lucide-react';
import {fields,patternOf,previewCall,variantFor} from '../../audio/studioDynamics';
import {label,convert,entriesOf} from '../../audio/studioNames';
import {audioMixer} from '../../audio/audioMixer';
import {lines,type Line,type Project} from '../../audio/voiceManifest';
import type {Batch} from '../../audio/studioBatch';
import type {Transport} from './Transport';

type Props={
  line:Line; project:Project; deck:Transport; inventory?:string[]; batch?:Batch;
  patch:(p:Partial<Line>,files?:Project['files'])=>void; prepare?:(keys:string[])=>void;
};
export function DynamicEditor({line,project,deck,inventory,batch,patch,prepare}:Props){
  const [sample,pick]=useState(0);
  const [candidate,setCandidate]=useState<{key:string;blob:Blob}>();
  const [message,say]=useState('');
  const v=line.variant;
  const {kind,left,right}=fields(v?.pattern??'{team}');
  const names=entriesOf(project.catalog);
  function change(next:string){
    if(v&&!lines(project.catalog).some(l=>l.id!==line.id&&l.variant?.pattern.includes('{'+kind+'}'))){
      say('A Biblioteca depende desta última montagem. Crie outra do mesmo tipo antes de mudar esta.');return;
    }
    if(v&&!next&&!confirm('Remover a montagem e manter a fala de reserva?'))return;
    patch({variant:next?variantFor(project.catalog,next,v):undefined});
    pick(0);say('');setCandidate(undefined);
  }
  const mode=<label>Formato da fala<select value={v?kind:''} onChange={e=>change(e.target.value)}>
    <option value="">Fala simples</option>
    <option value="title" disabled={!names.some(e=>e.kind==='title')}>Dinâmica · título do piloto</option>
    <option value="team" disabled={!names.some(e=>e.kind==='team')}>Dinâmica · equipe</option>
  </select></label>;
  if(!v)return mode;
  const {clips,missing,parts,text}=previewCall(project,v,sample,inventory);
  const pending=missing.filter(k=>!batch?.entries[k]?.phase);
  const files:Record<string,Blob>=candidate?{[candidate.key]:candidate.blob}:{};
  function listen(sequence=parts,caption=text){
    deck.play([{line:{...line,id:'lab-'+crypto.randomUUID(),text:caption},assembly:{parts:sequence,gap:v!.gap,files}}]);
  }
  async function read(key:string,file:File){
    say('Convertendo…');setCandidate(undefined);
    try{
      const ctx=audioMixer.ensureContext();
      if(!ctx)throw Error();
      const blob=await convert(await ctx.decodeAudioData(await file.arrayBuffer()));
      setCandidate({key,blob});say('');
    }catch{say('Não consegui abrir esse áudio. Confira o arquivo.')}
  }
  function edit(a:string,b:string){
    if(/[{}]/.test(a+b)){say('O nome já entra entre os dois campos. Use apenas texto.');return}
    setCandidate(undefined);say('');patch({variant:{...v!,pattern:patternOf(a,kind,b)}});
  }
  return <>{mode}<section className="ms-dynamic">
    <label>Antes do nome<input maxLength={350} value={left} onBlur={()=>{if(left!==left.trim())edit(left.trim(),right)}} placeholder={kind==='team'?'A equipe':'Olha só!'} onChange={e=>edit(e.target.value,right)}/></label>
    <label>{kind==='team'?'Equipe':'Título com artigo'} · exemplo para ouvir
      <select value={sample} onChange={e=>pick(Number(e.target.value))}>
        {v.entries.map((e,i)=><option key={i} value={i}>{label(e)}</option>)}
      </select>
    </label>
    <label>Depois do nome<input maxLength={350} value={right} onBlur={()=>{if(right!==right.trim())edit(left,right.trim())}} placeholder="vence a corrida!" onChange={e=>edit(left,e.target.value)}/></label>
    <p>Na corrida, o jogo escolhe o nome. {kind==='title'&&'O título já inclui o artigo quando necessário.'}</p>
    <b>{text}</b>
    {kind==="title"&&/\b[oa]$/i.test(left.trim())&&<p className="ms-warning">Confira o artigo antes do título para evitar repetição.</p>}
    <label>Pausa entre trechos · {v.gap} ms<input type="range" min="0" max="500" step="5" value={v.gap}
      onChange={e=>patch({variant:{...v,gap:Number(e.target.value)}})}/></label>
    <button className="ms-primary" disabled={clips.some(c=>c.state==='Ausente'&&!files[c.key])} onClick={()=>listen()}><Play/> Ouvir montagem</button>
    {clips.map(({key,part,state,fragment},i)=>{
      const active=candidate?.key===key;
      const job=batch?.entries[key];
      return <div className="ms-fragment" key={i}>
        <div>{part.text}<p>{active?'Importado · prévia':state}{job?.phase?' · em produção ou revisão':job?.selected?' · na fila':''}</p></div>
        <div className="ms-actions">
          <button className="ms-btn" disabled={state==='Ausente'&&!active} onClick={()=>listen([part],part.text)}><Play/> Ouvir</button>
          {!fragment?<small>Editar na Biblioteca</small>:active?<><button className="ms-btn" onClick={()=>{
            patch({},{...project.files,...files});setCandidate(undefined);
          }}>Usar no rascunho</button><button onClick={()=>setCandidate(undefined)}>Descartar</button></>:<>
            {!job?.phase&&<label className="ms-btn ms-import"><Upload/> Importar<input type="file" hidden accept="audio/*" onChange={e=>{
              const f=e.target.files?.[0];if(f)void read(key,f);e.target.value='';
            }}/></label>}
            {prepare&&!job?.phase&&<button className="ms-btn" onClick={()=>prepare([key])}>{state==='Ausente'?'Preparar':'Regravar'}</button>}
          </>}
        </div>
      </div>
    })}
    {prepare&&pending.length>0&&!candidate&&<button className="ms-primary" onClick={()=>prepare(pending)}>Preparar trechos ausentes ({pending.length})</button>}
    <p>Trechos iguais usam a mesma gravação. Substituir um áudio altera todas as falas que o usam.</p>
    {message&&<p role="alert">{message}</p>}
  </section>
  <p className={!line.audio?'ms-warning':''}>Sem nome disponível, o jogo usa a reserva. {!line.audio&&'Grave a reserva antes de publicar.'}</p></>;
}

