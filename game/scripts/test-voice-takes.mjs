import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import {voiceTakes} from './voice-takes.mjs';

let handler, calls=0, clock=0, quota=false;
const plugin=voiceTakes(()=>({GEMINI_API_KEY:'fake'}),async (_,options)=>{
  ++calls;
  if(quota)return new Response('',{status:429,headers:{'Retry-After':'31'}});
  assert.equal(JSON.parse(options.body).contents[0].parts[0].text,'Teste');
  const raw=Buffer.alloc(48000,12);
  return {ok:true,json:async()=>({candidates:[{content:{parts:[{inlineData:{mimeType:'audio/L16;rate=24000',data:raw.toString('base64')}}]}}]})};
},()=>clock);
plugin.configureServer({middlewares:{use(_,fn){handler=fn}}});
async function test(origin='http://localhost:5173',voice='Fenrir',remoteAddress='127.0.0.1',body){
  const req=Readable.from([JSON.stringify(body??{text:'Teste',style:'Baixo',voice})]);
  Object.assign(req,{method:'POST',socket:{remoteAddress},headers:{host:'localhost:5173',origin,'content-type':'application/json','x-voice-lab':'take'}});
  const res={statusCode:200,headers:{},setHeader(k,v){this.headers[k]=v},end(data){this.data=data}};
  await handler(req,res);
  return res;
}
assert.equal((await test('https://example.org')).statusCode,403);
assert.equal((await test(undefined,undefined,'192.168.0.1')).statusCode,403);
assert.equal((await test(undefined,'invalid')).statusCode,400);
const info=await test(undefined,undefined,undefined,{action:'info'});
assert.deepEqual(JSON.parse(info.data),{configured:true,model:'gemini-3.8-flash-tts'});
assert.equal((await test(undefined,undefined,undefined,{model:'different'})).statusCode,400);
assert.equal(calls,0);
assert.equal((await test()).data.toString('ascii',0,4),'RIFF');
assert.equal((await test()).statusCode,429);
clock=12000;
assert.equal((await test(undefined,'Algenib')).statusCode,200);
assert.equal(calls,2);
quota=true;
clock+=12000;
const limited=await test();
assert.equal(limited.statusCode,429);
assert.equal(limited.headers['Retry-After'],'31');
assert.equal(limited.headers['X-Voice-Rejected'],'1');
clock+=13000;
assert.equal((await test()).statusCode,429);
assert.equal(calls,3);
console.log('OK · origem, acesso local, voz, WAV e intervalo · Gemini simulado');
