import {DynamicEditor} from './DynamicEditor';
import {takePath,reviews,type Review} from '../../audio/studioBatch';
import { useRef, useState } from 'react';
import { AudioLines, ChevronLeft, FileAudio, Play, Plus, Trash2, X } from 'lucide-react';
import { cueLimit, events, lines, pathOf, replies, type Conditions, type Cue, type Line, type Project } from '../../audio/voiceManifest';
import { direction, involved } from '../../audio/studioRules';
import type { Book, StudioRow } from '../../audio/studioProject';
import { audioMixer } from '../../audio/audioMixer';
import { roleName, type Transport } from './Transport';

const rules:Record<keyof Conditions,string>={
  position:'Posição igual a',lap:'Volta igual a',hpBelow:'Vida abaixo de (%)',killsAbove:'Eliminações acima de',
  weapon:'Arma da eliminação',cashBelow:'Dinheiro abaixo de',isPlayerTeam:'Equipe do jogador',
  isChampion:'É campeão',isFamous:'É famoso',team:'Equipe (ID)',driver:'Piloto (ID)',track:'Pista (ID)',personality:'Personalidade (ID)',
};
const flags=['isPlayerTeam','isChampion','isFamous'];
const numbers=['position','lap','hpBelow','killsAbove','cashBelow'];
const weaponOptions=[['missile','Míssil'],['mine','Mina'],['gun','Metralhadora']];
type Key=keyof Conditions;
function RuleFields({values,set}:{values:Conditions;set:(c:Conditions)=>void}){
  function change(key:Key,value?:string|number|boolean){
    const next={...values,[key]:value};
    if(value===undefined)delete next[key];
    set(next);
  }
  return <>
    <p>Todas as condições precisam valer na hora da chamada. Para indicar a última volta, digite “final”.</p>
    {(Object.keys(values) as Key[]).map(key=>{
      const v=values[key],bool=flags.includes(key),numeric=numbers.includes(key);
      return <div className="ms-rule" key={key}><label>{rules[key]}
        {bool||key==='weapon'?<select value={String(v)} onChange={e=>change(key,bool?e.target.value==='true':e.target.value)}>
          {(bool?[['true','Sim'],['false','Não']]:weaponOptions).map(([id,name])=><option key={id} value={id}>{name}</option>)}
        </select>:<input type={numeric&&key!=='lap'?'number':'text'} placeholder={key==='lap'?'Número ou final':'Valor'}
          value={key==='hpBelow'?Math.round(Number(v)*100):String(v??'')}
          onChange={e=>{const text=e.target.value;change(key,key==='lap'&&!/^\d+$/.test(text)?text:numeric?Number(text)/(key==='hpBelow'?100:1):text)}}/>}
      </label><button title="Remover condição" onClick={()=>change(key)}><X/></button></div>
    })}
    <select aria-label="Adicionar condição" value="" onChange={e=>{
      const k=e.target.value as Key;
      if(k)change(k,flags.includes(k)?true:k==='weapon'?'missile':k==='hpBelow'?0.2:numbers.includes(k)?1:'');
    }}><option value="">+ Adicionar condição</option>
      {(Object.keys(rules) as Key[]).filter(k=>!(k in values)).map(k=><option key={k} value={k}>{rules[k]}</option>)}
    </select>
  </>
}

type Props={
  dynamic?:boolean; inventory?:string[]; batch?:import('../../audio/studioBatch').Batch;
  project:Project; row:StudioRow; names:Record<Cue,string>; deck:Transport; book:Book;
  save:(p:Project)=>void; select:(id:string)=>void; prepare?:(keys:string[])=>void;
  review:Review;mark:(status:Review)=>void;
  enqueue:(key:string)=>void; queued:boolean; reserved:boolean; close:()=>void; original?:Line; generation:boolean;
};

export const newId=()=> 'line_'+crypto.randomUUID().replaceAll('-','');


