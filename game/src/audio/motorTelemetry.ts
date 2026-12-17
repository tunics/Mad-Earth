import { BLOCKS, type EngineParts } from '../sim/carCatalog';
import type { RacerState } from '../sim/types';

const RATIOS = [0, .22, .37, .54, .71, .86, 1];
const BLOCK_ORDER = ['i4','i6','v8','rotary','diesel'] as const;
const TURBOS = ['none','small','large','twin'] as const;
const VALVES = ['blowoff','flutter','silent'] as const;
const PIPES = ['stock','sport','open'] as const;
const SPOOL = { none: 0, small: .22, large: .55, twin: .29 };
const THRESHOLD = { none: 0, small: .12, large: .31, twin: .19 };
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const smooth = (dt: number, seconds: number) => 1 - Math.exp(-dt / seconds);

// Adapter for auditioning presets exported by Engine Lab. No dependency on a DOM or AudioContext.
export function fromLabPreset(data: { version: number; parts: unknown[]; fx: number }) {
  const { parts, version, fx } = data;
  const ranges = [BLOCK_ORDER.length, TURBOS.length, VALVES.length, PIPES.length];
  if (version !== 1 || !Number.isFinite(fx) || fx < 0 || fx > 200 || !Array.isArray(parts)
    || parts.length !== 8 || Array.from(parts).some((v, i) => i < 4
      ? typeof v !== 'number' || !Number.isInteger(v) || v < 0 || v >= ranges[i]
      : typeof v !== 'boolean')) throw new Error('Invalid Engine Lab preset');
  const [b,t,v,p,supercharger,cam,intake,antiLag] = parts as [number,number,number,number,boolean,boolean,boolean,boolean];
  return { engine: { block: BLOCK_ORDER[b], turbo: TURBOS[t], valve: VALVES[v],
    exhaust: PIPES[p], supercharger, cam, intake, antiLag }, fx: fx / 100 };
}

export function virtualRatio(fraction: number) {
  const x = fraction - .90;
  return x <= 0 ? Math.max(0, fraction) : Math.min(.98, .90 + .10 * x / (.10 + x));
}

// Per entry, never per camera slot. Advance only in live mode, without touching RacerState or race RNG.
export class MotorTelemetry {
  gear = 1;
  virtualKmh = 0;
  rpm: number;
  load = 0;
  boost = 0;
  private pedal = 0;
  private shifting = 0;
  private armed = false;
  private cooldown = 0;
  private crackle = 0;
  private shiftEvent = false;
  private valveEvent = 0;
  private popEvent = 0;
  private readonly parts: EngineParts;
  private readonly reference: number;
  private readonly block: typeof BLOCKS[keyof typeof BLOCKS];

  constructor(r: RacerState) {
    this.parts = r.build.engine;
    this.block = BLOCKS[this.parts.block];
    this.reference = r.car.topSpeedKmh;
    this.rpm = this.block.idle;
  }

  step(r: RacerState, dt: number): boolean {
    const p = this.parts;
    const { limit, idle, maxKmh } = this.block;
    const forward = (r.vx * Math.sin(r.heading) + r.vz * Math.cos(r.heading)) * 3.6;
    const reverse = r.reverseTimer > 0;
    const spin = r.spinTimer > 0 || Math.abs(r.slipAngle) > .85;
    const throttle = r.brakeInput > .2 ? 0 : clamp01(r.throttleInput);
    this.pedal += (throttle - this.pedal) * smooth(dt, .1);
    this.shifting = Math.max(0, this.shifting - dt);
    this.cooldown = Math.max(0, this.cooldown - dt);
    const fraction = Math.max(0, forward / this.reference);
    if (reverse) {
      this.gear = -1;
      this.shifting = 0;
    } else if (this.gear < 0) {
      this.gear = 1;
    } else if (!spin && this.shifting === 0) {
      const ratio = fraction / RATIOS[this.gear];
      const previous = this.gear;
      if (this.gear < 6 && ratio > .943 && this.pedal > .25) this.gear++;
      else if (this.gear > 1 && ratio < (this.pedal > .6 ? .48 : .31)) this.gear--;
      if (previous !== this.gear) {
        this.shifting = p.block === 'diesel' ? .34 : .195;
        this.shiftEvent = true;
      }
    }
    const road = reverse ? Math.max(0, -forward / this.reference)
      : this.gear === 6 ? virtualRatio(fraction) : fraction;
    this.virtualKmh = road * maxKmh;
    this.load = this.shifting > 0 ? 0 : this.pedal;
    const u = this.rpm / limit;
    let pop = 0;
    if (this.load > .42) this.armed = true;
    if (this.armed && this.load < .27) {
      this.armed = false;
      if (this.cooldown === 0 && !reverse && !spin) {
        if (p.turbo !== 'none' && p.valve !== 'silent' && this.boost > .09)
          this.valveEvent = Math.min(1.4, this.boost * 1.55);
        if (p.block !== 'diesel' && u > .46 && (p.antiLag || p.exhaust === 'open')) {
          pop = p.antiLag ? .88 : .5;
          this.crackle = p.antiLag ? .34 : 0;
        }
        this.cooldown = .23;
      }
    }
    if (this.crackle > 0) {
      const before = this.crackle;
      this.crackle = Math.max(0, before - dt);
      if ((before > .21 && this.crackle <= .21) || (before > .06 && this.crackle <= .06)) pop = .62;
    }
    if (pop) this.popEvent = pop;
    if (p.turbo !== 'none') {
      const target = clamp01((u - THRESHOLD[p.turbo]) * 2.15) * Math.max(this.load, this.crackle > 0 ? .6 : 0);
      this.boost += (target - this.boost) * smooth(dt, target > this.boost ? SPOOL[p.turbo] : .21);
    }
    const wheelRpm = road / RATIOS[Math.abs(this.gear)] * limit;
    const freeRpm = idle + this.load * (limit - idle) * .78;
    const targetRpm = spin && !reverse ? freeRpm : Math.max(idle + this.load * limit * .085, wheelRpm);
    this.rpm += (Math.min(limit, targetRpm) - this.rpm) * smooth(dt, this.shifting > 0 ? .071 : .092);
    return pop > 0;
  }

  // Each event survives multiple physics ticks, but only until the next audio packet.
  packet(id: string, continuous: boolean, fx = 1.2) {
    const p = this.parts;
    const data = {
      id, shift: continuous && this.shiftEvent, valve: continuous ? this.valveEvent : 0,
      pop: continuous ? this.popEvent : 0,
      controls: {
        id: BLOCK_ORDER.indexOf(p.block), limit: this.block.limit, rpm: this.rpm,
        load: this.load, boost: this.boost, sc: p.supercharger, turbo: p.turbo !== 'none',
        twin: p.turbo === 'twin', flutter: p.valve === 'flutter', pipe: PIPES.indexOf(p.exhaust),
        cam: p.cam, intake: p.intake, vol: .32, fx,
      },
    };
    this.shiftEvent = false;
    this.popEvent = this.valveEvent = 0;
    return data;
  }
}
