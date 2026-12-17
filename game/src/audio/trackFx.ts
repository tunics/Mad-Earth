import type { RacerState, RaceState } from '../sim/types';
import { effectMix, type Effect } from './audioMixConfig';
import { audioMixer } from './audioMixer';

const unit = (v: number) => Math.max(0, Math.min(1, v));
const loops = ['road', 'wind', 'city', 'brake', 'tires', 'scrape', 'damaged'] as const;
type Loop = typeof loops[number];
type Layer = { filter: BiquadFilterNode; volume: GainNode; source: AudioBufferSourceNode };
const variants: Partial<Record<Effect, number>> = { bulletHit: 4, ricochet: 3, nearBullet: 2 };
const tau = 2 * Math.PI;

export function impactType(speed: number, kg: number, otherKg: number): Effect {
  // Reduced mass normalized to a pair of 1200 kg cars.
  const strength = speed * Math.sqrt(kg * otherKg / (kg + otherKg) / 600);
  return strength < 4 ? 'light' : strength < 10 ? 'medium' : 'heavy';
}

// Rubber resonates at two slightly different wheel speeds. Bandwidth and playback
// rate then follow the car. Fade the tonal component at the loop boundary.
function texture(ctx: AudioContext, noise: AudioBuffer, id: Loop) {
  if (id === 'road' || id === 'wind') return noise;
  const input = noise.getChannelData(0);
  const buf = ctx.createBuffer(1, input.length, ctx.sampleRate);
  const data = buf.getChannelData(0);
  let a = 0, b = 0;
  for (let i = 0; i < data.length; i++) {
    const t = i / ctx.sampleRate;
    const fade = Math.min(1, t * 24, (buf.duration - t) * 24);
    const w = input[i];
    const wobble = Math.sin(17*t) + .6*Math.sin(31*t) + .18*Math.sin(173*t);
    if (id === 'tires' || id === 'brake') {
      const base = id === 'tires' ? 940 : 765;
      a += tau * base * (1 + .055*wobble + .22*w) / ctx.sampleRate;
      b += tau * base * (1.085 + .04*Math.sin(22*t) + .16*w) / ctx.sampleRate;
      const rubber = .09*Math.sin(a) + .058*Math.sin(b) + .035*Math.sin(2*a);
      data[i] = .65*w + fade * rubber * (id === 'tires' ? 1 : .63) * (.8 + .18*wobble);
    } else if (id === 'scrape') {
      data[i] = w*.72 + fade * Math.max(0, Math.sin(147*t) + .4*wobble)
        * (.25*Math.sin(10233*t + 4*wobble) + .13*Math.sin(14900*t + w));
    } else if (id === 'damaged') {
      const knock = (t * 9) % 1;
      data[i] = w*.55 + fade * Math.exp(-knock*6) * (.45*Math.sin(1387*t) + w);
    } else {
      data[i] = w*(.56 + .18*wobble) + fade * (.048*Math.sin(422*t) + .025*Math.sin(673*t + 3*wobble));
    }
  }
  return buf;
}

// Render a short mono transient once per timbre. No random calls into the race RNG.
function render(ctx: AudioContext, id: Effect, variant: number) {
  const fly = id === 'nearBullet' || id === 'nearMissile' || id === 'passing';
  const motor = id === 'engine' || id === 'rivals' || id === 'pack';
  const metal = id === 'bulletHit' || id === 'ricochet';
  const large = id === 'heavy' || id === 'wreck';
  const duration = motor ? 1.2 : id === 'nearBullet' ? .155 : fly ? .69 : large ? .61 : metal ? .23 : .36;
  const buf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * duration), ctx.sampleRate);
  const data = buf.getChannelData(0);
  let smooth = 0, phase = 0;
  const pitch = [1, .81, 1.26, .68][variant];
  const hz = metal ? (id === 'ricochet' ? 2730 : 1310) * pitch :
    id === 'wall' ? 173 : id === 'wreck' ? 102 : id === 'light' ? 294 : large ? 72 : 119;
  for (let i = 0; i < data.length; i++) {
    const t = i / ctx.sampleRate, u = t / duration;
    const w = Math.random() * 2 - 1;
    smooth += .14 * (w - smooth);
    const fade = Math.min(1, t * 1600, (duration - t) * 120);
    if (fly || motor) {
      const f = motor ? 80 + 125 * u : id === 'passing' ? 162 : id === 'nearMissile' ? 395 : 1960 * pitch;
      phase += tau / ctx.sampleRate * f * (motor ? 1 : 1 - .28 * Math.tanh(7 * (u - .43)));
      const wave = Math.sin(phase) + .52 * Math.sin(phase * 2) + .23 * Math.sin(phase * 3);
      const air = id === 'nearBullet' ? w - smooth : smooth * 2 + w * .15;
      data[i] = Math.sin(Math.PI * u) ** 2 * (motor ? .105 * wave : .34 * air + .12 * wave);
    } else {
      phase += tau * hz / ctx.sampleRate * (id === 'ricochet' ? 1.28 - .8 * u : 1 + .48 * Math.exp(-t * 110));
      const ring = Math.sin(phase) + .49 * Math.sin(phase * 2.72) + .27 * Math.sin(phase * 4.15);
      const crack = (metal ? w - smooth : smooth + w * .24) * Math.exp(-t * (metal ? 73 : 29));
      const glass = large || id === 'wall' ? (w - smooth) * Math.max(0, Math.sin(136*t) * Math.cos(57*t)) : 0;
      data[i] = fade * (.56 * crack + .235 * ring * Math.exp(-u * 6) + .31 * glass * Math.exp(-u * 3));
    }
  }
  return buf;
}

