import assert from 'node:assert/strict';
import fs from 'node:fs';
import {fields,patternOf,previewCall,variantFor} from '../src/audio/studioDynamics.ts';
import {resolveCall} from '../src/audio/fragments.ts';
import {validate,lines} from '../src/audio/voiceManifest.ts';
import {options,emptyBatch,validateTakes} from '../src/audio/studioBatch.ts';

const base=new URL('../public/audio/voice/pt-BR/',import.meta.url);
const catalog=JSON.parse(fs.readFileSync(new URL('broadcast.json',base)));
const book=JSON.parse(fs.readFileSync(new URL('../src/audio/cabin.json',import.meta.url)));
const project={catalog,files:{}};
const disk=fs.readdirSync(new URL('narrator/',base)).map(name=>'narrator/'+name);
let count=0;
for(const {variant:v} of lines(catalog)){
  if(!v)continue;
  const {left,kind,right}=fields(v.pattern);
  assert.equal(patternOf(left,kind,right),v.pattern);
  for(const [i,e] of v.entries.entries()){
    const preview=previewCall(project,v,i,disk);
    const runtime=resolveCall(v,{[kind]:e.key,gender:e.gender});
    assert.equal(preview.text,runtime.text);
    assert.deepEqual(preview.parts,runtime.parts);
    assert.ok(preview.clips.every(c=>c.state==='Gravado'),preview.text);
    count++;
  }
}
const v=variantFor(catalog,'title');
v.pattern=patternOf('Olha só!','title','vai de férias!');
for(const [gender,title] of [['M','O Ceifador'],['F','A Ceifadora']]){
  assert.equal(resolveCall(v,{title:'Ceifador',gender}).text,'Olha só! '+title+' vai de férias!');
}
assert.equal(resolveCall(v,{}),undefined);
const team=variantFor(catalog,'team',v);
assert.equal(team.gap,v.gap);
assert.ok(team.entries.every(e=>e.kind==='team'));
assert.equal(patternOf('','team',', que pancada!'),'{team}, que pancada!');
const source=lines(catalog).find(l=>l.speaker==='narrator'&&l.responses?.length&&l.audio);
const previous=structuredClone(source);
source.variant=v;
validate(catalog);
assert.deepEqual(source.responses,previous.responses);
const missing=previewCall(project,v,0,disk).missing;
assert.equal(missing.length,1);
const items=options(project,book);
assert.equal(items.get(missing[0]).kind,'Trecho');
validateTakes(missing,items,emptyBatch());
project.files[missing[0]]=new Blob(['draft']);
assert.deepEqual(previewCall(project,v,1,disk).missing,[]);
assert.deepEqual(previewCall(project,team,0,disk).missing,[]);
console.log('OK ·',count,'montagens, arquivos locais, artigos, diálogo, fila e reaproveitamento');