export function LineEditor({dynamic,inventory,batch,row,project,deck,names,save,close,select,original,book,prepare,enqueue,queued,reserved,generation,review,mark}:Props){
  const {line:l,cue,index,prev,next}=row;
  const {catalog:cat,files}=project;
  const [notice,say]=useState('');
  const [candidate,compare]=useState<{line:Line;blob:Blob;buffer:AudioBuffer}>();
  const [loading,load]=useState(false);
  const deletion=useRef<HTMLDialogElement>(null);
  const group=cat[cue]!;
  const limit=cueLimit(cue);
  const locked=!!(prev.length||next.length||l.responseGroup);
  const profile=book[l.speaker];
  const opposite=l.speaker==='commentator'?'narrator':'commentator';
  const style=direction(l,profile.style);
  function patch(p:Partial<Line>,assets=files){
    save({...project,files:assets,catalog:{...cat,[cue]:group.map((old,i)=>i===index?{...old,...p}:old)}});
  }
  function move(k:Cue){
    if(locked||k===cue)return;
    save({...project,catalog:{...cat,[cue]:group.filter(a=>a!==l),[k]:[...cat[k]??[],l]}});
  }
  function addReply(){
    const child:Line={id:newId(),speaker:opposite,text:''};
    const updated=group.map(a=>a===l?{...l,responses:[...l.responses??[],child.id]}:a);
    save({...project,catalog:{...cat,[cue]:[...updated,child]}});
    select(child.id);
  }
  function leaveEditor(){
    if(!original&&!l.variant&&!l.text.trim()&&!l.audio&&!next.length&&!l.direction&&!l.reading&&!l.emotion&&!l.conditions&&!l.weight&&!l.maxPlays){
      if(confirm('Descartar esta fala vazia e remover o vínculo dela?'))discardBlank();
      return;
    }
    close();
  }
  function discardBlank(){
    if(original||l.variant||l.text.trim()||l.audio||next.length)return;
    const catalog={...cat,[cue]:group.filter(a=>a!==l).map(a=>{
      if(!a.responses?.includes(l.id))return a;
      const responses=a.responses.filter(id=>id!==l.id);
      return {...a,responses:responses.length?responses:undefined};
    })};
    if(!catalog[cue]?.length)delete catalog[cue];
    save({...project,catalog});close();
  }
  function remove(){
    const remaining=group.filter(a=>a!==l);
    if(prev.length||remaining.length===0&&lines(cat).length===1)return;
    const catalog={...cat,[cue]:remaining};
    if(!remaining.length)delete catalog[cue];
    save({...project,catalog});close();
  }
  async function importTake(file:File){
    const ext=file.name.split('.').pop()?.toLowerCase();
    if(!ext||!['mp3','ogg','wav'].includes(ext))return say('Escolha um MP3, OGG ou WAV.');
    deck.stop();compare(undefined);load(true);
    try{
      const ctx=audioMixer.ensureContext();
      if(!ctx)throw Error();
      const data=await ctx.decodeAudioData(await file.arrayBuffer());
      if(!data.duration)throw Error();
      const audio='studio_'+crypto.randomUUID()+'.'+ext;
      compare({line:{...l,audio,alternate:undefined},blob:file,buffer:data});say('');
    }catch{say('Não consegui decodificar a gravação. Confira o arquivo.')}
    finally{load(false)}
  }
  const current=l.audio?[{line:l,label:'Atual'}]:[];
  const preview=candidate?{line:candidate.line,preview:candidate.buffer,label:'Nova importação'}:undefined;
  const canGenerate=generation&&!!l.text.trim()&&style.length<=740;
  const loop=(a:Line):boolean=>{
    const visited=new Set<Line>();
    function reaches(b:Line):boolean{
      if(b===l)return true;
      if(visited.has(b))return false;
      visited.add(b);
      return replies(cat,b).some(reaches);
    }
    return reaches(a);
  };
  return <aside className="ms-editor" aria-label="Editor de fala">
    <div className="ms-between ms-edit-top">
      <button title="Voltar às falas" onClick={leaveEditor}><ChevronLeft/> Falas</button>
      <b>{original?'Editar fala':'Nova fala'}</b>
      <button title="Fechar editor" onClick={leaveEditor}><X/></button>
    </div>
    <div className="ms-scroll">
      <div className="ms-kicker">Transmissão de corrida</div>
      <div className="ms-fields">
        <label>Acontecimento<select disabled={locked||!!candidate||loading} value={cue} onChange={e=>move(e.target.value as Cue)}>
          {events.map(k=><option key={k} value={k}>{names[k]}</option>)}
        </select></label>
        <label>Personagem<select disabled={locked||!!l.audio||!!candidate||loading||!!l.variant} value={l.speaker} onChange={e=>patch({speaker:e.target.value as Line['speaker']})}>
          <option value="narrator">Narrador</option><option value="commentator">Comentarista</option>
        </select></label>
      </div>
      {locked?<p>Desvincule o diálogo para trocar o acontecimento ou o personagem.</p>:l.audio&&<p>O personagem está vinculado à gravação.</p>}
      {dynamic&&l.speaker==='narrator'&&(cue!=='end'||l.variant)&&<DynamicEditor line={l} project={project} deck={deck} patch={patch}
        batch={batch} inventory={inventory} prepare={generation?prepare:undefined}/>}
      {cue==="end"&&l.variant&&<p className="ms-warning">Este evento não identifica um piloto. A corrida usará a reserva.</p>}
      <label>{l.variant?'Legenda de reserva':'Legenda'}<textarea rows={3} maxLength={800} placeholder="Escreva a fala…" value={l.text} onChange={e=>patch({text:e.target.value})}/></label>
      {row.suggestion&&<button className="ms-btn" title={row.suggestion} onClick={()=>patch({text:row.suggestion})}>Usar sugestão de Roteiros</button>}
      {original&&l.text!==original.text&&original.audio===l.audio&&l.audio&&<p className="ms-warning">A legenda mudou. Confira se a gravação ainda corresponde ao texto.</p>}

      <section>
        <div className="ms-between"><b><AudioLines/> {l.variant?"Gravação de reserva":"Gravação"}</b><span className={l.speaker}>{profile.voice}</span></div>
        <div className="ms-actions">
          {l.audio&&<button className="ms-btn" onClick={()=>deck.play(current)}><Play/> Atual</button>}
          {l.alternate&&<button className="ms-btn" onClick={()=>deck.play([{line:l,alt:true}])}>Alternativa</button>}
          <label className="ms-btn ms-import"><FileAudio/> {loading?'Lendo…':'Importar'}
            <input type="file" aria-label="Importar áudio" disabled={loading} accept=".wav,.mp3,.ogg" className="sr-only" onChange={e=>{
              const f=e.target.files?.[0];e.target.value='';if(f)void importTake(f);
            }}/></label>
        </div>
        <p>{l.audio??'Só legenda · importe ou gere uma gravação.'}</p>
        {candidate&&preview&&<div className="ms-candidate">
          <b>Comparar importação</b>
          <div className="ms-actions">
            <button className="ms-btn" onClick={()=>deck.play([preview])}><Play/> Ouvir nova</button>
            {l.audio&&<button className="ms-btn" onClick={()=>deck.play([...current,preview])}><Play/> Atual → nova</button>}
            <button className="ms-primary" onClick={()=>{patch({audio:candidate.line.audio,alternate:undefined},{...files,[pathOf(candidate.line)]:candidate.blob});compare(undefined)}}>Usar nova</button>
            <button onClick={()=>{deck.stop();compare(undefined)}}>Descartar</button>
          </div>
          {l.alternate&&<p>A gravação nova substitui a principal e desvincula a alternativa.</p>}
        </div>}
        {notice&&<p role="alert">{notice}</p>}
        {generation&&<div className="ms-actions">
          <button className="ms-btn" disabled={!canGenerate||!!candidate} onClick={()=>prepare?.([takePath(l)])}>Abrir na fila</button>
          <button className="ms-btn" aria-pressed={queued} disabled={reserved||!canGenerate||!!candidate} onClick={()=>enqueue(takePath(l))}>{reserved?'Já na fila':queued?'Remover do lote':'+ Lote'}</button>
        </div>}
        {generation&&<p>A cobrança ocorre ao confirmar a geração no Gemini.</p>}
      </section>
      <details>
        <summary>Interpretação e pronúncia</summary>
        <label>Leitura personalizada<textarea rows={2} placeholder={l.text||'Por padrão, usa a legenda'} value={l.reading??''} maxLength={400} onChange={e=>patch({reading:e.target.value||undefined})}/></label>
        <p>A emoção orienta a próxima geração. Gravações existentes mantêm a interpretação original.</p>
        <label>Emoção<input placeholder="Ex. ironia contida" value={l.emotion??''} maxLength={70} onChange={e=>patch({emotion:e.target.value||undefined})}/></label>
        <div className="ms-fields">{([['speed','Ritmo',['Natural','Lento','Ágil']],['energy','Energia',['Normal','Baixa','Alta']]] as const).map(([key,title,opts])=>
          <label key={key}>{title}<select value={l[key]??opts[0]} onChange={e=>patch({[key]:e.target.value})}>{opts.map(o=><option key={o}>{o}</option>)}</select></label>)}</div>
        <label>Direção adicional<textarea rows={2} value={l.direction??''} maxLength={400} onChange={e=>patch({direction:e.target.value||undefined})}/></label>
        <p>{style}</p>{style.length>740&&<p role="alert">Encurte a direção para poder gerar.</p>}
      </details>
      <details open={locked||undefined}>
        <summary>Diálogo · {prev.length+next.length} vínculos</summary>
        {prev.map(parent=><button className="ms-link" key={parent.id} onClick={()=>select(parent.id)}>Responde a · {parent.text||parent.id}</button>)}
        {next.map(r=><button className="ms-link" key={r.id} onClick={()=>select(r.id)}>↳ {r.text||'Escrever resposta'}</button>)}
        {l.responseGroup?<button className="ms-btn" onClick={()=>patch({responseGroup:undefined})}>Desvincular grupo · {names[l.responseGroup]}</button>:<>
          <p>Respostas do mesmo acontecimento. Selecione mais de uma para criar alternativas.</p>
          {group.filter(a=>a.speaker!==l.speaker).map(a=>{
            const checked=next.includes(a);
            return <label className="ms-choice" key={a.id}><input type="checkbox" disabled={!checked&&loop(a)} checked={checked}
              onChange={()=>patch({responses:checked?l.responses?.filter(id=>id!==a.id):[...l.responses??[],a.id]})}/>{a.text||a.id}</label>
          })}
          <button className="ms-btn" disabled={!l.text.trim()} onClick={addReply}><Plus/> Criar resposta</button>
          {next.length===0&&<label>Ou usar grupo de respostas<select value="" onChange={e=>{if(e.target.value)patch({responseGroup:e.target.value as Cue,responses:undefined})}}>
            <option value="">Individual</option>
            {events.filter(k=>cat[k]?.some(a=>a.speaker===opposite)&&!cat[k]?.some(a=>a.speaker===opposite&&loop(a))).map(k=><option key={k} value={k}>{names[k]}</option>)}
          </select></label>}
        </>}
      </details>
      <details>
        <summary>Frequência e volume</summary>
        <div className="ms-fields">
          <label>Peso relativo<input type="number" min={0} max={100} step={0.25} value={l.weight??1} onChange={e=>patch({weight:+e.target.value})}/></label>
          <label>Volume (%)<input type="number" min={0} max={200} value={Math.round((l.volume??1)*100)} onChange={e=>patch({volume:+e.target.value/100})}/></label>
        </div>
        <p>Peso 2 dá o dobro da chance do peso 1 entre falas elegíveis. Peso 0 desativa a fala.</p>
        <div className="ms-fields">
          <label>Máximo por corrida<input type="number" min={1} max={20} value={l.maxPlays??1} onChange={e=>patch({maxPlays:+e.target.value})}/></label>
          <label>Intervalo (s)<input type="number" min={0} max={3600} disabled={(l.maxPlays??1)<=1} value={l.cooldown??18} onChange={e=>patch({cooldown:+e.target.value})}/></label>
        </div>
        <p>O intervalo vale entre repetições. A cabine chama “{names[cue]}” até {limit} {limit===1?'vez':'vezes'} por corrida. Outros eventos podem ter prioridade.</p>
      </details>
      <details><summary>Condições · {Object.keys(l.conditions??{}).length}</summary><RuleFields values={l.conditions??{}} set={conditions=>patch({conditions})}/></details>
      <details><summary>Arquivo e identificação</summary>
        <p>ID · {l.id}</p>
        {l.audio&&!l.variant&&<button className="ms-btn" onClick={()=>patch({audio:undefined,alternate:undefined})}>Desvincular gravações</button>}
        <p>Excluir remove a fala do catálogo. Os arquivos de áudio ficam preservados.</p>
        {involved(cat,l).length>0&&<p>Remova os vínculos de entrada antes de excluir.</p>}
        <button className="ms-btn text-red-300" disabled={!!prev.length||lines(cat).length===1} onClick={()=>deletion.current?.showModal()}><Trash2/> Excluir fala</button>
      </details>
      <dialog className="ms-restore" ref={deletion}>
        <h2>Excluir fala do rascunho?</h2><p>{roleName(l)} · {l.text||l.id}</p>
        {next.length>0&&<p>As respostas continuam no catálogo e podem passar a iniciar conversas.</p>}
        <div className="ms-actions"><button className="ms-btn" onClick={()=>deletion.current?.close()}>Cancelar</button><button className="ms-primary" onClick={remove}>Excluir fala</button></div>
      </dialog>
    </div>
    <div className="ms-between ms-edit-bottom">
      <select aria-label="Revisão da fala" value={review} disabled={!l.text.trim()} onChange={e=>mark(e.target.value as Review)}>
        {reviews.map(r=><option key={r}>{r}</option>)}
      </select>
      {!original&&!l.variant&&!l.text.trim()&&!l.audio&&!next.length
        ?<button className="ms-btn" onClick={discardBlank}>Descartar fala vazia</button>
        :<button className="ms-primary" disabled={!l.text.trim()} onClick={close}>Concluir</button>}
    </div>
  </aside>
}
