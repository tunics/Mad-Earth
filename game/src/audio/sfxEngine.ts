/**
 * MAD EARTH — Spatial Anti-Cacophony SFX Engine (Phase A3)
 *
 * Hybrid drop-in design:
 * - Automatically detects and loads real .ogg/.mp3 samples placed in `game/public/audio/sfx/...`
 * - Falls back cleanly to calibrated Web Audio procedural synthesis when files are not present
 *
 * Anti-cacophony rules:
 * - Follow camera: 1 focused car (100%) + up to 3 nearest rivals (<=30%, stereo panned, low-passed)
 * - Overview (zoom-out) camera: smooth crossfade to 1 single pack-engine ambience bed
 * - Player/focused weapons: 100% dry & crisp; rival weapons: rate-limited, low-passed (1.4kHz) + distant echo
 * - Car explosions & 8K Replays: always audible on the 'replay' bus
 * - Start/finish crowd cheer: only in follow-cam when crossing start/finish zone
 * - Driver death fallback: seamlessly shifts focus to surviving teammate, leader, or overview bed
 */

import { audioMixer } from './audioMixer';
import type { CarArchetypeId, RaceState, RacerState } from '../sim/types';

export interface SfxFrameContext {
  state: RaceState;
  followMode: boolean;
  followRacerId: string | null;
  playerTeamId: string | null;
  paused: boolean;
  inReplay: boolean;
}

type SfxKey =
  | 'engine_standard'
  | 'engine_interceptor'
  | 'engine_tank'
  | 'engine_showcar'
  | 'engine_pack_bed'
  | 'tire_screech'
  | 'gun_01'
  | 'gun_02'
  | 'gun_03'
  | 'missile_launch'
  | 'mine_drop'
  | 'explosion_small'
  | 'explosion_big_01'
  | 'explosion_big_02'
  | 'crowd_passby'
  | 'weapons_siren';

const SFX_PATHS: Record<SfxKey, string> = {
  engine_standard: './audio/sfx/engines/engine_standard_loop',
  engine_interceptor: './audio/sfx/engines/engine_interceptor_loop',
  engine_tank: './audio/sfx/engines/engine_tank_loop',
  engine_showcar: './audio/sfx/engines/engine_showcar_loop',
  engine_pack_bed: './audio/sfx/engines/engine_pack_bed',
  tire_screech: './audio/sfx/engines/tire_screech_loop',
  gun_01: './audio/sfx/weapons/gun_burst_01',
  gun_02: './audio/sfx/weapons/gun_burst_02',
  gun_03: './audio/sfx/weapons/gun_burst_03',
  missile_launch: './audio/sfx/weapons/missile_launch',
  mine_drop: './audio/sfx/weapons/mine_drop',
  explosion_small: './audio/sfx/explosions/explosion_small',
  explosion_big_01: './audio/sfx/explosions/explosion_car_big_01',
  explosion_big_02: './audio/sfx/explosions/explosion_car_big_02',
  crowd_passby: './audio/sfx/ambience/crowd_passby',
  weapons_siren: './audio/sfx/ambience/weapons_unlocked_siren',
};

interface EngineSlot {
  gain: GainNode;
  filter: BiquadFilterNode;
  panner: StereoPannerNode;
  // Procedural fallback nodes
  oscA: OscillatorNode;
  oscB: OscillatorNode;
  procGain: GainNode;
  // Optional real sample loop
  sampleSource: AudioBufferSourceNode | null;
  sampleArchetype: CarArchetypeId | null;
  sampleGain: GainNode;
}

interface PackBedNodes {
  gain: GainNode;
  filter: BiquadFilterNode;
  oscA: OscillatorNode;
  oscB: OscillatorNode;
  noiseSrc: AudioBufferSourceNode;
  sampleSrc: AudioBufferSourceNode | null;
}

interface TireNodes {
  gain: GainNode;
  filter: BiquadFilterNode;
  src: AudioBufferSourceNode;
}

interface DistantEchoChain {
  input: GainNode;
  lowpass: BiquadFilterNode;
  delay: DelayNode;
  feedback: GainNode;
  wet: GainNode;
  dry: GainNode;
}

