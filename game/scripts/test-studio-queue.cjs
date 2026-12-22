// Offline contract test for the IndexedDB adapter and the React queue.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const ts=require('typescript');
for(const ext of ['.ts','.tsx']){
  require.extensions[ext]=(mod,file)=>mod._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{
    compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true},
  }).outputText,file);
}
const {persist}=require('../src/components/studio/useBatch.ts');
const {voiceStore}=require('../src/audio/voiceManifest.ts');
const {workingKey}=require('../src/audio/studioProject.ts');
const {emptyBatch,options}=require('../src/audio/studioBatch.ts');
const {Retakes}=require('../src/components/Retakes.tsx');
const {renderToStaticMarkup}=require('react-dom/server');
const {createElement}=require('react');

// Emulate just the reads and atomic writes used by the queue. Fail a draft
// write after staging a queue update to check transaction rollback.
let disk=new Map(),failDraft=false;
global.indexedDB={open(){
  const req={result:{close(){},transaction(){
    const staged=new Map(disk);
    let aborted=false;
    const tx={abort(){aborted=true},objectStore(){return {
      get(key){
        const read={result:structuredClone(staged.get(key))};
        queueMicrotask(()=>{
          read.onsuccess?.();
          if(aborted)tx.onabort();
          else{disk=staged;tx.oncomplete()}
        });
        return read;
      },
      put(value,key){
        if(failDraft&&key===workingKey('pt-BR'))throw Error('Quota');
        staged.set(key,structuredClone(value));
      }
    }}};
    return tx;
  }}};
  queueMicrotask(()=>req.onsuccess());
  return req;
}};
(async()=>{
  const project={catalog:require('../public/audio/voice/pt-BR/broadcast.json'),files:{}};
  const book=require('../src/audio/cabin.json');
  const key=options(project,book).keys().next().value;
  const queueKey='studio:queue:v1:pt-BR';
  const batch={...emptyBatch(),version:1,entries:{[key]:{selected:true,edit:{text:'Ajuste persistido'}}}};
  await persist('pt-BR',batch);
  assert.deepEqual(await voiceStore(queueKey),batch);
  assert.equal(await voiceStore('studio:queue:v1:en'),undefined);
  await assert.rejects(persist('pt-BR',{...batch,entries:{}}),/outra aba/);
  require.extensions['.css']=()=>{};
  const {MixRoom}=require('../src/components/studio/MixRoom.tsx');
  const {indexCatalog}=require('../src/audio/studioProject.ts');
  const {auditionItems}=require('../src/audio/studioBatch.ts');
  const {settings,configure,channelFilters}=require('../src/audio/voicePlayer.ts');
  const {assetsFor}=require('../src/audio/studioRules.ts');
  const rows=indexCatalog(project.catalog);
  const props={rows,book,queue:{batch},deck:{filters:{radio:0,metal:0,bypass:false}}};
  assert.match(renderToStaticMarkup(createElement(MixRoom,props)),/Participação/);
  assert.match(renderToStaticMarkup(createElement(MixRoom,{...props,tests:true})),/Importar teste/);
  configure({commentatorMetal:.62,narratorRadio:.3});
  assert.equal(channelFilters('narrator').radio,30);
  assert.equal(channelFilters('narrator').metal,0);
  assert.equal(channelFilters('commentator').metal,62);
  assert.equal(channelFilters('commentator').radio,0);
  assert.equal(channelFilters('commentator',{bypass:true,radio:0,metal:0}).metal,0);
  assert.equal(settings.commentatorMetal,.62);
  const tests=[...auditionItems(project,book)].filter(([,v])=>v.kind==='Teste');
  assert.equal(tests.length,2);
  for(const [k] of tests)assert.ok(!assetsFor(project.catalog).has(k));
  const {NameLibrary}=require('../src/components/NameLibrary.tsx');
  const {DynamicEditor}=require('../src/components/studio/DynamicEditor.tsx');
  const lineWithTitle=Object.values(project.catalog).flat().find(l=>l.variant?.pattern.includes('{title}'));
  const assembly=renderToStaticMarkup(createElement(DynamicEditor,{
    project,line:lineWithTitle,deck:{},inventory:[],prepare(){},batch
  }));
  for(const content of ['Antes do nome','O Ceifador','A Ceifadora','Ouvir montagem','Preparar trechos ausentes'])
    assert.ok(assembly.includes(content),content);
  const names=renderToStaticMarkup(createElement(NameLibrary,{project,book,queue:{batch},published:project.catalog,names:{},deck:{}}));
  for(const value of ['Blessed Slaughter','Ouvir montagem','Pronúncia','Títulos'])assert.ok(names.includes(value));
  const html=renderToStaticMarkup(createElement(Retakes,{initial:[],project,book,queue:{batch}}));
  for(const name of ['Fila de geração','Ajuste persistido','Agrupar compatíveis','Revisar envio'])assert.ok(html.includes(name));
  const blob=new Blob(['demo']);
  const take={...batch,version:2,entries:{[key]:{phase:'ready',blob}}};
  await persist('pt-BR',take);
  assert.equal(await (await voiceStore(queueKey)).entries[key].blob.text(),'demo');
  const approved={...batch,version:3,entries:{}};
  const draft={...project,files:{[key]:blob}};
  failDraft=true;
  await assert.rejects(persist('pt-BR',approved,draft),/Quota/);
  assert.equal((await voiceStore(queueKey)).version,2);
  failDraft=false;
  await persist('pt-BR',approved,draft);
  assert.equal(await (await voiceStore(workingKey('pt-BR'))).files[key].text(),'demo');
  assert.deepEqual(await voiceStore(queueKey),approved);
  console.log('OK · fila renderizada, recarga, aba desatualizada e aprovação atômica em armazenamento simulado');
})().catch(e=>{console.error(e);process.exitCode=1});

