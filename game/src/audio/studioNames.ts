import { splitCall, type Entry, type Variant } from './fragments.ts';
import { lines, type Catalog, type Project } from './voiceManifest.ts';

export const identity=(e:Entry)=>JSON.stringify([e.kind,e.key,e.gender||'any']);
export const label=(e:Entry)=>e.kind==='team'?e.name:[e.article.toUpperCase(),e.name].filter(Boolean).join(' ');
export const clip=(e:Entry)=>splitCall('{'+e.kind+'}',e).parts[0];
export const file=(e:Entry)=>'narrator/'+clip(e).audio;
export function entriesOf(catalog:Catalog){
  const names=new Map<string,Entry>();
  for(const l of lines(catalog))for(const e of l.variant?.entries??[]){
    if(!names.has(identity(e)))names.set(identity(e),e);
  }
  return [...names.values()];
}
export function editName(catalog:Catalog,target:Entry,patch:Partial<Pick<Entry,'name'|'article'|'speech'|'en'>>){
  const next=structuredClone(catalog);
  for(const l of lines(next))for(const e of l.variant?.entries??[]){
    if(identity(e)===identity(target))Object.assign(e,patch);
    if(e.kind==='title'&&target.kind==='title'&&e.key===target.key&&patch.en!==undefined)e.en=patch.en;
  }
  return next;
}
export function changesOf(before:Variant|undefined,after:Variant|undefined){
  if(!after||!before)return after?'Nova montagem · '+after.pattern:'Montagem removida';
  const old=new Map(before.entries.map(e=>[identity(e),e]));
  const result=after.entries.flatMap(e=>{
    const prev=old.get(identity(e));
    if(!prev||JSON.stringify(prev)===JSON.stringify(e))return [];
    return [label(e)+' · '+[
      label(prev)!==label(e)?'antes '+label(prev):'',
      e.speech!==prev.speech?'leitura '+clip(e).speech:'',
      e.en!==prev.en?'EN '+e.en:''
    ].filter(Boolean).join(' · ')];
  });
  if(before.pattern!==after.pattern)result.unshift(before.pattern+' → '+after.pattern);
  if(before.gap!==after.gap)result.push('Pausa de '+after.gap+' ms');
  return result.join(' / ')||'Montagem alterada';
}
export function stateOf(project:Project,e:Entry,original:Entry|undefined,inventory?:Set<string>){
  if(!e.name.trim()||!e.speech.trim()||e.kind==='title'&&!e.en?.trim())return 'Incompleto';
  const key=file(e);
  if(project.files[key])return 'No rascunho';
  if(original&&file(original)!==key)return inventory?.has(key)?'Conferir':'Regravar';
  if(inventory&&!inventory.has(key))return 'Ausente';
  if(original&&original.name!==e.name)return 'Conferir';
  return inventory?'Gravado':'Sem verificação';
}

// Name fragments always use the WAV filename derived from the spoken form.
// Convert other encodings and sample rates before storing the imported take.
export function toWave(buffer:AudioBuffer){
  const frames=Math.round(buffer.duration*24000);
  if(!frames||buffer.duration>30)throw Error('Use um clipe de até 30 segundos.');
  const bytes=new ArrayBuffer(44+frames*2);
  const h=new DataView(bytes);
  const text=(at:number,s:string)=>[...s].forEach((c,i)=>h.setUint8(at+i,c.charCodeAt(0)));
  text(0,'RIFF');h.setUint32(4,bytes.byteLength-8,true);text(8,'WAVEfmt ');
  h.setUint32(16,16,true);h.setUint16(20,1,true);h.setUint16(22,1,true);
  h.setUint32(24,24000,true);h.setUint32(28,48000,true);h.setUint16(32,2,true);
  h.setUint16(34,16,true);text(36,'data');h.setUint32(40,frames*2,true);
  const channel=buffer.getChannelData(0);
  let peak=0;
  for(let i=0;i<frames;i++){
    const v=Math.round(Math.max(-1,Math.min(1,channel[i]))*32767);
    peak=Math.max(peak,Math.abs(v));h.setInt16(44+2*i,v,true);
  }
  if(peak<100)throw Error('A gravação parece silenciosa.');
  return new Blob([bytes],{type:'audio/wav'});
}
export async function convert(data:AudioBuffer){
  if(data.duration>30)throw Error('Use um clipe de até 30 segundos.');
  const ctx=new OfflineAudioContext(1,Math.ceil(data.duration*24000),24000);
  const src=ctx.createBufferSource();
  src.buffer=data;src.connect(ctx.destination);src.start();
  return toWave(await ctx.startRendering());
}
