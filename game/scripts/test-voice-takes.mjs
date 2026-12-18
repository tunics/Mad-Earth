import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import {voiceTakes} from './voice-takes.mjs';

let handler, calls=0, clock=0;
const plugin=voiceTakes(()=>({GEMINI_API_KEY:'fake'}),async (_,options)=>{
  ++calls;
  assert.equal(JSON.parse(options.body).contents[0].parts[0].text,'Teste');
  const raw=Buffer.alloc(48000,12);
  return {ok:true,json:async()=>({candidates:[{content:{parts:[{inlineData:{mimeType:'audio/L16;rate=24000',data:raw.toString('base64')}}]}}]})};
},()=>clock);
plugin.configureServer({middlewares:{use(_,fn){handler=fn}}});
async function test(origin='http://localhost:5173',voice='Fenrir',remoteAddress='127.0.0.1'){
  const req=Readable.from([JSON.stringify({text:'Teste',style:'Baixo',voice})]);
  Object.assign(req,{method:'POST',socket:{remoteAddress},headers:{host:'localhost:5173',origin,'content-type':'application/json','x-voice-lab':'take'}});
  const res={statusCode:200,setHeader(){},end(data){this.data=data}};
  await handler(req,res);
  return res;
}
assert.equal((await test('https://example.org')).statusCode,403);
assert.equal((await test(undefined,undefined,'192.168.0.1')).statusCode,403);
assert.equal((await test(undefined,'invalid')).statusCode,400);
assert.equal(calls,0);
assert.equal((await test()).data.toString('ascii',0,4),'RIFF');
assert.equal((await test()).statusCode,429);
clock=12000;
assert.equal((await test(undefined,'Algenib')).statusCode,200);
assert.equal(calls,2);
console.log('OK · origem, acesso local, voz, WAV e intervalo · Gemini simulado');
