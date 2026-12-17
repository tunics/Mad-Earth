// Run from game with node scripts/test-motors.cjs. No browser, save files or generated JS needed.
const assert = require('node:assert/strict');
const vm = require('node:vm');
const path = require('node:path');
const fs = require('node:fs');
const ts = require('typescript');
require.extensions['.ts'] = (module, file) => module._compile(ts.transpileModule(
  fs.readFileSync(file, 'utf8'), {compilerOptions: {
    target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true,
  }}).outputText, file);

const catalog = require('../src/sim/carCatalog.ts');
const {createRaceController} = require('../src/sim/raceEngine.ts');
const {MotorTelemetry, virtualRatio, fromLabPreset} = require('../src/audio/motorTelemetry.ts');
const career = require('../src/sim/careerEngine.ts');
const saves = require('../src/sim/saveStorage.ts');
const player = career.getPlayerTeam;
const sp = 'sp-sem-piedade', mira = 'mira-x9';
const original = career.createCareer({playerTeamId: 'bls', seed: 42});
const shop = career.buyGarageCar(original, sp);
const car = s => player(s).cars[0];
assert.equal(car(shop).modelId, sp);
assert.equal(player(shop).cash, player(original).cash - 1750);
assert.equal(player(original).cars.length, 0);
assert.deepEqual(career.buyGarageCar(shop, 'bad-id'), shop);
const full = structuredClone(shop);
player(full).carSlots = 1;
assert.deepEqual(career.buyGarageCar(full, mira), full);
const broke = structuredClone(original);
player(broke).cash = 1749;
assert.deepEqual(career.buyGarageCar(broke, mira), broke);
const two = career.buyGarageCar(career.unlockSecondCarSlot(shop), mira);
assert.deepEqual(player(two).cars.map(c => c.modelId), [sp,mira]);
assert.equal(career.getTeamChiefMechanic(two,'bls').dedicatedMechanics.length, 1);
assert.ok(catalog.modelSpec(sp).grip > catalog.modelSpec(mira).grip);
assert.equal(catalog.modelSpec(mira).topSpeedKmh - catalog.modelSpec(sp).topSpeedKmh, 6);

const legacy = structuredClone(shop);
delete car(legacy).modelId;
car(legacy).upgrades.engine = 2;
const migrated = saves.importCareerJson(saves.exportCareerJson(legacy));
assert.ok(car(migrated).legacyModelChoice);
const fixed = career.chooseLegacyModel(migrated, car(migrated).id, sp);
assert.equal(car(fixed).upgrades.engine, 2);
assert.equal(car(fixed).id, car(legacy).id);
assert.equal(player(fixed).cash, player(legacy).cash);
assert.equal(car(career.chooseLegacyModel(fixed, car(fixed).id, mira)).modelId, sp);
const roundtrip = saves.importCareerJson(saves.exportCareerJson(fixed));
assert.equal(car(roundtrip).modelId, sp);
assert.ok(!car(roundtrip).legacyModelChoice);
const memory = new Map();
global.localStorage = {setItem: (k,v) => memory.set(k,v),getItem: k => memory.get(k)};
assert.ok(saves.saveCareerToLocalStorage(legacy));
assert.ok(car(saves.loadCareerFromLocalStorage()).legacyModelChoice);
delete global.localStorage;

let season = career.buyMarketHuman(shop,shop.marketListings.find(l=>!l.isAuction && !l.sold).humanId);
season = career.finalizeSetupAndStartSeason(season);
assert.equal(season.phase, 'pre_race');
for (const team of season.teams) for (const c of team.cars)
  assert.equal(catalog.MODELS[c.modelId].archetype, c.archetype);
career.getTeamChiefMechanic(season, 'bls').human.mecanica = 100;
player(season).cash = 10000;
for (let i=0;i<3;i++) season=career.buyCarUpgrade(season,car(season).id,'engine');
assert.equal(car(season).upgrades.engine,3);
assert.equal(player(season).cash,5050);
const config=career.buildCareerRaceConfig(season);
const racer=createRaceController(config).state.racers.find(r=>r.driver.teamId==='bls');
assert.equal(racer.build.modelId, sp);
assert.equal(racer.build.engine.turbo,'twin');
assert.equal(racer.car.topSpeedKmh,287+21);
assert.equal(racer.car.acceleration,29);
assert.equal(catalog.engineParts(sp,1,{exhaust:'open'}).exhaust,'open');
assert.throws(()=>catalog.engineParts('devil-berlinda',0,{antiLag:true}));
assert.equal(virtualRatio(.5),.5);
assert.ok(virtualRatio(328/298)<.98 && virtualRatio(328/298)>.9);
console.log('OK: purchases, legacy saves, AI teams, race entry, installation and single bonus');