export class TrackFx {
  private layers = new Map<Loop, Layer>();
  private cache = new Map<string, AudioBuffer>();
  private counts = new Map<Effect, number>();
  private last = new Map<Effect, number>();
  private active = new Set<AudioBufferSourceNode>();
  private passed = new WeakSet<object>();
  private offsets = new Map<string, number>();
  private following?: string;

  constructor(private ctx: AudioContext, private noise: AudioBuffer, private clank: () => AudioBuffer | null | undefined) {
    for (const id of loops) this.layers.set(id, this.layer(id));
  }

  private output(id: Effect) {
    const bus = id === 'wind' || id === 'city' ? 'ambience' :
      ['engine', 'rivals', 'pack', 'passing', ...loops].includes(id) ? 'engines' : 'combat';
    return effectMix.input(id, audioMixer.getBus(bus)!);
  }

  private layer(id: Loop): Layer {
    const source = this.ctx.createBufferSource(), filter = this.ctx.createBiquadFilter(), volume = this.ctx.createGain();
    source.buffer = this.layers.get(id)?.source.buffer ?? texture(this.ctx, this.noise, id);
    source.loop = true;
    filter.type = id === 'wind' || id === 'city' ? 'lowpass' : 'bandpass';
    filter.Q.value = id === 'tires' ? 2.4 : id === 'brake' ? 2.8 : id === 'damaged' ? 2 : .8;
    volume.gain.value = 0;
    source.connect(filter).connect(volume).connect(this.output(id));
    source.start(0, Math.random() * this.noise.duration);
    return { source, filter, volume };
  }

  private drive(id: Loop, level: number, hz: number, rate = 1) {
    const { volume, filter, source } = this.layers.get(id)!;
    const now = this.ctx.currentTime;
    volume.gain.setTargetAtTime(level, now, id === 'scrape' ? .035 : .075);
    filter.frequency.setTargetAtTime(hz, now, .055);
    source.playbackRate.setTargetAtTime(rate, now, .09);
  }

  silence() {
    for (const {volume} of this.layers.values()) volume.gain.setTargetAtTime(0, this.ctx.currentTime, .06);
    this.following = undefined;
    this.offsets.clear();
  }

  reset() {
    this.silence();
    this.last.clear();
    this.passed = new WeakSet();
    for (const src of this.active) src.stop();
    this.active.clear();
  }

