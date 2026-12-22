// node --experimental-strip-types scripts/test-studio-publish.mjs
import {entriesOf,editName,file,clip,stateOf,toWave} from '../src/audio/studioNames.ts';
import {resolveCall} from '../src/audio/fragments.ts';
import {options,emptyBatch,plan,defaultModel} from '../src/audio/studioBatch.ts';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { studioRepository, studioPublisher } from './studio-publish.mjs';
import { assetsFor, checkStudio, reviewChanges } from '../src/audio/studioRules.ts';

const temp=fs.realpathSync(os.tmpdir());
const root=fs.mkdtempSync(path.join(temp,'mad-earth-studio-'));
const folder=path.join(root,'public/audio/voice');
const locale='pt-BR';
const rules={assetsFor,checkStudio};
try{
  fs.cpSync(fileURLToPath(new URL('../public/audio/voice',import.meta.url)),folder,{recursive:true});
  const request=studioRepository(root,rules);
  const status=()=>request({locale,action:'status'});
  const initial=status();
  const other=request({locale:'en',action:'status'});
  checkStudio(other.catalog);
  checkStudio(initial.catalog);
  const read=key=>fs.readFileSync(path.join(folder,locale,key));
  const manifest=read('broadcast.json');
  const [key,second]=[...assetsFor(initial.catalog)].filter(k=>k.endsWith('.wav'));
  const first=read(key);
  const names=entriesOf(initial.catalog);
  const f=names.find(n=>n.key==='Ceifador'&&n.gender==='F');
  const m=names.find(n=>n.key==='Ceifador'&&n.gender==='M');
  const team=names.find(n=>n.key==='bls');
  const inventory=new Set(initial.inventory);
  assert.equal(stateOf({files:{}},f,f,inventory),'Gravado');
  assert.equal(stateOf({files:{}},f,f,new Set()),'Ausente');
  const modified=editName(editName(initial.catalog,f,{name:'Foice',speech:'Foice',en:'The Scythe'}),team,{speech:'Teste de equipe'});
  const newF=entriesOf(modified).find(n=>n.key===f.key&&n.gender==='F');
  const newTeam=entriesOf(modified).find(n=>n.key===team.key);
  assert.equal(clip(newF).speech,'a Foice');
  assert.equal(stateOf({files:{}},newF,f,inventory),'Regravar');
  for(const l of Object.values(modified).flat()){
    if(!l.variant)continue;
    if(l.variant.pattern.includes('{title}')){
      const call=gender=>resolveCall(l.variant,{title:f.key,gender});
      assert.ok(call('F').parts.some(p=>p.audio===clip(newF).audio));
      assert.ok(call('M').parts.some(p=>p.audio===clip(m).audio));
      for(const gender of ['M','F'])assert.match(resolveCall(l.variant,{title:f.key,gender},'en').text,/The Scythe/);
    }else assert.match(resolveCall(l.variant,{team:team.key}).text,/Blessed Slaughter/);
  }
  const keys=[file(newF),file(newTeam)];
  const items=options({catalog:modified,files:{}},JSON.parse(fs.readFileSync(new URL('../src/audio/cabin.json',import.meta.url))));
  assert.equal(plan(keys,items,emptyBatch(),defaultModel).length,2);
  const wav=toWave({duration:1,getChannelData:()=>new Float32Array(24000).fill(.3)});
  assert.equal(wav.size,48044);
  assert.throws(()=>request({action:'save',locale,catalog:modified,revision:initial.revision}),/ausente/);
  const edited=structuredClone(modified);
  const a={id:'demo',speaker:'narrator',text:'Teste',audio:'demo.wav',responses:['reply'],weight:2,maxPlays:2,cooldown:4};
  const b={id:'reply',speaker:'commentator',text:'Resposta',conditions:{lap:'final'}};
  edited.start.push(a,b);
  assert.equal(reviewChanges(modified,edited).length,2);
  const save={action:'save',locale,catalog:edited,revision:initial.revision};
  assert.throws(()=>request({...save,locale:'../'}),/Idioma/);
  assert.throws(()=>request(save),/ausente/);
  assert.throws(()=>request({...save,files:{'narrator/../demo.wav':'abc'}}),/fora/);
  assert.throws(()=>request({...save,files:{'narrator/demo.wav':'abc'}}),/inválido/);
  b.responses=['demo'];
  assert.throws(()=>request(save),/Ciclo/);
  delete b.responses;
  b.maxPlays=0;
  assert.throws(()=>request(save),/repetições/);
  delete b.maxPlays;
  assert.deepEqual(status(),initial);
  const files={[keys[0]]:Buffer.from(await wav.arrayBuffer()).toString('base64'),[keys[1]]:first.toString('base64'),'narrator/demo.wav':first.toString('base64'),[key]:read(second).toString('base64')};
  const result=request({...save,files});
  assert.ok(keys.every(k=>result.inventory.includes(k)));
  assert.deepEqual(read(key),read(second));
  assert.deepEqual(read('narrator/demo.wav'),first);
  assert.deepEqual(status().catalog,edited);
  assert.throws(()=>request({...save,files}),/Conflito/);
  const restore={action:'restore',locale,id:result.history[0],revision:result.revision};
  assert.throws(()=>request({...restore,id:'../outside'}),/Backup/);
  const preview=request({...restore,action:'preview'});
  assert.deepEqual(preview.catalog,initial.catalog);
  assert.ok(preview.audios.includes(key));
  assert.deepEqual(status(),result);
  const restored=request(restore);
  assert.equal(restored.history.length,2);
  assert.deepEqual(read('broadcast.json'),manifest);
  assert.deepEqual(read(key),first);
  assert.deepEqual(read('narrator/demo.wav'),first); // no destructive pruning
  assert.deepEqual(request({locale:'en',action:'status'}),other);
  fs.appendFileSync(path.join(folder,locale,key),' ');
  assert.throws(()=>request({...restore,revision:restored.revision}),/Conflito/);

  const routes=new Map();
  studioPublisher(rules).configureServer({config:{root},middlewares:{use(url,fn){routes.set(url,fn)}}});
  const handle=routes.get('/__voice/project');
  const serve=routes.get('/audio/voice');
  const response={headers:{},setHeader(k,v){this.headers[k]=v},end(bytes){this.data=bytes}};
  const url='/pt-BR/narrator/after-startup.wav';
  serve({method:'GET',url},response);
  assert.equal(response.statusCode,404);
  fs.writeFileSync(path.join(folder,url),first);
  serve({method:'GET',url},response);
  assert.equal(response.headers['Content-Type'],'audio/wav');
  assert.deepEqual(response.data,first);
  fs.writeFileSync(path.join(folder,url),read(second));
  serve({method:'GET',url},response);
  assert.deepEqual(response.data,read(second));
  for(const [origin,remoteAddress] of [['http://example.com','127.0.0.1'],['http://localhost','192.168.1.2']]){
    const res={setHeader(){},end(){}};
    await handle({method:'POST',headers:{host:'localhost',origin,'content-type':'application/json','x-voice-lab':'project'},socket:{remoteAddress}},res);
    assert.equal(res.statusCode,403);
  }
  console.log('Studio OK · validação, publicação, conflitos, prévia, restauração, idiomas e acesso local');
}finally{
  if(path.dirname(fs.realpathSync(root))===temp&&path.basename(root).startsWith('mad-earth-studio-'))
    fs.rmSync(root,{recursive:true,force:true});
}
