const fs = require('node:fs'),
  assert = require('node:assert/strict'),
  ts = require('typescript');
require.extensions['.ts'] = (m, file) =>
  m._compile(
    ts.transpileModule(fs.readFileSync(file, 'utf8'), {
      compilerOptions: {
        target: ts.ScriptTarget.ES2022,
        module: ts.ModuleKind.CommonJS,
        esModuleInterop: true,
      },
    }).outputText,
    file,
  );
const { validate, lines, matches, replies } = require('../src/audio/voiceManifest.ts');
const { VoiceDirector, choose } = require('../src/audio/voiceDirector.ts');
const { createRaceController } = require('../src/sim/raceEngine.ts');
const cat = require('../public/audio/voice/pt-BR/broadcast.json');
const en = require('../public/audio/voice/en/broadcast.json');
validate(cat);
validate(en);
// Studio catalogs evolve independently. Shared IDs keep their speaker and event.
for(const [cue,group] of Object.entries(en))for(const line of group){
  const translated=lines(cat).find(l=>l.id===line.id);
  if(translated){
    assert.ok(cat[cue].includes(translated));
    assert.equal(translated.speaker,line.speaker);
  }
}
assert.throws(() => validate({ start: [cat.start[0], cat.start[0]] }));
assert.throws(() => validate({ start: [{ ...cat.start[1], audio: '../file.wav' }] }));
assert.throws(() => validate({ start: [cat.start[0]] }));
assert.equal(replies(cat, cat.start[0])[0], cat.start[1]);
assert.ok(
  matches(
    { conditions: { hpBelow: 0.2, lap: 'final', position: 1 } },
    { hpBelow: 0.15, last: true, position: 1 },
  ),
);
assert.equal(
  choose(cat.kill, cat.kill[0].id, () => 0),
  cat.kill[1],
);
for (const l of lines(cat))
  for (const name of [l.audio, l.alternate].filter(Boolean)) {
    const b = fs.readFileSync('public/audio/voice/pt-BR/' + l.speaker + '/' + name);
    if (name.startsWith('studio_')) {
      assert.ok(b.length > 24);
      continue;
    }
    assert.equal(b.readUInt32LE(40), b.length - 44);
    assert.ok(b.length > 12000);
  }
const { zipSync, unzipSync } = require('fflate');
const entries = { 'broadcast.json': Buffer.from(JSON.stringify(cat)) };
for (const l of lines(cat))
  for (const file of [l.audio, l.alternate].filter(Boolean)) {
    const path = l.speaker + '/' + file;
    entries[path] = fs.readFileSync('public/audio/voice/pt-BR/' + path);
  }