const presets = [
 ['I4 Turbo','01 / 8.000',0,2,0,1,false,false,true,false],
 ['I6 Turbo','02 / 8.000',1,3,0,2,false,false,true,true],
 ['V8 Aspirado','03 / 6.500',2,0,0,2,false,true,true,false],
 ['Rotativo','04 / 9.000',3,0,1,2,false,true,true,false],
 ['V8 Super','05 / 6.500',2,0,0,1,true,false,true,false],
 ['Diesel Turbo','06 / 3.000',4,1,2,1,false,false,false,false]];
for(const [,,...parts] of presets) assert.ok(fromLabPreset({version:1,parts,fx:120}).engine);
assert.throws(()=>fromLabPreset({version:1,parts:[99],fx:120}));
const source=fs.readFileSync(path.join(__dirname,'../src/audio/motor.worklet.js'),'utf8');
for(const sampleRate of [44100,48000]){
  let Processor;
  const context = {sampleRate,currentTime:0,Math,Float32Array,
    AudioWorkletProcessor:class {port={}},registerProcessor:(name,ctor)=>{Processor=ctor}};
  vm.runInNewContext(source,context);
  const worklet=new Processor(), out=new Float32Array(128);
  function render() {
    out.fill(0);
    worklet.process([],[[out]]);
    context.currentTime+=128/sampleRate;
    let energy=0;
    for (const v of out) {assert.ok(Number.isFinite(v) && Math.abs(v)<1);energy+=v*v;}
    return energy;
  }
  for(const id of catalog.MODEL_IDS) for(let stage=0;stage<4;stage++){
    const engine=catalog.engineParts(id,stage);
    const r={car:catalog.modelSpec(id),build:{engine},heading:0,vx:0,vz:0,
      brakeInput:0,spinTimer:0,reverseTimer:0,slipAngle:0,throttleInput:1};
    const motor=new MotorTelemetry(r);
    let energy=0,shifts=0,vents=0,pops=0;
    for(let i=0;i<420;i++){
      r.vz=Math.min(1.11,i/300)*r.car.topSpeedKmh/3.6;
      if (i===370) r.throttleInput=0;
      motor.step(r,1/60);
      const packet=motor.packet(id+stage,i>0);
      shifts+=Number(packet.shift);vents+=Number(packet.valve>0);pops+=Number(packet.pop>0);
      assert.ok(motor.rpm<=packet.controls.limit && motor.rpm>0);
      worklet.port.onmessage({data:structuredClone(packet)});
      energy+=render();
    }
    assert.ok(energy>1);
    assert.equal(shifts,5);
    if (engine.turbo==='none'||engine.valve==='silent') assert.equal(vents,0);
    else assert.ok(vents>0);
    if(engine.block==='diesel')assert.equal(pops,0);
    if(engine.antiLag)assert.ok(pops>0);
    r.reverseTimer=.5;r.vz=-10;motor.step(r,1/60);assert.equal(motor.gear,-1);
  }
  worklet.port.onmessage({data:null});
  for(let i=0;i<110;i++)render();
  assert.equal(render(),0);
  console.log('OK: 20 builds, gear changes, relief, anti-lag, focus transitions and silence at',sampleRate);
}

function race(trackId,seed,gridSize,audio){
  const ctrl=createRaceController({trackId,seed,gridSize,totalLaps:3});
  const racers=ctrl.state.racers;
  const motors=audio?racers.map(r=>new MotorTelemetry(r)):[];
  for(let i=0;i<19200 && !ctrl.state.finished;i++){
    ctrl.step(1/60);
    if(audio)for(let j=0;j<racers.length;j++){
      const r=racers[j];
      if(!r.alive||r.finished)continue;
      motors[j].step(r,1/60);
      if(j===Math.floor(i/90)%gridSize)motors[j].packet(r.id,i%90!==0);
    }
  }
  assert.ok(ctrl.state.finished);
  return ctrl.getStandings().map(r=>[r.id,r.finishTime,r.deathTime,r.hp,r.bullets,r.mines,r.missiles]);
}
for(const track of ['paris-2077','atacama-refinery'])for(const seed of [42,123,2026]){
  const grid=seed===123?12:24;
  assert.deepEqual(race(track,seed,grid,true),race(track,seed,grid,false));
  console.log('OK: identical standings, times, HP and ammo',track,seed,grid);
}
