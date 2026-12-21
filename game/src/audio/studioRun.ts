import { interval, patchEntry, separate, signature, type Batch, type Entry, type Item, type Pack } from './studioBatch.ts';

export type Change=(batch:Batch)=>Batch;
export type Commit=(change:Change)=>Promise<void>;
function updateGroup(batch:Batch,keys:string[],fields:(key:string,index:number)=>Entry){
  return keys.reduce((b,k,i)=>patchEntry(b,k,fields(k,i)),batch);
}
export async function splitSaved(entry:Entry,commit:Commit,pause?:number){
  const {raw,order,request}=entry;
  if(!raw||!order)throw Error('Original ausente.');
  const parts=await separate(raw,order.length,pause);
  await commit(batch=>{
    if(!order.every(key=>batch.entries[key]?.request===request&&(batch.entries[key].phase==='raw'||batch.entries[key].phase==='ready')))
      throw Error('O lote já foi alterado.');
    return updateGroup(batch,order,(_,i)=>({phase:'ready',blob:parts[i],raw:order.length>1?raw:undefined,order:order.length>1?order:undefined,error:undefined}));
  });
}
type Runner={
  packs:Pack[];items:Map<string,Item>;model:string;available:number;
  commit:Commit;cancelled:()=>boolean;progress:(s:string)=>void;
  onStart?:(key:string)=>void;request?:typeof fetch;now?:()=>number;sleep?:(ms:number)=>Promise<void>;
};
export async function runQueue({packs,items,model,available,commit,cancelled,progress,onStart,
  request=fetch,now=Date.now,sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms))}:Runner){
  let done=0;
  for(const pack of packs){
    while(now()<available&&!cancelled()){
      progress('Próximo pedido em '+Math.ceil((available-now())/1000)+' s · '+done+' de '+packs.length+' concluídos');
      await sleep(250);
    }
    if(cancelled())break;
    const {keys,voice,style,text}=pack;
    const id=crypto.randomUUID();
    onStart?.(keys[0]);
    available=now()+interval;
    // Reserve before dispatch. An ambiguous outcome must never be retried on reload.
    await commit(batch=>{
      if(keys.some(k=>batch.entries[k]?.phase))throw Error('Pedido já registrado.');
      return updateGroup({...batch,available},keys,k=>({
        source:signature(items.get(k)!),phase:'sending',request:id,error:undefined,selected:true
      }));
    });
    if(cancelled()){
      await commit(batch=>updateGroup(batch,keys,()=>({phase:undefined,request:undefined})));
      break;
    }
    progress('Gerando '+(done+1)+' de '+packs.length+' · '+voice+' · '+keys.length+' item(ns)');
    let res:Response;
    try{
      available=now()+interval;
      res=await request('/__voice/take',{method:'POST',headers:{'Content-Type':'application/json','X-Voice-Lab':'take'},
        body:JSON.stringify({voice,style,text,model}),redirect:'error',signal:AbortSignal.timeout(100000)});
    }catch{
      throw Error('Sem confirmação do Google. Confira o uso antes de liberar o pedido novamente.');
    }
    if(!res.ok){
      const error=(await res.text()).slice(0,180)||'HTTP '+res.status;
      if([400,403,413,429,503].includes(res.status)&&res.headers.get('X-Voice-Rejected')==='1'){
        const wait=Number(res.headers.get('Retry-After'))||12;
        await commit(batch=>updateGroup({...batch,available:Math.max(available,now()+wait*1000)},keys,()=>({phase:undefined,error})));
      }
      throw Error(error);
    }
    if(!res.headers.get('content-type')?.includes('audio/wav'))throw Error('Resposta inesperada. Verifique o consumo antes de repetir.');
    const raw=await res.blob();
    const entry:Entry={phase:'raw',raw,order:keys,request:id,tokens:res.headers.get('X-Voice-Tokens')||undefined};
    await commit(batch=>updateGroup({...batch,available},keys,()=>entry));
    progress('Recortando e conferindo '+keys.length+' item(ns)…');
    await splitSaved(entry,commit);
    done++;
  }
  return done;
}

