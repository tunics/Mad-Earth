import { piecesFor } from './fragments.ts';
import { direction } from './studioRules.ts';
import { validate, lines, pathOf, type Project, type Line } from './voiceManifest.ts';
import type { Book } from './studioProject';

export type Script={voice:string;text:string;style:string;speed:string;energy:string};
export type Item=Script & {line:Line;kind:string};
export type Review='Pendente'|'Revisada'|'Aprovada';
export const reviews:Review[]=['Pendente','Revisada','Aprovada'];
export type Entry={
  selected?:boolean; edit?:Partial<Script>; source?:string;
  phase?:'sending'|'raw'|'ready'; blob?:Blob; tokens?:string;
  request?:string; error?:string; raw?:Blob; order?:string[];
};
export type Batch={
  version:number; entries:Record<string,Entry>; marks:Record<string,{line:string;status:Review}>;
  available:number; individual?:boolean;
};
export const emptyBatch=():Batch=>({version:0,entries:{},marks:{},available:0});
export const takePath=(l:Line)=>l.speaker+'/'+(l.audio||'studio_'+l.id+'.wav');
export function reviewOf(batch:Batch,l:Line):Review {
  const mark=batch.marks[l.id];
  return mark?.line===JSON.stringify(l)?mark.status:'Pendente';
}
export function markReview(batch:Batch,l:Line,status:Review){
  return {...batch,marks:{...batch.marks,[l.id]:{line:JSON.stringify(l),status}}};
}
export function patchEntry(batch:Batch,key:string,patch:Entry):Batch{
  return {...batch,entries:{...batch.entries,[key]:{...batch.entries[key],...patch}}};
}
export function options(project:Project,profiles:Book){
  const map=new Map<string,Item>();
  function add(line:Line,kind:string,voice:string,text=line.text){
    const id=pathOf(line);
    if(!map.has(id))map.set(id,{line,kind,voice,text,speed:line.speed||'Natural',energy:line.energy||'Normal',
      style:direction({...line,energy:undefined,speed:undefined},profiles[line.speaker].style)+(kind==='Equipe'?' Pronuncie o nome em inglês, como anúncio de arena.':
        kind==='Título'?' Inclua o artigo, como apresentação de piloto.':
        kind==='Trecho'?' Leia só o fragmento, sem completar a frase.':'')});
  }
  for(const line of lines(project.catalog)){
    const profile=profiles[line.speaker];
    add(line.audio?line:{...line,audio:'studio_'+line.id+'.wav'},'Fala',profile.voice,line.reading||line.text);
    if(line.alternate)add({...line,audio:line.alternate},'Alternativa',profile.voice,line.reading||line.text);
    if(line.variant)for(const p of piecesFor(line.variant)){
      const kind=p.audio.startsWith('team_')?'Equipe':p.audio.startsWith('title_')?'Título':'Trecho';
      add({id:p.audio,speaker:'narrator',audio:p.audio,text:p.text},kind,profile.voice,p.speech);
    }
  }
  return map;
}
export function auditionItems(project:Project,book:Book){
  const map=options(project,book);
  for(const speaker of ['narrator','commentator'] as const){
    const audio='test_studio_'+speaker+'.wav';
    const text='Luz verde! Bilhões de espectadores ligados pra ver quem volta inteiro!';
    map.set(speaker+'/'+audio,{kind:'Teste',line:{id:'test_studio_'+speaker,speaker,text,audio},
      text,voice:book[speaker].voice,style:book[speaker].style,speed:'Natural',energy:'Normal'});
  }
  return map;
}
export const signature=(i:Item)=>JSON.stringify([i.line.id,i.line.text,i.text,i.kind,i.style,i.voice,i.speed,i.energy]);
export const stale=(item:Item|undefined,e?:Entry)=>!item||!!e?.source&&e.source!==signature(item);
export const styleOf=(i:Script)=>i.style.trim()+' Ritmo '+i.speed+'. Intensidade '+i.energy+'.';
export const invalid=(i:Script)=>!i.text.trim()||i.text.length>800||!i.style.trim()||i.style.length>740||styleOf(i).length>800||!['Fenrir','Algenib'].includes(i.voice);
export const defaultModel='gemini-3.8-flash-tts';
export const interval=12000;
export const defaultPause=750;
export type Pack={keys:string[];voice:string;style:string;text:string;kind:string;speaker:string;seconds:number};
const separator='\n<long pause>\n';
const pauseInstruction=' Separe as falas com um segundo de silêncio.';
export function plan(keys:string[],items:Map<string,Item>,batch:Batch,model:string){
  const groups=new Map<string,Pack>();
  const packs:Pack[]=[];
  for(const key of new Set(keys)){
    const entry=batch.entries[key], base=items.get(key);
    if(entry?.phase||!base||stale(base,entry))continue;
    const i={...base,...entry?.edit};
    if(invalid(i))throw Error('Confira os campos de '+key);
    const style=styleOf(i), text=i.text.trim(), speaker=i.line.speaker;
    const bucket=JSON.stringify([speaker,i.kind,i.voice,style]);
    const pack=groups.get(bucket);
    const seconds=Math.max(0.8,text.length/(i.speed==='Lento'?11:i.speed==='Ágil'?17:14));
    if(!batch.individual&&model===defaultModel&&pack&&pack.keys.length<6&&
      pack.text.length+separator.length+text.length<=800&&style.length+pauseInstruction.length<=800){
      pack.keys.push(key);
      pack.style=style+pauseInstruction;
      pack.text+=separator+text;
      pack.seconds+=1+seconds;
    }else{
      const next={keys:[key],voice:i.voice,style,text,kind:i.kind,speaker,seconds};
      groups.set(bucket,next);
      packs.push(next);
    }
  }
  return packs;
}
export function estimate(packs:Pack[],model:string,time=Date.now()){
  const input=packs.reduce((sum,p)=>sum+Math.ceil((p.text.length+p.style.length)/3),0);
  const seconds=packs.reduce((sum,p)=>sum+p.seconds,0);
  // Standard USD rates https://ai.google.dev/gemini-api/docs/pricing#gemini-3.8-flash-tts
  const factor=time<Date.UTC(2027,0,1)?1:2;
  return {seconds,wait:Math.max(0,packs.length-1)*interval/1000,
    usd:model===defaultModel?factor*(input*0.5+seconds*25*9)/1e6:undefined};
}

