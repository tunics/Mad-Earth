// node --experimental-strip-types scripts/test-studio-batch.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {wave} from './voice-wave.mjs';
import {defaultModel as model,emptyBatch,markReview,reviewOf,options,plan,estimate,separate,patchEntry,signature} from '../src/audio/studioBatch.ts';
import {runQueue,splitSaved} from '../src/audio/studioRun.ts';

const load=file=>JSON.parse(fs.readFileSync(new URL(file,import.meta.url),'utf8'));
const project={catalog:load('../public/audio/voice/pt-BR/broadcast.json'),files:{}};
const originals=options(project,load('../src/audio/cabin.json'));
const {validateTakes}=await import('../src/audio/studioBatch.ts');
const {checkStudio}=await import('../src/audio/studioRules.ts');
const draft=structuredClone(project);
const blank={id:'line_f18f3ee35fe0447a96efa064a0be2389',speaker:'commentator',text:''};
draft.catalog.start.push(blank);
draft.catalog.start[0].responses.push(blank.id);
assert.throws(()=>checkStudio(draft.catalog),/Personagem ou texto · line_f18f/);
const draftItems=options(draft,load('../src/audio/cabin.json'));
validateTakes([...originals.keys()],draftItems,emptyBatch());
const emptyKey='commentator/studio_'+blank.id+'.wav';
assert.throws(()=>validateTakes([emptyKey],draftItems,emptyBatch()));
assert.throws(()=>checkStudio(draft.catalog));
console.log('OK · rascunho vazio isolado da geração, publicação bloqueada');
const suite=plan([...originals.keys()],originals,emptyBatch(),model);
assert.equal(suite.flatMap(p=>p.keys).length,originals.size);
assert.ok(suite.length<originals.size);
for(const p of suite){
  assert.ok(p.keys.length<=6&&p.text.length<=800&&p.style.length<=800);
  const kinds=new Set(p.keys.map(k=>{
    const i=originals.get(k);
    return JSON.stringify([i.line.speaker,i.kind,i.voice,i.style,i.speed,i.energy]);
  }));
  assert.equal(kinds.size,1);
}
console.log(originals.size,'itens do catálogo em',suite.length,'pedidos simulados');
const sample=originals.values().next().value;
const items=new Map(['a','b','c'].map(k=>[k,{...sample,text:k,speed:k==='c'?'Lento':'Natural'}]));
const keys=[...items.keys()];
let state=emptyBatch(),clock=1000,calls=0;
const commit=async change=>{state=structuredClone(change(state))};
const planAll=()=>plan(keys,items,state,model);
const packs=planAll();
assert.deepEqual(packs.map(p=>p.keys),[['a','b'],['c']]);
assert.match(packs[0].text,/a\n<long pause>\nb/);
assert.equal(plan(keys,items,{...state,individual:true},model).length,3);
assert.equal(plan(keys,items,state,'outro').length,3);
assert.ok(estimate(packs,model).usd>0);
assert.equal(estimate(packs,'outro').usd,undefined);
assert.equal(estimate(packs,model).wait,12);
const mark=markReview(state,sample.line,'Revisada');
assert.equal(reviewOf(mark,sample.line),'Revisada');
assert.equal(reviewOf(mark,{...sample.line,text:'Mudou'}),'Pendente');
assert.equal(plan(keys,items,patchEntry(state,'a',{source:signature(items.get('b'))}),model).flatMap(p=>p.keys).includes('a'),false);

