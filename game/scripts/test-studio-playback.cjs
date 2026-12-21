// With Vite running, use node scripts/test-studio-playback.cjs [port].
const assert=require('node:assert/strict');
const fs=require('node:fs');
const ts=require('typescript');
const React=require('react');
const {renderToStaticMarkup}=require('react-dom/server');
for(const ext of ['.ts','.tsx']){
  require.extensions[ext]=(mod,file)=>mod._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{
    compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true},
  }).outputText,file);
}
const {audioMixer}=require('../src/audio/audioMixer.ts');
const {useTransport}=require('../src/components/studio/Transport.tsx');
const {VoiceDirector}=require('../src/audio/voiceDirector.ts');
const {createRaceController}=require('../src/sim/raceEngine.ts');
const {loadProject}=require('../src/audio/voiceManifest.ts');
const port=Number(process.argv[2]||5173);
const fetchLocal=global.fetch;
global.fetch=(url,opt)=>fetchLocal(new URL(url,'http://127.0.0.1:'+port+'/'),{...opt,redirect:'error'});
const played=[];
const node=()=>({connect(next){return next},disconnect(){},stop(){},start(){},
  context:{currentTime:0},frequency:{},delayTime:{},threshold:{},ratio:{},gain:{setTargetAtTime(){}}});
const ctx={
  createGain:node,createDelay:node,createBiquadFilter:node,createDynamicsCompressor:node,
  createOscillator:node,createWaveShaper:node,
  createBufferSource:()=>({...node(),start(){played.push(this)}}),
  decodeAudioData:async data=>{
    const bytes=Buffer.from(data);
    assert.equal(bytes.toString('ascii',0,4),'RIFF');
    const pcm=new Int16Array(data,44);
    return {bytes,duration:pcm.length/24000,getChannelData:()=>pcm};
  }
};
Object.assign(audioMixer,{unlock(){},ensureContext:()=>ctx,getBus:node,setVoiceDucking(){},setSpeechMix(){}});
global.window={setTimeout};
async function waitFor(test){
  for(let i=0;i<200;i++){
    if(test())return;
    await new Promise(r=>setTimeout(r,10));
  }
  throw Error('Playback timed out');
}
(async()=>{
  const project=await loadProject('pt-BR',true);
  const [a,b]=project.catalog.start;
  assert.ok(a.responses.includes(b.id));
  const disk=l=>fs.readFileSync('public/audio/voice/pt-BR/'+l.speaker+'/'+l.audio);
  const check=(index,l)=>{
    assert.ok(played[index].buffer.bytes.equals(disk(l)),l.id);
    console.log(l.text,played[index].buffer.duration.toFixed(2)+'s');
  };
  const state=createRaceController({trackId:'paris-2077',gridSize:24,seed:42,totalLaps:3}).state;
  const director=new VoiceDirector(()=>{});
  await waitFor(()=>director.player);
  director.catalog.start=[a,b]; // only constrain the lottery in memory
  director.tick(state,[],0.05,false);
  await waitFor(()=>played.length===1);
  check(0,a);
  played[0].onended();
  director.tick(state,[],0.75,false);
  await waitFor(()=>played.length===2);
  check(1,b);
  director.stop();
  let deck;
  function Harness(){deck=useTransport(project,'pt-BR');return null}
  renderToStaticMarkup(React.createElement(Harness));
  const candidate=await ctx.decodeAudioData(await new Blob([disk(b)]).arrayBuffer());
  const preview={line:{...a,audio:'unpublished.wav'},preview:candidate};
  deck.play([{line:a},preview]);
  await waitFor(()=>played.length===3);
  check(2,a);
  played[2].onended();
  await waitFor(()=>played.length===4);
  assert.equal(played[3].buffer,candidate);
  deck.player.current.pause(true);
  deck.play([preview]);
  await waitFor(()=>played.length===5);
  assert.equal(played[4].buffer,candidate);
  deck.stop();
  console.log('OK · Vite local, largada, resposta, comparação e prévia com saída Web Audio simulada');
})().catch(e=>{console.error(e);process.exitCode=1});