for (const l of lines(cat)) if(l.variant) {
  for (const part of require('../src/audio/fragments.ts').piecesFor(l.variant)){
    const key='narrator/'+part.audio;
    if(!entries[key]) entries[key]=fs.readFileSync('public/audio/voice/pt-BR/'+key);
    assert.equal(entries[key].readUInt32LE(40),entries[key].length-44);
  }
}
const extracted = unzipSync(zipSync(entries, { level: 0 }));
for (const [path, bytes] of Object.entries(entries)) assert.deepEqual(Buffer.from(extracted[path]), bytes);
console.log('ZIP OK', Object.keys(extracted).length);
global.fetch = async () => ({ ok: true, json: async () => cat });
async function race(speed) {
  const ctrl = createRaceController({ trackId: 'paris-2077', gridSize: 24, seed: 42, totalLaps: 3 });
  const s = ctrl.state,
    log = [];
  const director = new VoiceDirector(() => {});
  await new Promise((resolve) => setImmediate(resolve));
  const {settings}=require('../src/audio/voicePlayer.ts');
  settings.commentatorRate=0;
  assert.equal(director.allowVoice({speaker:'commentator'}),false);
  assert.equal(director.allowVoice({speaker:'narrator'}),true);
  settings.commentatorRate=1;
  settings.narratorRate=0;
  assert.equal(director.allowVoice({speaker:'narrator'},true),true);
  assert.equal(director.allowVoice({speaker:'narrator'}),false);
  settings.narratorRate=1;
  const probe = {id:'test_cooldown',weight:2,cooldown:5,maxPlays:2,conditions:{lap:'final'}};
  assert.ok(director.eligible(probe,{last:true}));
  assert.ok(!director.eligible(probe,{last:false}));
  assert.ok(!director.eligible({...probe,weight:0},{last:true}));
  director.spoken.set(probe.id,-4);
  director.plays.set(probe.id,1);
  assert.ok(!director.eligible(probe,{last:true}));
  director.spoken.set(probe.id,-5);
  assert.ok(director.eligible(probe,{last:true}));
  director.plays.set(probe.id,2);
  assert.ok(!director.eligible(probe,{last:true}));
  let remain = 0,
    callback;
  director.player = {
    load(line) {assert.ok(entries['narrator/'+line.audio],line.audio);},
    pause() {},
    stop() {},
    play(line, done, alt, call) {
      assert.equal(callback, undefined);
      log.push(line.id);
      callback = done;
      remain = call ? call.parts.reduce((n,p)=>n+(entries['narrator/'+p.audio].length-44)/48000,0)+call.gap*(call.parts.length-1)/1000 : !line.audio ? Math.max(1.6,Math.min(6,line.text.length/15)) : (entries[line.speaker + '/' + line.audio].length - 44) / 48000;
    },
  };
  let last = 0;
  const tick = () => {
    if (callback && (remain -= 0.05) <= 0) {
      const done = callback;
      callback = undefined;
      done();
    }
    const events = s.events.filter((e) => e.id > last).reverse();
    last = s.events[0]?.id ?? last;
    director.tick(s, events, 0.05, false);
  };
  director.tick(s, [], 1, true);
  assert.equal(log.length, 0);
  for (let i = 0; i < 7000 && !s.finished; i++) {
    for (let j = 0; j < 3 * speed && !s.finished; j++) ctrl.step(1 / 60);
    tick();
  }
  for (let i = 0; i < 320; i++) tick();
  assert.ok(s.finished);
  for (const key of ['start', 'weapons', 'final', 'finish'])
    assert.equal(log.filter((id) => cat[key].some(l=>l.speaker==='narrator'&&l.id===id)).length, 1, key + JSON.stringify(log));
  director.stop();
  console.log('OK', speed + 'x', log.join(' '));
}
(async () => {
  for (const speed of [1, 2, 4]) await race(speed);
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

async function testCabin() {
  const {approvedCatalog} = await import('./cabin-lines.mjs');
  const {events} = require('../src/audio/voiceManifest.ts');
  const book = structuredClone(require('../src/audio/cabin.json'));
  const seed=approvedCatalog(book);
  validate(seed);
  for(const row of book.rows)row.status='Pendente';
  assert.equal(Object.keys(approvedCatalog(book)).length,0);
  book.rows[0].status='Aprovado';
  book.rows[1].status='Descartado';
  assert.equal(lines(approvedCatalog(book)).length,2);
  for (const row of book.rows) row.status='Aprovado';
  const all=approvedCatalog(book);
  validate(all);
  assert.deepEqual(all,seed);
  for(const [cue,group] of Object.entries(cat))for(const l of group.filter(x=>x.variant)){
    const template=all[cue]?.find(x=>x.id===l.id)?.variant;
    if(template)assert.deepEqual(l.variant.entries.map(e=>[e.key,e.gender]),template.entries.map(e=>[e.key,e.gender]));
  }
  assert.deepEqual(Object.keys(cat).sort(),[...events].sort());
  assert.equal(lines(all).length,92);
  const {resolveCall,piecesFor,validPattern}=require('../src/audio/fragments.ts');
  const {TEAMS,WILDCARD_TEAMS,EARNED_TITLES_CATALOG}=require('../src/sim/data.ts');
  assert.deepEqual([...new Set(book.names.map(n=>n.key))],[...[...TEAMS,...WILDCARD_TEAMS].map(t=>t.id),...Object.values(EARNED_TITLES_CATALOG).flat()]);
  const variants=lines(all).filter(l=>l.variant);
  assert.equal(variants.length,16);
  assert.ok(!validPattern('{team} {title}'));
  const kill=all.kill.find(l=>l.id==='br01_kill_3_n');
  const call=resolveCall(kill.variant,{title:'Ceifador'});
  assert.equal(call.text,'Olha só! O Ceifador vai de base!');
  assert.equal(resolveCall(kill.variant,{title:'O Eterno'}).text,'Olha só! O Eterno vai de base!');
  assert.equal(resolveCall(kill.variant,{title:'Mão Pesada'}).text,'Olha só! A Mão Pesada vai de base!');
  assert.equal(resolveCall(kill.variant,{title:'Teste'}),undefined);
  assert.equal(resolveCall(all.finish[0].variant,{team:'bls'}).text,'A equipe Blessed Slaughter vence a corrida!');
  assert.equal(resolveCall(all.finish[0].variant,{}),undefined);
  const {titleKey,titleForm}=require('../src/sim/titleForms.ts');
  const titles=book.names.filter(n=>n.kind==='title');
  const drivers=titles.filter(n=>n.category!=='mechanic');
  const distinct=(arr)=>new Set(arr).size;
  for(const n of titles) {
    if(n.gender!=='any')assert.equal(n.article,n.gender==='M'?'o':'a');
    const display=titleForm(n.key,{gender:n.gender==='F'?'F':'M'});
    assert.equal(display,n.article.toUpperCase()+' '+n.name);
    assert.equal(titleKey(display),n.key);
    assert.equal(titleKey(n.name),n.key);
    if(n.category!=='mechanic'){
      assert.equal(resolveCall(kill.variant,{title:n.id,gender:n.gender}).text,'Olha só! '+display+' vai de base!');
      assert.equal(resolveCall(kill.variant,{title:n.key,gender:n.gender},'en').parts[1].speech,n.en);
    }
  }
  assert.equal(resolveCall(kill.variant,{title:'Ceifador',gender:'F'}).text,'Olha só! A Ceifadora vai de base!');
  assert.equal(titleForm('Ceifador',{gender:'F'},'en'),'The Reaper');
  assert.equal(titleForm('Ceifador',{gender:'M'},'en'),'The Reaper');
  assert.equal(titleForm('Mão Pesada',{gender:'M'}),'A Mão Pesada');
  assert.equal(titleForm('Imperador do Grid',{gender:'F'}),'A Imperatriz do Grid');
  assert.equal(titleForm('Personalizado',{gender:'F'}),'Personalizado');
  console.log('Títulos',titles.length,'PT pilotos',distinct(drivers.map(n=>n.article+' '+n.speech)),'EN pilotos',distinct(drivers.map(n=>n.en)));
  const assembled=variants.flatMap(l=>l.variant.entries.map(n=>resolveCall(l.variant,{[n.kind]:n.key,gender:n.gender})));
  for(const item of assembled) assert.ok(item.parts.length>=2 && !item.text.includes('{'));
  const files=new Set(variants.flatMap(l=>piecesFor(l.variant).map(p=>p.audio)));
  console.log('Montagens',assembled.length,'clipes únicos',files.size);
  const {VoicePlayer}=require('../src/audio/voicePlayer.ts');
  const {audioMixer}=require('../src/audio/audioMixer.ts');
  const original=audioMixer.ensureContext;
  const mock=(length)=>{
    const data=new Float32Array(length);
    return {numberOfChannels:1,length,duration:length/24000,getChannelData:()=>data};
  };
  audioMixer.ensureContext=()=>({sampleRate:24000,createBuffer:(_,len)=>mock(len)});
  try {
    const clips=Object.keys(entries).filter(k=>k.startsWith('narrator/part_')).slice(0,3).map(key=>{
      const wav=entries[key];
      const clip=mock((wav.length-44)/2);
      for(let i=0;i<clip.length;i++) clip.getChannelData()[i]=wav.readInt16LE(44+2*i)/32768;
      return clip;
    });
    const p=new VoicePlayer({catalog:all,files:{}},'pt-BR',()=>{});
    p.begin=()=>{};
    p.load=async l=>clips[call.parts.findIndex(t=>t.audio===l.audio)];
    await p.play(kill,()=>{},false,call);
    assert.equal(p.line.text,call.text);
    assert.equal(p.buffer.length,clips.reduce((n,c)=>n+c.length,0)+2*24*book.gap);
    assert.equal(p.buffer.getChannelData()[clips[0].length+5],0);
    p.load=async l=>l.audio===kill.audio?clips[0]:undefined;
    await p.play(kill,()=>{},false,call);
    assert.equal(p.line.text,kill.text);
    assert.equal(p.buffer,clips[0]);
  } finally { audioMixer.ensureContext=original; }
  console.log('Cabine OK · 16 eventos, 92 falas, só aprovados');
}
testCabin().catch(err=>{console.error(err);process.exitCode=1});