const tone=()=>Buffer.alloc(24000,35);
const pair=ms=>new Blob([wave(Buffer.concat([tone(),Buffer.alloc(ms*48),tone()]))],{type:'audio/wav'});
const one=new Blob([wave(tone())],{type:'audio/wav'});
const response=blob=>new Response(blob,{headers:{'X-Voice-Tokens':'55'}});
const real=[...originals.keys()].filter(k=>k.endsWith('.wav')).slice(0,2).map(k=>fs.readFileSync(new URL('../public/audio/voice/pt-BR/'+k,import.meta.url)).subarray(44));
const audio=new Blob([wave(Buffer.concat([real[0],Buffer.alloc(48000),real[1]]))]);
const clips=await separate(audio,2);
for(const [n,clip] of clips.entries()){
  const data=Buffer.from(await clip.arrayBuffer());
  assert.equal(data.readUInt32LE(40),data.length-44);
  assert.ok(Math.abs(data.length-real[n].length)<12000);
}
// Reconstruct complete batches from the current local recordings with known
// boundaries. Long dramatic pauses must be recoverable without a paid retry.
let automatic=0,recovered=0;
for(const pack of suite){
  if(!pack.keys.every(k=>k.endsWith('.wav')))continue;
  const sources=pack.keys.map(k=>fs.readFileSync(new URL('../public/audio/voice/pt-BR/'+k,import.meta.url)).subarray(44));
  const stitched=new Blob([wave(Buffer.concat(sources.flatMap(p=>[p,Buffer.alloc(48000)])))]);
  let result;
  for(const threshold of [undefined,850,900,950,1000,1050,1100]){
    try{
      result=await separate(stitched,sources.length,threshold);
      if(!threshold)automatic++;else recovered++;
      break;
    }catch(e){if(!e.message.startsWith('Esperava'))throw e}
  }
  assert.ok(result,pack.keys.join(','));
  for(const [i,clip] of result.entries()){
    assert.ok(Math.abs(clip.size-44-sources[i].length)<12000,pack.keys[i]);
  }
}
console.log({automatic,recovered});
const config={packs,items,model,available:0,commit,cancelled:()=>false,progress:()=>{},now:()=>clock,sleep:async ms=>{clock+=ms}};
await assert.rejects(runQueue({...config,request:async()=>{
  assert.equal(state.entries.a.phase,'sending');
  calls++;return response(pair(320));
}}),/Esperava/);
assert.equal(calls,1);
assert.equal(state.entries.a.phase,'raw');
assert.deepEqual(planAll().flatMap(p=>p.keys),['c']);
await splitSaved(state.entries.a,commit,250);
assert.equal(state.entries.a.phase,'ready');
assert.equal(state.entries.b.tokens,'55');
assert.ok(state.entries.a.raw);
await splitSaved(state.entries.a,commit,250);
const beforeApproval=state.entries.b;
const approvedOne={...state,entries:{...state.entries}};
delete approvedOne.entries.a;
await assert.rejects(splitSaved(beforeApproval,async f=>f(approvedOne),250),/alterado/);
assert.ok(state.entries.b.blob.size>24000);
assert.equal(calls,1);
await assert.rejects(runQueue({...config,packs:planAll(),available:state.available,request:async()=>{
  assert.ok(clock>=13000);calls++;
  return new Response('Cota',{status:429,headers:{'X-Voice-Rejected':'1','Retry-After':'31'}});
}}),/Cota/);
assert.equal(state.available,clock+31000);
assert.deepEqual(planAll().flatMap(p=>p.keys),['c']);
await runQueue({...config,packs:planAll(),available:state.available,request:async()=>{
  assert.ok(clock>=44000);calls++;return response(one);
}});
assert.equal(planAll().length,0);
assert.equal(calls,3);
state=emptyBatch();
await assert.rejects(runQueue({...config,request:async()=>{throw Error('Desconectado')}}),/Sem confirmação/);
assert.deepEqual(planAll().flatMap(p=>p.keys),['c']);
assert.equal(state.entries.a.phase,'sending');
state=emptyBatch();
let stop=false;
assert.equal(await runQueue({...config,request:async()=>{stop=true;return response(pair(800))},cancelled:()=>stop}),1);
assert.deepEqual(planAll().flatMap(p=>p.keys),['c']);
await assert.rejects(runQueue({...config,packs:planAll(),commit:async()=>{throw Error('Disco cheio')},request:async()=>assert.fail('Não deveria chamar')}),/Disco cheio/);
console.log('OK · revisão, custos, agrupamento, WAV real, recorte manual, pausa, retomada, cota e resultado incerto');