  update(r: RacerState | null, state: RaceState) {
    if (!r && this.following !== undefined) this.silence();
    this.drive('city', r ? .26 : .39, 315, .71);
    if (!r) return;
    const v = unit(r.speedMps / 68), oil = unit(r.oilOnTires);
    const drift = r.spinTimer > 0 ? 1 : Math.max(unit((Math.abs(r.slipAngle) - .12) * 3.3),
      r.status === 'DRIFT' || r.status === 'SHOW DRIFT' ? .48 : 0);
    const shoulder = Math.abs(r.lateralOffset) > state.track.trackWidth * .5 - .45;
    this.drive('road', (shoulder ? .93 : .49) * v, (shoulder ? 420 : 140) + 255*v, .54 + v);
    this.drive('wind', .59 * v*v, 175 + v * 755, .68 + v*.5);
    const tireRate = .81 + v*.35 + drift*.16 - oil*.25;
    this.drive('tires', (.58 * drift + .09 * oil) * unit(v*4), 1030*tireRate, tireRate);
    this.drive('brake', .47 * unit((r.brakeInput - .52)*2.2) * unit(v*2), 670 + 340*v, .82 + .4*v);
    this.drive('scrape', state.scraping?.has(r.id) ? .77 * unit(v*3) : 0, 1310 + 1160*v, 1 + v);
    const critical = r.hp < r.maxHp * .24;
    const pulse = Math.sin(this.ctx.currentTime * (21 + 12*v));
    this.drive('damaged', critical ? .15 + .52 * Math.max(0, pulse) : 0, 175 + 105*v, .7 + v);
    if (this.following !== r.id) {
      this.offsets.clear();
      this.following = r.id;
    }
    for (const other of state.racers) {
      if (other === r || !other.alive || other.finished) continue;
      const gap = other.totalDistance - r.totalDistance, prev = this.offsets.get(other.id);
      this.offsets.set(other.id, gap);
      const delta = Math.abs(other.speedMps - r.speedMps);
      if (prev !== undefined && (prev < 0) !== (gap < 0) && delta > 4 && Math.hypot(other.x-r.x, other.z-r.z) < 10) {
        this.play('passing', Math.sign(other.lateralOffset - r.lateralOffset)*.65, unit(delta / 15));
      }
    }
  }

  nearby(r: RacerState, state: RaceState) {
    for (const p of state.projectiles) {
      if (p.ownerId === r.id || this.passed.has(p)) continue;
      const dx = p.x-r.x, dz = p.z-r.z, vx = p.vx-r.vx, vz = p.vz-r.vz;
      // Closest point on the last short segment, even when a bullet skips across the camera.
      const dt = (dx*vx + dz*vz) / Math.max(1, vx*vx + vz*vz);
      if (dt < 0 || dt > Math.min(.11, p.age)) continue;
      const x = dx-vx*dt, z = dz-vz*dt;
      const d = Math.hypot(x,z);
      if (d > (p.kind === 'bullet' ? 4 : 6)) continue;
      this.passed.add(p);
      this.play(p.kind === 'bullet' ? 'nearBullet' : 'nearMissile',
        Math.sign(x * Math.cos(r.heading) - z * Math.sin(r.heading))*.72, 1-d*.08);
    }
  }

  preview(id: Effect) {
    if (!loops.includes(id as Loop)) return this.play(id, 0, 1, true);
    const key = id as Loop;
    const { filter, volume, source } = this.layer(key);
    const t = this.ctx.currentTime;
    filter.frequency.value = {road:315, wind:800, city:315, tires:1080, brake:820, scrape:2100, damaged:247}[key];
    if (id === 'tires' || id === 'brake') {
      source.playbackRate.setValueAtTime(1.16, t);
      source.playbackRate.linearRampToValueAtTime(.83, t + 1);
    }
    volume.gain.setValueAtTime(0, t);
    volume.gain.linearRampToValueAtTime(key === 'city' ? .36 : .5, t + .12);
    volume.gain.setTargetAtTime(0, t + .92, .06);
    source.stop(t + 1.35);
  }

  play(id: Effect, pan: number, level: number, preview = false) {
    const t = this.ctx.currentTime;
    const gap = id === 'bulletHit' ? .055 : id === 'passing' ? .6 : id === 'wall' ? .28 : .13;
    if (this.active.size >= 12 || !effectMix.gain(id) || (!preview && t - (this.last.get(id) ?? -1) < gap)) return;
    this.last.set(id, t);
    const n = this.counts.get(id) ?? 0;
    this.counts.set(id, n + 1);
    const variant = n % (variants[id] ?? 1), key = id + variant;
    let buf = this.cache.get(key);
    if (!buf) this.cache.set(key, buf = render(this.ctx, id, variant));
    const spatial = this.ctx.createStereoPanner(), volume = this.ctx.createGain();
    spatial.pan.value = Math.max(-1, Math.min(1, pan));
    volume.gain.value = level;
    spatial.connect(volume).connect(this.output(id));
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = .96 + Math.random()*.08;
    src.connect(spatial);
    this.active.add(src);
    src.onended = () => this.active.delete(src);
    src.start();
    // Layer only the short metallic attack from the game's existing mine mechanism.
    const metal = (id === 'heavy' || id === 'wreck') && this.clank();
    if (metal) {
      const click = this.ctx.createBufferSource(), trim = this.ctx.createGain();
      click.buffer = metal;
      click.playbackRate.value = .81;
      trim.gain.value = .24;
      trim.gain.setTargetAtTime(0, t+.06, .025);
      click.connect(trim).connect(spatial);
      click.start(t, 0, .17);
    }
  }
}