const ARCHETYPE_BASE_HZ: Record<CarArchetypeId, { base: number; subRatio: number; type: OscillatorType }> = {
  standard: { base: 64, subRatio: 0.5, type: 'sawtooth' },
  interceptor: { base: 86, subRatio: 1.5, type: 'sawtooth' },
  tank: { base: 44, subRatio: 0.5, type: 'square' },
  showcar: { base: 78, subRatio: 1.0, type: 'sawtooth' },
};

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function archetypeToSfxKey(arch: CarArchetypeId): SfxKey {
  switch (arch) {
    case 'interceptor':
      return 'engine_interceptor';
    case 'tank':
      return 'engine_tank';
    case 'showcar':
      return 'engine_showcar';
    default:
      return 'engine_standard';
  }
}

/**
 * Simulates a 4-gear RPM sawtooth curve (0..1) from speed (m/s) so engines rev naturally instead of whining linearly.
 */
function computeSimulatedRpm(speedMps: number, topSpeedMps: number): number {
  const ratio = clamp(speedMps / Math.max(20, topSpeedMps), 0, 1.12);
  if (ratio < 0.28) return clamp(0.18 + (ratio / 0.28) * 0.72, 0.15, 0.95);
  if (ratio < 0.54) return clamp(0.38 + ((ratio - 0.28) / 0.26) * 0.56, 0.35, 0.96);
  if (ratio < 0.8) return clamp(0.46 + ((ratio - 0.54) / 0.26) * 0.5, 0.42, 0.98);
  return clamp(0.55 + ((ratio - 0.8) / 0.32) * 0.45, 0.5, 1.0);
}

class SfxEngine {
  private running = false;
  private initializedGraph = false;
  private probedSamples = false;

  private bufferCache = new Map<SfxKey, AudioBuffer | null>();
  private noiseBuffer: AudioBuffer | null = null;

  private engineSlots: EngineSlot[] = [];
  private packBed: PackBedNodes | null = null;
  private tireNodes: TireNodes | null = null;
  private distantChain: DistantEchoChain | null = null;

  // Rate limits & trackers
  private lastRivalGunMs = 0;
  private lastPlayerGunMs = 0;
  private lastRivalMissileMs = 0;
  private lastCrowdLapByRacer = new Map<string, number>();
  private lastBulletsUsed = new Map<string, number>();
  private seenMissileIds = new Set<number>();

  public startRace(): void {
    this.running = true;
    this.lastCrowdLapByRacer.clear();
    this.lastBulletsUsed.clear();
    this.seenMissileIds.clear();
    this.ensureGraph();
    if (!this.probedSamples) {
      this.probedSamples = true;
      void this.probeAllSamples();
    }
  }