// The local voice endpoint normalizes every result to PCM16 mono at 24 kHz.
export async function separate(blob:Blob,count:number,pauseMs=defaultPause){
  const bytes=await blob.arrayBuffer();
  const h=new DataView(bytes);
  if(bytes.byteLength<48||h.getUint32(0)!==0x52494646||h.getUint32(8)!==0x57415645||
    h.getUint16(20,true)!==1||h.getUint16(22,true)!==1||h.getUint32(24,true)!==24000||
    h.getUint16(34,true)!==16||h.getUint32(36)!==0x64617461||h.getUint32(40,true)!==bytes.byteLength-44)
    throw Error('WAV incompatível. Baixe o original para conferir.');
  const pcm=new Int16Array(bytes,44);
  if(count===1)return [blob];
  const cuts:number[]=[];
  let quiet=0;
  for(let start=0;start<pcm.length;start+=240){
    const end=Math.min(pcm.length,start+240);
    let power=0;
    for(let j=start;j<end;j++)power+=pcm[j]*pcm[j];
    if(power/(end-start)<150**2){quiet+=end-start;continue}
    if(quiet>=pauseMs*24&&start>quiet)cuts.push(Math.round(start-quiet/2));
    quiet=0;
  }
  if(cuts.length!==count-1)throw Error('Esperava '+count+' trechos e encontrei '+(cuts.length+1)+'. Ajuste a pausa ou baixe o original.');
  let left=0;
  return [...cuts,pcm.length].map(right=>{
    let a=left,b=right;
    left=right;
    while(a<b&&Math.abs(pcm[a])<100)a++;
    while(b>a&&Math.abs(pcm[b-1])<100)b--;
    if(b-a<4800)throw Error('Trecho curto demais para um corte seguro.');
    const data=pcm.slice(Math.max(0,a-720),b+2400);
    const header=bytes.slice(0,44);
    const view=new DataView(header);
    view.setUint32(4,36+data.byteLength,true);
    view.setUint32(40,data.byteLength,true);
    return new Blob([header,data],{type:'audio/wav'});
  });
}


export function validateTakes(keys:string[],items:Map<string,Item>,batch:Batch){
  for(const key of keys){
    const base=items.get(key),entry=batch.entries[key];
    if(!base||stale(base,entry))throw Error('Revise a gravação · '+key);
    const item={...base,...entry?.edit};
    if(invalid(item))throw Error('Confira a leitura e a voz · '+key);
    if(item.kind==='Fala'||item.kind==='Alternativa'){
      const line={...item.line,responses:undefined,responseGroup:undefined};
      if(item.kind==='Fala'&&!line.reading)line.text=item.text.trim();
      validate({start:[line]});
    }
  }
}
