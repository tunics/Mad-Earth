// Run with node scripts/test-sfx.cjs from game. Real physics, lightweight Web Audio test doubles.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require.extensions['.ts'] = (mod, file) => mod._compile(ts.transpileModule(
  fs.readFileSync(file, 'utf8').replace('import.meta.url', '"file:///"'), {compilerOptions: {
    target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true,
  }}).outputText, file);
const {createRaceController} = require('../src/sim/raceEngine.ts');
const {sfxEngine: sfx} = require('../src/audio/sfxEngine.ts');
const {audioMixer: mixer} = require('../src/audio/audioMixer.ts');
const {effectMix: mix, AUDIO_MIX, EFFECTS} = require('../src/audio/audioMixConfig.ts');
const {impactType} = require('../src/audio/trackFx.ts');
const params = ['frequency','gain','Q','delayTime','playbackRate','pan','threshold','knee','ratio','attack','release'];
class Param {
  value = 1;
  setTargetAtTime(v) {assert.ok(Number.isFinite(v)); this.value = v;}
  cancelScheduledValues() {}
  setValueAtTime(v) {this.setTargetAtTime(v);}
  linearRampToValueAtTime(v) {this.setTargetAtTime(v);}
  exponentialRampToValueAtTime(v) {this.setTargetAtTime(v);}
}
const started = [];
const ctx = {currentTime: 2, sampleRate: 44100, destination: {}, createBuffer(_, len, sr) {
  const data = new Float32Array(len);
  return {sampleRate: sr, duration: len / sr, getChannelData: () => data};
}};
for (const kind of ['Gain','BufferSource','Oscillator','StereoPanner','DynamicsCompressor','Delay','BiquadFilter']) {
  ctx['create'+kind] = () => ({
    ...Object.fromEntries(params.map(k=>[k,new Param()])), context:ctx, kind,
    connect(dest) {this.dest = dest;return dest;}, start(){started.push(this);}, stop(){}, disconnect(){},
  });
}
global.window = {AudioContext: function(){return ctx;}};
global.fetch = undefined;
const storage = new Map();
global.localStorage = {setItem: (k,v) => storage.set(k,v)};
sfx.startRace();
const ambience = mixer.getBus('ambience');
const siren = mix.input('siren', ambience);
assert.equal(siren, mix.input('siren', ambience));
assert.equal(siren.gain.value, .29);
assert.equal(ambience.gain.value,.7);
assert.equal(impactType(2,1200,1200),'light');
assert.equal(impactType(5,1200,1200),'medium');
assert.equal(impactType(9,1800,1800),'heavy');
mix.set('siren', .18);
assert.equal(siren.gain.value,.18);
assert.equal(JSON.parse([...storage.values()][0]).siren,.18);
mix.toggleSolo('missile');
assert.equal(siren.gain.value,0);
assert.equal(mixer.getBus('music').gain.value,0);
mix.toggleMute('missile');
assert.equal(mix.gain('missile'),0);
mix.clearAudition(true);
assert.deepEqual(mix.levels,AUDIO_MIX);
assert.ok(mixer.getBus('music').gain.value > 0);
const sample = ctx.createBuffer(1,44100,44100);
sfx.bufferCache.set('weapons_siren',sample);
sfx.bufferCache.set('missile_launch',sample);
sfx.preview('siren');
const src = started.at(-1);
assert.equal(src.buffer,sample);
assert.equal(src.dest.gain.value,.55);
assert.equal(src.dest.dest.type,'lowpass');
assert.equal(src.dest.dest.dest.kind,'Delay');
assert.equal(src.dest.dest.dest.dest.dest,siren);
sfx.preview('missile');
assert.equal(started.at(-1).dest.gain.value,.65);
assert.equal(started.at(-1).dest.dest.gain.value,.74);
for (const id of EFFECTS) {
  const n = started.length;
  sfx.preview(id);
  assert.ok(started.length > n, id);
  for (const item of started.splice(0)) item.onended?.();
}
for (const [id,count] of [['bulletHit',4],['ricochet',3],['nearBullet',2]]) {
  for(let k=0;k<count;k++) {sfx.preview(id); started.pop().onended();}
  assert.equal([...sfx.fx.cache.keys()].filter(k=>k.startsWith(id)).length,count);
}
for (const [key,buf] of sfx.fx.cache) {
  const data = buf.getChannelData(0);
  assert.ok(data.some(x=>Math.abs(x)>.01) && data.every(x=>Math.abs(x)<=1), key);
}
sfx.bufferCache.clear();
for (const id of ['siren','missile']) {
  sfx.preview(id);
  assert.equal(started.length,2);
  for (const item of started.splice(0)) item.onended?.();
}
console.log('OK: gain, echo, routing, solo, mute, reset, all previews and transient buffers');
const ctrl = createRaceController({trackId:'paris-2077',gridSize:24,seed:42,totalLaps:3});
const state = ctrl.state;
state.trackCues = [];
state.scraping = new Map();
const frame = {state,followMode:true,followRacerId:state.racers[0].id,playerTeamId:null,paused:false,inReplay:false};
const events = {};
let launches = 0;
sfx.playMissileLaunch = () => launches++;
for(let i=0;i<19200 && !state.finished;i++) {
  ctrl.step(1/60);
  ctx.currentTime += 1/60;
  if (i%3===0 || state.finished) {
    for(const cue of state.trackCues) events[cue.kind] = (events[cue.kind]||0) + 1;
    sfx.syncTrackFrame(frame);
    sfx.updateFrame(frame);
    assert.equal(state.trackCues.length,0);
    for(const item of started.splice(0)) item.onended?.();
  }
}
const control = createRaceController({trackId:'paris-2077',gridSize:24,seed:42,totalLaps:3});
for (let i=0; i<19200 && !control.state.finished; i++) control.step(1/60);
const results = c => c.getStandings().map(r=>[r.id,r.finishTime,r.deathTime,r.hp,r.bullets,r.mines,r.missiles]);
assert.deepEqual(results(ctrl),results(control));
assert.ok(state.finished && events.launch && events.hit && events.contact);
assert.equal(events.launch,state.racers.reduce((n,r)=>n+r.missilesUsed,0));
assert.equal(launches,events.launch);
assert.equal(events.deploy,state.racers.reduce((n,r)=>n+r.minesUsed,0));
state.trackCues.push({kind:'launch',racer:state.racers[0]});
sfx.syncTrackFrame({...frame,paused:true});
assert.equal(state.trackCues.length,0);
assert.equal(launches,events.launch);
sfx.stopRace();
for (const l of sfx.fx.layers.values()) assert.equal(l.volume.gain.value,0);
console.log('OK: 24 cars, events drained, one trigger per launch, stopped cleanly',events);