  public stopRace(): void {
    this.running = false;
    this.silenceContinuous(0.12);
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      data[i] = clamp((b0 + b1 + b2 + white * 0.12) * 1.4, -1, 1);
    }
    this.noiseBuffer = buf;
    return buf;
  }

  private ensureGraph(): boolean {
    const ctx = audioMixer.ensureContext();
    const enginesBus = audioMixer.getBus('engines');
    const combatBus = audioMixer.getBus('combat');
    if (!ctx || !enginesBus || !combatBus) return false;
    if (this.initializedGraph) return true;

    const noiseBuf = this.createNoiseBuffer(ctx);

    // 1. Pre-allocate 4 engine voice slots (0 = focused car, 1..3 = nearest rivals)
    for (let i = 0; i < 4; i++) {
      const gain = ctx.createGain();
      gain.gain.value = 0;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = i === 0 ? 1100 : 850;
      filter.Q.value = 1.6;

      const panner = ctx.createStereoPanner();
      panner.pan.value = 0;

      const procGain = ctx.createGain();
      procGain.gain.value = 1;

      const sampleGain = ctx.createGain();
      sampleGain.gain.value = 0;

      const oscA = ctx.createOscillator();
      oscA.type = 'sawtooth';
      oscA.frequency.value = 60;

      const oscB = ctx.createOscillator();
      oscB.type = 'triangle';
      oscB.frequency.value = 30;

      oscA.connect(procGain);
      oscB.connect(procGain);
      procGain.connect(filter);
      sampleGain.connect(filter);
      filter.connect(panner).connect(gain).connect(enginesBus);

      oscA.start();
      oscB.start();

      this.engineSlots.push({
        gain,
        filter,
        panner,
        oscA,
        oscB,
        procGain,
        sampleSource: null,
        sampleArchetype: null,
        sampleGain,
      });
    }

    // 2. Overview pack-engine ambience bed (rich chorus + road rumble for zoom-out)
    const bedGain = ctx.createGain();
    bedGain.gain.value = 0;
    const bedFilter = ctx.createBiquadFilter();
    bedFilter.type = 'lowpass';
    bedFilter.frequency.value = 540;
    bedFilter.Q.value = 1.1;

    const bedOscA = ctx.createOscillator();
    bedOscA.type = 'sawtooth';
    bedOscA.frequency.value = 72;
    const bedOscB = ctx.createOscillator();
    bedOscB.type = 'sawtooth';
    bedOscB.frequency.value = 89;
    const bedOscGain = ctx.createGain();
    bedOscGain.gain.value = 0.24;

    const bedNoise = ctx.createBufferSource();
    bedNoise.buffer = noiseBuf;
    bedNoise.loop = true;
    const bedNoiseGain = ctx.createGain();
    bedNoiseGain.gain.value = 0.45;

    bedOscA.connect(bedOscGain);
    bedOscB.connect(bedOscGain);
    bedOscGain.connect(bedFilter);
    bedNoise.connect(bedNoiseGain).connect(bedFilter);
    bedFilter.connect(bedGain).connect(enginesBus);

    bedOscA.start();
    bedOscB.start();
    bedNoise.start();

    this.packBed = {
      gain: bedGain,
      filter: bedFilter,
      oscA: bedOscA,
      oscB: bedOscB,
      noiseSrc: bedNoise,
      sampleSrc: null,
    };

    // 3. Tire screech / drift layer
    const tireGain = ctx.createGain();
    tireGain.gain.value = 0;
    const tireFilter = ctx.createBiquadFilter();
    tireFilter.type = 'bandpass';
    tireFilter.frequency.value = 1850;
    tireFilter.Q.value = 5.5;

    const tireSrc = ctx.createBufferSource();
    tireSrc.buffer = noiseBuf;
    tireSrc.loop = true;
    tireSrc.connect(tireFilter).connect(tireGain).connect(enginesBus);
    tireSrc.start();

    this.tireNodes = { gain: tireGain, filter: tireFilter, src: tireSrc };

    // 4. Distant combat chain (lowpass 1.65kHz + short urban echo)
    const input = ctx.createGain();
    const lowpass = ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.value = 1650;
    lowpass.Q.value = 0.7;

    const dry = ctx.createGain();
    dry.gain.value = 0.9;

    const delay = ctx.createDelay(0.5);
    delay.delayTime.value = 0.09;
    const feedback = ctx.createGain();
    feedback.gain.value = 0.24;
    const wet = ctx.createGain();
    wet.gain.value = 0.34;

    input.connect(lowpass);
    lowpass.connect(dry).connect(combatBus);
    lowpass.connect(delay);
    delay.connect(feedback).connect(delay);
    delay.connect(wet).connect(combatBus);

    this.distantChain = { input, lowpass, delay, feedback, wet, dry };
    this.initializedGraph = true;
    return true;
  }

  private async probeAllSamples(): Promise<void> {
    if (typeof fetch === 'undefined') return;
    const ctx = audioMixer.ensureContext();
    if (!ctx) return;

    const entries = Object.entries(SFX_PATHS) as [SfxKey, string][];
    await Promise.all(
      entries.map(async ([key, basePath]) => {
        for (const ext of ['.ogg', '.mp3']) {
          const url = `${basePath}${ext}`;
          try {
            const res = await fetch(url);
            const ct = (res.headers.get('content-type') ?? '').toLowerCase();
            if (!res.ok || (!ct.includes('audio') && !ct.includes('octet-stream') && !ct.includes('ogg') && !ct.includes('mpeg'))) {
              continue;
            }
            const arr = await res.arrayBuffer();
            const decoded = await ctx.decodeAudioData(arr);
            this.bufferCache.set(key, decoded);
            if (key === 'engine_pack_bed') {
              this.attachPackBedSample(decoded);
            }
            return;
          } catch {
            // missing or undecodable optional sample -> procedural fallback remains active
          }
        }
        this.bufferCache.set(key, null);
      })
    );
  }

  private attachPackBedSample(buf: AudioBuffer): void {
    const ctx = audioMixer.ensureContext();
    if (!ctx || !this.packBed) return;
    if (this.packBed.sampleSrc) {
      try {
        this.packBed.sampleSrc.stop();
        this.packBed.sampleSrc.disconnect();
      } catch {
        // ignore
      }
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.connect(this.packBed.gain);
    src.start();
    this.packBed.sampleSrc = src;
  }

  private syncSlotSample(slot: EngineSlot, arch: CarArchetypeId): boolean {
    const buf = this.bufferCache.get(archetypeToSfxKey(arch));
    const ctx = audioMixer.ensureContext();
    if (!buf || !ctx) {
      if (slot.sampleSource) {
        try {
          slot.sampleSource.stop();
          slot.sampleSource.disconnect();
        } catch {
          // ignore
        }
        slot.sampleSource = null;
        slot.sampleArchetype = null;
      }
      slot.procGain.gain.setTargetAtTime(1, ctx?.currentTime ?? 0, 0.05);
      slot.sampleGain.gain.setTargetAtTime(0, ctx?.currentTime ?? 0, 0.05);
      return false;
    }

    if (slot.sampleArchetype !== arch || !slot.sampleSource) {
      if (slot.sampleSource) {
        try {
          slot.sampleSource.stop();
          slot.sampleSource.disconnect();
        } catch {
          // ignore
        }
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      src.connect(slot.sampleGain);
      src.start();
      slot.sampleSource = src;
      slot.sampleArchetype = arch;
    }

    slot.procGain.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
    slot.sampleGain.gain.setTargetAtTime(1, ctx.currentTime, 0.05);
    return true;
  }

  private silenceContinuous(timeConstant = 0.12): void {
    const ctx = audioMixer.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    for (const slot of this.engineSlots) {
      slot.gain.gain.setTargetAtTime(0, now, timeConstant);
    }
    if (this.packBed) {
      this.packBed.gain.gain.setTargetAtTime(0, now, timeConstant);
    }
    if (this.tireNodes) {
      this.tireNodes.gain.gain.setTargetAtTime(0, now, timeConstant);
    }
  }

  /**
   * Called at ~20Hz during live 3D race to update engine pooling, tire screech, crowd pass-by,
   * and continuous gun-burst spatial triggers.
   */
  public updateFrame(frame: SfxFrameContext): void {
    if (!this.running || audioMixer.isSfxMuted()) {
      this.silenceContinuous(0.1);
      return;
    }
    if (!this.ensureGraph()) return;
    const ctx = audioMixer.ensureContext();
    if (!ctx) return;

    const { state, followMode, followRacerId, playerTeamId, paused, inReplay } = frame;
    if (paused || state.finished) {
      this.silenceContinuous(0.12);
      return;
    }

    const now = ctx.currentTime;
    const aliveRacers = state.racers.filter((r) => r.alive);
    if (aliveRacers.length === 0) {
      this.silenceContinuous(0.15);
      return;
    }

    // Resolve focused racer with graceful death fallback:
    // 1) followed racer if alive -> 2) surviving player teammate -> 3) race leader
    let focusRacer: RacerState | null = null;
    if (followMode) {
      const requested = followRacerId ? state.racers.find((r) => r.id === followRacerId) : null;
      if (requested && requested.alive) {
        focusRacer = requested;
      } else if (playerTeamId) {
        focusRacer = aliveRacers.find((r) => r.driver.teamId === playerTeamId) ?? null;
      }
      if (!focusRacer) {
        focusRacer = aliveRacers.reduce((best, r) => (r.totalDistance > best.totalDistance ? r : best), aliveRacers[0]);
      }
    }

    // 1. Update Engine Pool (Follow 1+3 vs Overview Pack Bed)
    if (followMode && focusRacer && !inReplay) {
      // Crossfade out overview bed
      this.packBed?.gain.gain.setTargetAtTime(0, now, 0.2);

      // Slot 0: Focused car (100% presence)
      this.driveEngineSlot(this.engineSlots[0], focusRacer, 0.16, 0, true, now);

      // Slots 1..3: up to 3 nearest alive rivals within 58m (<=30% of focused)
      const neighbors = aliveRacers
        .filter((r) => r.id !== focusRacer!.id)
        .map((r) => {
          const dx = r.x - focusRacer!.x;
          const dz = r.z - focusRacer!.z;
          return { racer: r, dx, dz, dist: Math.hypot(dx, dz) };
        })
        .filter((n) => n.dist < 58)
        .sort((a, b) => a.dist - b.dist)
        .slice(0, 3);

      for (let i = 1; i < 4; i++) {
        const slot = this.engineSlots[i];
        const nb = neighbors[i - 1];
        if (!nb) {
          slot.gain.gain.setTargetAtTime(0, now, 0.14);
          continue;
        }
        const proximity = 1 - clamp(nb.dist / 58, 0, 1);
        const rivalGain = 0.048 * Math.pow(proximity, 1.35); // <= 30% of focused 0.16
        const pan = clamp(nb.dx / 28, -0.85, 0.85);
        this.driveEngineSlot(slot, nb.racer, rivalGain, pan, false, now);
      }

      // Tire screech on focused car drift/hard brake
      if (this.tireNodes) {
        const drifting =
          focusRacer.status === 'DRIFT' ||
          focusRacer.status === 'SHOW DRIFT' ||
          focusRacer.status === 'RODOU!' ||
          Math.abs(focusRacer.slipAngle) > 0.2;
        const hardBrake = focusRacer.isBraking && focusRacer.speedMps > 26;
        const screechTarget =
          drifting ? clamp(Math.abs(focusRacer.slipAngle) * 0.11, 0.025, 0.075) : hardBrake ? 0.028 : 0;
        this.tireNodes.gain.gain.setTargetAtTime(screechTarget, now, 0.07);
        this.tireNodes.filter.frequency.setTargetAtTime(1600 + focusRacer.speedMps * 12, now, 0.08);
      }

      // Crowd pass-by when crossing start/finish line in follow-cam
      const nearStartFinish =
        focusRacer.distance < 55 || focusRacer.distance > state.track.totalLength - 55;
      if (nearStartFinish && focusRacer.speedMps > 15) {
        const lastLap = this.lastCrowdLapByRacer.get(focusRacer.id) ?? -1;
        if (lastLap !== focusRacer.lap) {
          this.lastCrowdLapByRacer.set(focusRacer.id, focusRacer.lap);
          this.playCrowdPassby();
        }
      }
    } else {
      // Overview (Zoom Out) or Replay: silence individual slots, run 1 smooth pack ambience bed
      for (const slot of this.engineSlots) {
        slot.gain.gain.setTargetAtTime(0, now, 0.22);
      }
      this.tireNodes?.gain.gain.setTargetAtTime(0, now, 0.12);

      if (this.packBed) {
        const avgSpeed =
          aliveRacers.reduce((acc, r) => acc + r.speedMps, 0) / Math.max(1, aliveRacers.length);
        const norm = clamp(avgSpeed / 70, 0.22, 1);
        const targetGain = this.packBed.sampleSrc ? 0.26 : 0.2 * norm;
        this.packBed.gain.gain.setTargetAtTime(targetGain, now, 0.22);
        this.packBed.oscA.frequency.setTargetAtTime(56 + norm * 54, now, 0.22);
        this.packBed.oscB.frequency.setTargetAtTime(71 + norm * 66, now, 0.22);
        this.packBed.filter.frequency.setTargetAtTime(300 + norm * 480, now, 0.22);
      }
    }

    // 2. Detect gunfire bursts from racer telemetry (bulletsUsed delta) — allows shootout feel!
    const nowMs = performance.now();
    for (const r of aliveRacers) {
      const prev = this.lastBulletsUsed.get(r.id) ?? r.bulletsUsed;
      if (r.bulletsUsed > prev) {
        this.lastBulletsUsed.set(r.id, r.bulletsUsed);
        const isPrimary =
          (playerTeamId !== null && r.driver.teamId === playerTeamId) ||
          (focusRacer !== null && r.id === focusRacer.id);

        if (isPrimary) {
          if (nowMs - this.lastPlayerGunMs > 150) {
            this.lastPlayerGunMs = nowMs;
            this.playGunBurst(true, 0);
          }
        } else if (nowMs - this.lastRivalGunMs > 140) {
          const dist = focusRacer ? Math.hypot(r.x - focusRacer.x, r.z - focusRacer.z) : 40;
          if (!focusRacer || dist < 150) {
            this.lastRivalGunMs = nowMs;
            this.playGunBurst(false, dist);
          }
        }
      } else if (!this.lastBulletsUsed.has(r.id)) {
        this.lastBulletsUsed.set(r.id, r.bulletsUsed);
      }
    }

    // 3. Detect newly launched missiles directly from state.projectiles so none are ever missed
    for (const proj of state.projectiles) {
      if (proj.kind !== 'missile' || this.seenMissileIds.has(proj.id)) continue;
      this.seenMissileIds.add(proj.id);
      const isPrimary =
        (playerTeamId !== null && proj.ownerTeamId === playerTeamId) ||
        (focusRacer !== null && proj.ownerId === focusRacer.id);
      const dist = focusRacer ? Math.hypot(proj.x - focusRacer.x, proj.z - focusRacer.z) : 40;
      this.playMissileLaunch(isPrimary, dist);
    }
  }

  private driveEngineSlot(
    slot: EngineSlot,
    racer: RacerState,
    targetGain: number,
    pan: number,
    isFocused: boolean,
    now: number
  ): void {
    const topMps = racer.car.topSpeedKmh / 3.6;
    const rpm = computeSimulatedRpm(racer.speedMps, topMps);
    const hasSample = this.syncSlotSample(slot, racer.car.id);

    if (hasSample && slot.sampleSource) {
      const rate = 0.68 + rpm * 1.04;
      slot.sampleSource.playbackRate.setTargetAtTime(rate, now, 0.06);
      slot.filter.frequency.setTargetAtTime(isFocused ? 4800 : 1900, now, 0.08);
    } else {
      const spec = ARCHETYPE_BASE_HZ[racer.car.id] ?? ARCHETYPE_BASE_HZ.standard;
      if (slot.oscA.type !== spec.type) slot.oscA.type = spec.type;
      const freq = spec.base * (0.72 + rpm * 1.65);
      slot.oscA.frequency.setTargetAtTime(freq, now, 0.055);
      slot.oscB.frequency.setTargetAtTime(freq * spec.subRatio, now, 0.055);
      const cutoff = isFocused ? 380 + rpm * 1350 : 280 + rpm * 650;
      slot.filter.frequency.setTargetAtTime(cutoff, now, 0.07);
    }

    slot.panner.pan.setTargetAtTime(pan, now, 0.07);
    slot.gain.gain.setTargetAtTime(targetGain * (0.72 + racer.throttleInput * 0.28), now, 0.07);
  }

  // ---- One-Shot Spatial Combat & Ambience SFX ----

  public playGunBurst(isPrimary: boolean, distanceMeters = 0): void {
    if (audioMixer.isSfxMuted()) return;
    const ctx = audioMixer.ensureContext();
    const combatBus = audioMixer.getBus('combat');
    if (!ctx || !combatBus) return;
    this.ensureGraph();

    const dest = !isPrimary && this.distantChain ? this.distantChain.input : combatBus;
    const distAtten = isPrimary ? 1 : clamp(0.62 - distanceMeters / 340, 0.34, 0.6);

    // Real sample if dropped
    const sampleKeys: SfxKey[] = ['gun_01', 'gun_02', 'gun_03'];
    const available = sampleKeys.map((k) => this.bufferCache.get(k)).filter((b): b is AudioBuffer => !!b);
    if (available.length > 0) {
      const src = ctx.createBufferSource();
      src.buffer = available[Math.floor(Math.random() * available.length)];
      src.playbackRate.value = 0.94 + Math.random() * 0.12;
      const g = ctx.createGain();
      g.gain.value = (isPrimary ? 0.52 : 0.42) * distAtten;
      src.connect(g).connect(dest);
      src.start();
      return;
    }

    // Procedural fallback: punchy machine-gun burst with percussive gunpowder crack
    const now = ctx.currentTime;
    const shots = isPrimary ? 4 : 3;
    const noiseBuf = this.createNoiseBuffer(ctx);
    for (let i = 0; i < shots; i++) {
      const t0 = now + i * 0.055;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(195 - (i % 2) * 24 + Math.random() * 18, t0);
      osc.frequency.exponentialRampToValueAtTime(52, t0 + 0.044);
      gain.gain.setValueAtTime(0.13 * distAtten, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.048);
      osc.connect(gain).connect(dest);
      osc.start(t0);
      osc.stop(t0 + 0.052);

      // Percussive crack layer
      const crack = ctx.createBufferSource();
      crack.buffer = noiseBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(isPrimary ? 1800 : 1200, t0);
      bp.Q.value = 0.9;
      const cg = ctx.createGain();
      cg.gain.setValueAtTime(0.14 * distAtten, t0);
      cg.gain.exponentialRampToValueAtTime(0.001, t0 + 0.036);
      crack.connect(bp).connect(cg).connect(dest);
      crack.start(t0, Math.random() * 1.2, 0.04);
    }
  }

  public playMissileLaunch(isPrimary: boolean, distanceMeters = 0): void {
    if (audioMixer.isSfxMuted()) return;
    const nowMs = performance.now();
    if (!isPrimary) {
      if (nowMs - this.lastRivalMissileMs < 180) return;
      this.lastRivalMissileMs = nowMs;
    }
    const ctx = audioMixer.ensureContext();
    const combatBus = audioMixer.getBus('combat');
    if (!ctx || !combatBus) return;
    this.ensureGraph();

    const dest = !isPrimary && this.distantChain ? this.distantChain.input : combatBus;
    const gainScale = isPrimary ? 1 : clamp(0.65 - distanceMeters / 320, 0.38, 0.62);

    const sample = this.bufferCache.get('missile_launch');
    if (sample) {
      const src = ctx.createBufferSource();
      src.buffer = sample;
      const g = ctx.createGain();
      g.gain.value = 0.65 * gainScale;
      src.connect(g).connect(dest);
      src.start();
      return;
    }

    // Procedural rocket whoosh + rising whistle
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(210, now);
    osc.frequency.exponentialRampToValueAtTime(760, now + 0.32);
    gain.gain.setValueAtTime(0.18 * gainScale, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    osc.connect(gain).connect(dest);
    osc.start(now);
    osc.stop(now + 0.4);

    const thruster = ctx.createBufferSource();
    thruster.buffer = this.createNoiseBuffer(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(520, now);
    bp.frequency.exponentialRampToValueAtTime(2200, now + 0.34);
    bp.Q.value = 1.4;
    const tg = ctx.createGain();
    tg.gain.setValueAtTime(0.24 * gainScale, now);
    tg.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
    thruster.connect(bp).connect(tg).connect(dest);
    thruster.start(now, 0, 0.45);
  }

  public playMineDrop(isPrimary: boolean): void {
    if (audioMixer.isSfxMuted()) return;
    const ctx = audioMixer.ensureContext();
    const combatBus = audioMixer.getBus('combat');
    if (!ctx || !combatBus) return;
    this.ensureGraph();

    const dest = !isPrimary && this.distantChain ? this.distantChain.input : combatBus;
    const scale = isPrimary ? 1 : 0.35;

    const sample = this.bufferCache.get('mine_drop');
    if (sample) {
      const src = ctx.createBufferSource();
      src.buffer = sample;
      const g = ctx.createGain();
      g.gain.value = 0.48 * scale;
      src.connect(g).connect(dest);
      src.start();
      return;
    }

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(140, now + 0.14);
    gain.gain.setValueAtTime(0.06 * scale, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain).connect(dest);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  /**
   * Car explosions & Replay impacts are ALWAYS audible (routed to the high-priority 'replay' bus).
   */
  public playExplosion(big = false, isPrimaryOrReplay = true): void {
    if (audioMixer.isSfxMuted()) return;
    const ctx = audioMixer.ensureContext();
    const bus = audioMixer.getBus(big || isPrimaryOrReplay ? 'replay' : 'combat');
    if (!ctx || !bus) return;
    this.ensureGraph();

    const dest = !big && !isPrimaryOrReplay && this.distantChain ? this.distantChain.input : bus;

    const sampleKeys: SfxKey[] = big ? ['explosion_big_01', 'explosion_big_02'] : ['explosion_small'];
    const available = sampleKeys.map((k) => this.bufferCache.get(k)).filter((b): b is AudioBuffer => !!b);
    if (available.length > 0) {
      const src = ctx.createBufferSource();
      src.buffer = available[Math.floor(Math.random() * available.length)];
      src.playbackRate.value = 0.94 + Math.random() * 0.12;
      const g = ctx.createGain();
      g.gain.value = big ? 0.78 : isPrimaryOrReplay ? 0.58 : 0.4;
      src.connect(g).connect(dest);
      src.start();
      return;
    }

    // Procedural explosion with sub-bass punch (also for mines!)
    const now = ctx.currentTime;
    const duration = big ? 0.75 : 0.42;
    const noise = ctx.createBufferSource();
    noise.buffer = this.createNoiseBuffer(ctx);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(big ? 580 : 780, now);
    filter.frequency.exponentialRampToValueAtTime(65, now + duration);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(big ? 0.34 : isPrimaryOrReplay ? 0.26 : 0.17, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    noise.connect(filter).connect(gain).connect(dest);
    noise.start(now);
    noise.stop(now + duration);

    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(big ? 92 : 115, now);
    sub.frequency.exponentialRampToValueAtTime(big ? 28 : 38, now + (big ? 0.45 : 0.24));
    subGain.gain.setValueAtTime(big ? 0.35 : isPrimaryOrReplay ? 0.24 : 0.14, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + (big ? 0.5 : 0.28));
    sub.connect(subGain).connect(dest);
    sub.start(now);
    sub.stop(now + (big ? 0.52 : 0.3));
  }

  public playCrowdPassby(): void {
    if (audioMixer.isSfxMuted()) return;
    const ctx = audioMixer.ensureContext();
    const bus = audioMixer.getBus('ambience');
    if (!ctx || !bus) return;

    const sample = this.bufferCache.get('crowd_passby');
    if (sample) {
      const src = ctx.createBufferSource();
      src.buffer = sample;
      const g = ctx.createGain();
      g.gain.value = 0.42;
      src.connect(g).connect(bus);
      src.start();
      return;
    }

    // Procedural crowd cheer pass-by swell (filtered pink noise)
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.createNoiseBuffer(ctx);
    src.loop = true;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(750, now);
    bp.frequency.linearRampToValueAtTime(1180, now + 1.1);
    bp.frequency.linearRampToValueAtTime(620, now + 2.5);
    bp.Q.value = 1.2;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.09, now + 0.9);
    gain.gain.linearRampToValueAtTime(0.001, now + 2.5);

    src.connect(bp).connect(gain).connect(bus);
    src.start(now);
    src.stop(now + 2.55);
  }

  public playWeaponsUnlocked(): void {
    if (audioMixer.isSfxMuted()) return;
    const ctx = audioMixer.ensureContext();
    const bus = audioMixer.getBus('replay');
    if (!ctx || !bus) return;

    const sample = this.bufferCache.get('weapons_siren');
    if (sample) {
      const src = ctx.createBufferSource();
      src.buffer = sample;
      const g = ctx.createGain();
      g.gain.value = 0.55;
      src.connect(g).connect(bus);
      src.start();
      return;
    }

    const now = ctx.currentTime;
    for (let i = 0; i < 2; i++) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(340, now + i * 0.24);
      osc.frequency.linearRampToValueAtTime(660, now + i * 0.24 + 0.18);
      gain.gain.setValueAtTime(0.09, now + i * 0.24);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.24 + 0.22);
      osc.connect(gain).connect(bus);
      osc.start(now + i * 0.24);
      osc.stop(now + i * 0.24 + 0.23);
    }
  }
}

export const sfxEngine = new SfxEngine();
