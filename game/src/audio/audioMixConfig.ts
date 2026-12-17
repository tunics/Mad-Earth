import { audioMixer } from './audioMixer';

// Multipliers relative to the original effect envelopes. The siren now feeds ambience (0.70).
export const AUDIO_MIX = {
  siren: .29, missile: .74, gun: 1, mine: 1, explosion: 1, bigExplosion: 1,
  bulletHit: .35, ricochet: .25, nearBullet: .24, nearMissile: .43,
  engine: 1, rivals: 1, pack: 1, damaged: .42, passing: .35,
  tires: .8, brake: .46, road: .15, wind: .20,
  light: .30, medium: .55, heavy: .85, wall: .55, wreck: .55, scrape: .25,
  crowd: 1, city: .16, bonus: 1,
};
export type Effect = keyof typeof AUDIO_MIX;
export const EFFECTS = Object.keys(AUDIO_MIX) as Effect[];
const storageKey = 'mad-earth-sfx-a3c-v1';

function readLevels() {
  const result = { ...AUDIO_MIX };
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || '{}');
    for (const id of EFFECTS) {
      const v = saved[id];
      if (Number.isFinite(v)) result[id] = Math.max(0, Math.min(1.5, v));
    }
  } catch { /* Storage can be disabled. */ }
  return result;
}

class EffectMix {
  levels = readLevels();
  solo: Effect | null = null;
  muted = new Set<Effect>();
  private taps = new Map<Effect, Map<AudioNode, GainNode>>();

  gain(id: Effect) {
    return (this.solo ? this.solo !== id : this.muted.has(id)) ? 0 : this.levels[id];
  }

  // One fader per effect / destination. Echoes share the same fader as the dry signal.
  input(id: Effect, destination: AudioNode): GainNode {
    let routes = this.taps.get(id);
    if (!routes) this.taps.set(id, routes = new Map());
    let tap = routes.get(destination);
    if (!tap) {
      tap = destination.context.createGain();
      tap.gain.value = this.gain(id);
      tap.connect(destination);
      routes.set(destination, tap);
    }
    return tap;
  }

  private refresh(save = false) {
    for (const [id, routes] of this.taps) for (const tap of routes.values()) {
      tap.gain.setTargetAtTime(this.gain(id), tap.context.currentTime, .015);
    }
    audioMixer.setAuditioning(this.solo !== null);
    if (save) {
      try { localStorage.setItem(storageKey, JSON.stringify(this.levels)); } catch { /* session only */ }
    }
  }

  set(id: Effect, value: number) {
    if (!Number.isFinite(value)) return;
    this.levels[id] = Math.max(0, Math.min(1.5, value));
    this.refresh(true);
  }

  toggleSolo(id: Effect) {
    this.solo = this.solo === id ? null : id;
    this.muted.delete(id);
    this.refresh();
  }

  toggleMute(id: Effect) {
    if (this.solo === id) this.solo = null;
    if (this.muted.has(id)) this.muted.delete(id);
    else this.muted.add(id);
    this.refresh();
  }

  clearAudition(reset = false) {
    this.solo = null;
    this.muted.clear();
    if (reset) this.levels = { ...AUDIO_MIX };
    this.refresh(reset);
  }
}

export const effectMix = new EffectMix();
