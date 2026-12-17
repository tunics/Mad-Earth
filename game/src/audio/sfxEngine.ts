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
  cameraFocus?: { x: number; z: number; zoomDist: number } | null;
}

type SfxKey =
  | 'engine_standard'
  | 'engine_interceptor'
  | 'engine_tank'
  | 'engine_showcar'
  | 'engine_pack_bed'
  | 'tire_screech'
  | 'gun_shot_pack'
  | 'gun_shot_01'
  | 'gun_shot_02'
  | 'gun_shot_03'
  | 'missile_launch'
  | 'mine_drop'
  | 'explosion_small'
  | 'explosion_big_01'
  | 'explosion_big_02'
  | 'explosion_big_03'
  | 'crowd_passby'
  | 'weapons_siren';

const SFX_PATHS: Record<SfxKey, string> = {
  engine_standard: './audio/sfx/engines/engine_standard_loop',
  engine_interceptor: './audio/sfx/engines/engine_interceptor_loop',
  engine_tank: './audio/sfx/engines/engine_tank_loop',
  engine_showcar: './audio/sfx/engines/engine_showcar_loop',
  engine_pack_bed: './audio/sfx/engines/engine_pack_bed',
  tire_screech: './audio/sfx/engines/tire_screech_loop',
  gun_shot_pack: './audio/sfx/weapons/gun_shot_pack',
  gun_shot_01: './audio/sfx/weapons/gun_shot_01',
  gun_shot_02: './audio/sfx/weapons/gun_shot_02',
  gun_shot_03: './audio/sfx/weapons/gun_shot_03',
  missile_launch: './audio/sfx/weapons/missile_launch',
  mine_drop: './audio/sfx/weapons/mine_drop',
  explosion_small: './audio/sfx/explosions/explosion_small',
  explosion_big_01: './audio/sfx/explosions/explosion_car_big_01',
  explosion_big_02: './audio/sfx/explosions/explosion_car_big_02',
  explosion_big_03: './audio/sfx/explosions/explosion_car_big_03',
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
  highpass: BiquadFilterNode;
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

interface RacerGunTracker {
  lastBullets: number;
  lastShotMs: number;
}

interface GunTakeSlice {
  start: number;
  dur: number;
}

class SfxEngine {
  private running = false;
  private initializedGraph = false;
  private probedSamples = false;

  private bufferCache = new Map<SfxKey, AudioBuffer | null>();
  private gunPackTakes: GunTakeSlice[] = [];
  private gunTakeCursor = 0;
  private noiseBuffer: AudioBuffer | null = null;

  private engineSlots: EngineSlot[] = [];
  private packBed: PackBedNodes | null = null;
  private tireNodes: TireNodes | null = null;
  private distantChain: DistantEchoChain | null = null;

  // Rate limits & trackers
  private activeGunVoices = 0;
  private lastRivalMissileMs = 0;
  private lastCrowdLapByRacer = new Map<string, number>();
  private gunTrackers = new Map<string, RacerGunTracker>();
  private seenMissileIds = new Set<number>();

  public startRace(): void {
    this.running = true;
    this.activeGunVoices = 0;
    this.lastCrowdLapByRacer.clear();
    this.gunTrackers.clear();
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

    // 4. Distant combat chain (band-limited 260Hz..1.1kHz + pronounced urban street echo)
    const input = ctx.createGain();
    const highpass = ctx.createBiquadFilter();
    highpass.type = 'highpass';
    highpass.frequency.value = 260;
    highpass.Q.value = 0.7;

    const lowpass = ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.value = 1100;
    lowpass.Q.value = 0.75;

    const dry = ctx.createGain();
    dry.gain.value = 0.72;

    const delay = ctx.createDelay(0.6);
    delay.delayTime.value = 0.145;
    const feedback = ctx.createGain();
    feedback.gain.value = 0.35;
    const wet = ctx.createGain();
    wet.gain.value = 0.52;

    input.connect(highpass);
    highpass.connect(lowpass);
    lowpass.connect(dry).connect(combatBus);
    lowpass.connect(delay);
    delay.connect(feedback).connect(delay);
    delay.connect(wet).connect(combatBus);

    this.distantChain = { input, highpass, lowpass, delay, feedback, wet, dry };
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
            if (key === 'gun_shot_pack') {
              this.gunPackTakes = this.detectGunPackTakes(decoded);
            }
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

    // 2. Detect newly launched missiles directly from state.projectiles so none are ever missed
    const camX = frame.cameraFocus?.x ?? focusRacer?.x ?? 0;
    const camZ = frame.cameraFocus?.z ?? focusRacer?.z ?? 0;
    for (const proj of state.projectiles) {
      if (proj.kind !== 'missile' || this.seenMissileIds.has(proj.id)) continue;
      this.seenMissileIds.add(proj.id);
      const isPrimary =
        (playerTeamId !== null && proj.ownerTeamId === playerTeamId) ||
        (focusRacer !== null && proj.ownerId === focusRacer.id);
      const dist = Math.hypot(proj.x - camX, proj.z - camZ);
      this.playMissileLaunch(isPrimary, dist);
    }
  }

  /**
   * Lightweight per-frame (60Hz) 1:1 bullet-to-gunshot trigger so each round fires
   * on the exact visual frame with zero polling jitter (85ms metronome cadence).
   */
  public syncGunfireFrame(frame: SfxFrameContext): void {
    if (!this.running || audioMixer.isSfxMuted() || frame.paused || frame.state.finished) return;
    if (!this.ensureGraph()) return;

    const { state, followMode, followRacerId, playerTeamId } = frame;
    const focusRacer =
      followMode && followRacerId
        ? state.racers.find((r) => r.id === followRacerId && r.alive) ?? null
        : null;
    const camX = frame.cameraFocus?.x ?? focusRacer?.x ?? 0;
    const camZ = frame.cameraFocus?.z ?? focusRacer?.z ?? 0;
    const nowMs = performance.now();

    // Only sort/trigger racers that actually fired a new round this frame
    const firedThisFrame: Array<{ racer: RacerState; dx: number; dist: number; isPlayerCar: boolean }> = [];
    for (const r of state.racers) {
      let trk = this.gunTrackers.get(r.id);
      if (!trk) {
        trk = { lastBullets: r.bulletsUsed, lastShotMs: 0 };
        this.gunTrackers.set(r.id, trk);
        continue;
      }
      if (r.alive && r.bulletsUsed > trk.lastBullets) {
        trk.lastBullets = r.bulletsUsed;
        const dx = r.x - camX;
        const dz = r.z - camZ;
        const dist = Math.hypot(dx, dz);
        const isPlayerCar = playerTeamId !== null && r.driver.teamId === playerTeamId;
        firedThisFrame.push({ racer: r, dx, dist, isPlayerCar });
      }
    }

    if (firedThisFrame.length === 0) return;
    firedThisFrame.sort((a, b) => a.dist - b.dist);

    for (const { racer: r, dx, dist, isPlayerCar } of firedThisFrame) {
      const trk = this.gunTrackers.get(r.id)!;
      const pan = clamp(dx / 60, -0.85, 0.85);
      const isFocused = focusRacer !== null && r.id === focusRacer.id;
      const isPriority = isPlayerCar || isFocused;
      const effectiveDist = isPriority ? Math.min(dist, 20) : dist;
      // Each shot rings for ~2.3s (natural street echo), so 1 burst = ~12 concurrent tails!
      // Cap at 48 total voices (priority player/focused car is NEVER dropped by rival gunfire).
      const voiceOk = isPriority ? this.activeGunVoices < 64 : this.activeGunVoices < 48;
      if (effectiveDist < 205 && nowMs - trk.lastShotMs >= 52 && voiceOk) {
        trk.lastShotMs = nowMs;
        this.playSingleGunShot(effectiveDist, pan, isPriority);
      }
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

  private findTransientNear(buf: AudioBuffer, approxSec: number, searchWindow = 1.0): number {
    const ch = buf.getChannelData(0);
    const sr = buf.sampleRate;
    const startIdx = Math.max(0, Math.floor((approxSec - searchWindow * 0.5) * sr));
    const endIdx = Math.min(ch.length - 1, Math.floor((approxSec + searchWindow) * sr));
    for (let i = startIdx; i < endIdx; i += 8) {
      if (Math.abs(ch[i]) > 0.08) {
        return Math.max(0, (i - 48) / sr);
      }
    }
    return approxSec;
  }

  private detectGunPackTakes(buf: AudioBuffer): GunTakeSlice[] {
    if (buf.duration > 20) {
      const t1 = this.findTransientNear(buf, 16.75, 1.0);
      const t2 = this.findTransientNear(buf, 20.95, 1.0);
      const t3 = this.findTransientNear(buf, 24.85, 1.0);
      return [
        { start: t1, dur: Math.min(2.6, Math.max(1.5, t2 - t1 - 0.12)) },
        { start: t2, dur: Math.min(2.6, Math.max(1.5, t3 - t2 - 0.12)) },
        { start: t3, dur: Math.min(2.8, Math.max(1.5, buf.duration - t3)) },
      ];
    }
    const t0 = this.findTransientNear(buf, 0.05, 0.5);
    return [{ start: t0, dur: Math.max(0.2, buf.duration - t0) }];
  }

  /**
   * Plays one complete single gunshot (including its full natural street echo tail, zero hard cuts!)
   * with continuous camera-distance attenuation, stereo pan, and progressive dry->echo routing.
   */
  public playSingleGunShot(distanceMeters = 0, pan = 0, isPlayerBoost = false): void {
    if (audioMixer.isSfxMuted()) return;
    const ctx = audioMixer.ensureContext();
    const combatBus = audioMixer.getBus('combat');
    if (!ctx || !combatBus) return;
    this.ensureGraph();

    const prox = 1 - clamp(distanceMeters / 205, 0, 1);
    const volScale = clamp(Math.pow(prox, 1.15) * (isPlayerBoost ? 0.72 : 0.56), 0.12, 0.78);
    const echoMix = clamp((distanceMeters - 15) / 110, 0.08, 0.9);
    const dryMix = 1 - echoMix * 0.65;

    const now = ctx.currentTime;
    const panner = ctx.createStereoPanner();
    panner.pan.value = clamp(pan, -0.85, 0.85);

    const dryGain = ctx.createGain();
    dryGain.gain.value = dryMix;
    panner.connect(dryGain).connect(combatBus);

    if (this.distantChain) {
      const wetGain = ctx.createGain();
      wetGain.gain.value = echoMix;
      panner.connect(wetGain).connect(this.distantChain.input);
    }

    // 1. Approved gun_shot_pack (3 full single-shot takes with natural street echo)
    const packBuf = this.bufferCache.get('gun_shot_pack');
    if (packBuf && this.gunPackTakes.length > 0) {
      const take = this.gunPackTakes[this.gunTakeCursor % this.gunPackTakes.length];
      this.gunTakeCursor++;

      this.activeGunVoices++;
      const src = ctx.createBufferSource();
      src.buffer = packBuf;
      src.playbackRate.value = 0.99 + Math.random() * 0.02;

      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 95;

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.001, now);
      env.gain.linearRampToValueAtTime(volScale, now + 0.004);
      env.gain.setValueAtTime(volScale, now + Math.max(0.1, take.dur - 0.15));
      env.gain.linearRampToValueAtTime(0.001, now + take.dur);

      src.connect(hp).connect(env).connect(panner);
      src.onended = () => {
        this.activeGunVoices = Math.max(0, this.activeGunVoices - 1);
      };
      src.start(now, take.start, take.dur);
      return;
    }

    // 2. Optional standalone gun_shot_01..03 files
    const shotKeys: SfxKey[] = ['gun_shot_01', 'gun_shot_02', 'gun_shot_03'];
    const dedicatedShots = shotKeys
      .map((k) => this.bufferCache.get(k))
      .filter((b): b is AudioBuffer => !!b);

    if (dedicatedShots.length > 0) {
      this.activeGunVoices++;
      const chosen = dedicatedShots[this.gunTakeCursor % dedicatedShots.length];
      this.gunTakeCursor++;
      const src = ctx.createBufferSource();
      src.buffer = chosen;
      src.playbackRate.value = 0.99 + Math.random() * 0.02;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 95;
      const env = ctx.createGain();
      env.gain.value = volScale;
      src.connect(hp).connect(env).connect(panner);
      src.onended = () => {
        this.activeGunVoices = Math.max(0, this.activeGunVoices - 1);
      };
      src.start(now);
      return;
    }

    // 3. Procedural single-shot fallback
    this.activeGunVoices++;
    const osc = ctx.createOscillator();
    const og = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(195 + Math.random() * 24, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.048);
    og.gain.setValueAtTime(0.14 * volScale, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    osc.connect(og).connect(panner);
    osc.start(now);
    osc.stop(now + 0.06);

    const crack = ctx.createBufferSource();
    crack.buffer = this.createNoiseBuffer(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1650 - distanceMeters * 4, now);
    bp.Q.value = 0.9;
    const cg = ctx.createGain();
    cg.gain.setValueAtTime(0.16 * volScale, now);
    cg.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    crack.connect(bp).connect(cg).connect(panner);
    crack.onended = () => {
      this.activeGunVoices = Math.max(0, this.activeGunVoices - 1);
    };
    crack.start(now, Math.random() * 1.2, 0.05);
  }

  /**
   * Backward-compatible manual burst trigger (used by Camarote manual fire button).
   */
  public playGunBurst(isPrimary: boolean, distanceMeters = 0): void {
    const d = isPrimary ? 0 : distanceMeters;
    this.playSingleGunShot(d, 0, isPrimary);
    window.setTimeout(() => this.playSingleGunShot(d, 0, isPrimary), 85);
    window.setTimeout(() => this.playSingleGunShot(d, 0, isPrimary), 170);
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

    const sampleKeys: SfxKey[] = big ? ['explosion_big_01', 'explosion_big_02', 'explosion_big_03'] : ['explosion_small'];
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
