/**
 * MAD EARTH — Central Web Audio Mixer
 *
 * Single shared AudioContext with:
 * - Master limiter (DynamicsCompressorNode) to prevent clipping during explosions + voice + music
 * - 6 independent buses: voice, replay, combat, engines, ambience, music
 * - Automatic smooth ducking when Narrator/Radio speaks or TV Replay 8K is active
 * - LocalStorage persistence for user volume preferences
 */

export type AudioBusId = 'voice' | 'replay' | 'combat' | 'engines' | 'ambience' | 'music';

export interface AudioVolumes {
  master: number;
  voice: number;
  replay: number;
  combat: number;
  engines: number;
  ambience: number;
  music: number;
}

const STORAGE_KEY = 'mad_earth_audio_prefs';

const DEFAULT_VOLUMES: AudioVolumes = {
  master: 0.9,
  voice: 1.0,
  replay: 1.0,
  combat: 0.85,
  engines: 0.78,
  ambience: 0.65,
  music: 0.34,
};

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0));
}

class AudioMixer {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private busGains = new Map<AudioBusId, GainNode>();

  private muted = false;
  private voiceDuckActive = false;
  private replayDuckActive = false;
  private volumes: AudioVolumes = { ...DEFAULT_VOLUMES };

  constructor() {
    this.loadPrefs();
  }

  private loadPrefs(): void {
    if (typeof window === 'undefined') return;
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<AudioVolumes & { muted?: boolean }>;
      if (typeof parsed.muted === 'boolean') this.muted = parsed.muted;
      for (const key of Object.keys(DEFAULT_VOLUMES) as (keyof AudioVolumes)[]) {
        if (typeof parsed[key] === 'number') {
          this.volumes[key] = clamp01(parsed[key]!);
        }
      }
    } catch {
      // ignore storage errors
    }
  }

  private savePrefs(): void {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ ...this.volumes, muted: this.muted })
      );
    } catch {
      // ignore storage errors
    }
  }

  public ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;

      const ctx = new AudioCtx();
      this.ctx = ctx;

      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -6;
      limiter.knee.value = 12;
      limiter.ratio.value = 6;
      limiter.attack.value = 0.005;
      limiter.release.value = 0.14;

      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : this.volumes.master;

      master.connect(limiter);
      limiter.connect(ctx.destination);

      this.masterGain = master;

      const busIds: AudioBusId[] = ['voice', 'replay', 'combat', 'engines', 'ambience', 'music'];
      for (const id of busIds) {
        const g = ctx.createGain();
        g.gain.value = this.computeEffectiveBusGain(id);
        g.connect(master);
        this.busGains.set(id, g);
      }
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public unlock(): void {
    this.ensureContext();
  }

  public getBus(id: AudioBusId): GainNode | null {
    this.ensureContext();
    return this.busGains.get(id) ?? null;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    this.savePrefs();
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(muted ? 0 : this.volumes.master, now, 0.03);
    }
  }

  public getVolumes(): AudioVolumes {
    return { ...this.volumes };
  }

  public setVolume(key: keyof AudioVolumes, value: number): void {
    const v = clamp01(value);
    this.volumes[key] = v;
    this.savePrefs();

    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (key === 'master') {
      if (this.masterGain && !this.muted) {
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setTargetAtTime(v, now, 0.04);
      }
      return;
    }
    this.applyBusTargets(0.06);
  }

  /**
   * Ducks music and engines smoothly while Narrator, Commentator, or Driver Radio is speaking.
   */
  public setVoiceDucking(active: boolean): void {
    if (this.voiceDuckActive === active) return;
    this.voiceDuckActive = active;
    this.applyBusTargets(active ? 0.14 : 0.35);
  }

  /**
   * Ducks background engines, distant combat, and music slightly during 8K TV Replays.
   */
  public setReplayDucking(active: boolean): void {
    if (this.replayDuckActive === active) return;
    this.replayDuckActive = active;
    this.applyBusTargets(active ? 0.1 : 0.28);
  }

  private computeEffectiveBusGain(id: AudioBusId): number {
    let gain = this.volumes[id];
    if (this.voiceDuckActive) {
      if (id === 'music') gain *= 0.38;
      else if (id === 'engines') gain *= 0.65;
      else if (id === 'ambience') gain *= 0.55;
    }
    if (this.replayDuckActive) {
      if (id === 'engines') gain *= 0.35;
      else if (id === 'combat') gain *= 0.4;
      else if (id === 'music') gain *= 0.6;
    }
    return gain;
  }

  private applyBusTargets(timeConstant: number): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    for (const [id, node] of this.busGains.entries()) {
      node.gain.cancelScheduledValues(now);
      node.gain.setTargetAtTime(this.computeEffectiveBusGain(id), now, timeConstant);
    }
  }
}

export const audioMixer = new AudioMixer();
