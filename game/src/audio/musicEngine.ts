/**
 * Rock n' Roll Racing style Music & Retro UI SFX Engine
 * - Plays 3 selectable styles: 80's Heavy Metal, Blues Rasgadão, Stoner/Doom Metal
 * - Automatically detects and plays real user-supplied MP3/OGG files placed in:
 *     game/public/music/heavy-metal-80s.mp3 (or .ogg)
 *     game/public/music/blues-rasgado.mp3 (or .ogg)
 *     game/public/music/stoner-doom.mp3 (or .ogg)
 * - Falls back seamlessly to zero-dependency Web Audio procedural synth-rock riffs!
 */

export type MusicTrackId = 'heavy-metal-80s' | 'blues-rasgado' | 'stoner-doom';

export interface MusicTrackMeta {
  id: MusicTrackId;
  title: string;
  genre: string;
  bpm: number;
  customUrlBase: string;
}

export const MUSIC_TRACKS: MusicTrackMeta[] = [
  {
    id: 'heavy-metal-80s',
    title: 'Iron Asphalt 84',
    genre: "Heavy Metal 80's",
    bpm: 148,
    customUrlBase: './music/heavy-metal-80s',
  },
  {
    id: 'blues-rasgado',
    title: 'Dust & Nitro Shuffle',
    genre: 'Blues Rasgadão',
    bpm: 112,
    customUrlBase: './music/blues-rasgado',
  },
  {
    id: 'stoner-doom',
    title: 'Fuzz Wasteland',
    genre: 'Stoner / Doom Metal',
    bpm: 84,
    customUrlBase: './music/stoner-doom',
  },
];

// Scale/riff frequencies in Hz
const RIFFS: Record<MusicTrackId, { bass: number[]; lead: number[] }> = {
  'heavy-metal-80s': {
    // Classic E-minor galloping 80s metal riff
    bass: [82.41, 82.41, 82.41, 98.0, 82.41, 82.41, 110.0, 98.0, 82.41, 82.41, 123.47, 110.0, 98.0, 92.5, 82.41, 73.42],
    lead: [329.63, 0, 392.0, 440.0, 329.63, 0, 493.88, 440.0, 392.0, 0, 440.0, 493.88, 587.33, 493.88, 440.0, 392.0],
  },
  'blues-rasgado': {
    // Dirty 12-bar blues shuffle in A
    bass: [110.0, 138.59, 164.81, 185.0, 196.0, 185.0, 164.81, 138.59, 146.83, 185.0, 220.0, 246.94, 164.81, 146.83, 130.81, 110.0],
    lead: [440.0, 0, 523.25, 587.33, 622.25, 587.33, 523.25, 0, 440.0, 392.0, 440.0, 0, 523.25, 440.0, 392.0, 329.63],
  },
  'stoner-doom': {
    // Heavy drop-C sludgy stoner/doom riff
    bass: [65.41, 65.41, 0, 77.78, 87.31, 0, 92.5, 87.31, 65.41, 65.41, 0, 58.27, 65.41, 0, 77.78, 58.27],
    lead: [130.81, 0, 0, 155.56, 174.61, 0, 185.0, 174.61, 130.81, 0, 0, 116.54, 130.81, 0, 0, 116.54],
  },
};

class MusicEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private volume = 0.28;
  private playing = false;
  private currentTrackId: MusicTrackId = 'heavy-metal-80s';
  private timerId: number | null = null;
  private stepIdx = 0;
  private customAudio: HTMLAudioElement | null = null;
  private customProbeCache = new Map<MusicTrackId, string | null>();

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  // ---- Retro Rock n' Roll Racing Menu SFX ("piu piu"!) ----

  public playMenuBlip(): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(760, now);
    osc.frequency.exponentialRampToValueAtTime(1180, now + 0.055);
    gain.gain.setValueAtTime(0.08 * this.volume * 3, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  public playMenuConfirm(): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [520, 780, 1040].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.045);
      gain.gain.setValueAtTime(0.12 * this.volume * 3, now + i * 0.045);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.045 + 0.09);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.045);
      osc.stop(now + i * 0.045 + 0.1);
    });
  }

  public playCashRegister(): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [988, 1318].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.07);
      gain.gain.setValueAtTime(0.12 * this.volume * 3, now + i * 0.07);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.07 + 0.18);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.07);
      osc.stop(now + i * 0.07 + 0.2);
    });
  }

  public playGavel(): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(65, now + 0.14);
    gain.gain.setValueAtTime(0.18 * this.volume * 3, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  // ---- Soundtrack Controls ----

  public getTrackId(): MusicTrackId {
    return this.currentTrackId;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public isPlaying(): boolean {
    return this.playing;
  }

  public getVolume(): number {
    return this.volume;
  }

  public setMuted(m: boolean): void {
    this.muted = m;
    if (this.customAudio) this.customAudio.muted = m;
  }

  public setVolume(v: number): void {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.customAudio) this.customAudio.volume = this.volume;
  }

  public async play(trackId?: MusicTrackId): Promise<void> {
    if (trackId) this.currentTrackId = trackId;
    this.stop();
    this.playing = true;

    // 1. Try custom user MP3/OGG in game/public/music/ first!
    const customUrl = await this.probeCustomAudioUrl(this.currentTrackId);
    if (!this.playing) return;
    if (customUrl && typeof Audio !== 'undefined') {
      try {
        const audio = new Audio(customUrl);
        audio.loop = true;
        audio.volume = this.volume;
        audio.muted = this.muted;
        this.customAudio = audio;
        await audio.play();
        return;
      } catch {
        this.customAudio = null;
      }
    }

    // 2. Fallback to procedural Web Audio rock synth loop
    this.startProceduralLoop(this.currentTrackId);
  }

  public stop(): void {
    this.playing = false;
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
    if (this.customAudio) {
      this.customAudio.pause();
      this.customAudio.currentTime = 0;
      this.customAudio = null;
    }
  }

  public nextTrack(): void {
    const idx = MUSIC_TRACKS.findIndex((t) => t.id === this.currentTrackId);
    const next = MUSIC_TRACKS[(idx + 1) % MUSIC_TRACKS.length];
    this.currentTrackId = next.id;
    if (this.playing) {
      void this.play(next.id);
    }
  }

  private async probeCustomAudioUrl(trackId: MusicTrackId): Promise<string | null> {
    if (this.customProbeCache.has(trackId)) {
      return this.customProbeCache.get(trackId) ?? null;
    }
    const meta = MUSIC_TRACKS.find((t) => t.id === trackId);
    if (!meta || typeof fetch === 'undefined') return null;

    for (const ext of ['.mp3', '.ogg']) {
      const url = `${meta.customUrlBase}${ext}`;
      try {
        const res = await fetch(url, { method: 'HEAD' });
        const ct = res.headers.get('content-type') ?? '';
        if (res.ok && (ct.includes('audio') || ct.includes('octet-stream'))) {
          this.customProbeCache.set(trackId, url);
          return url;
        }
      } catch {
        // ignore missing custom audio file
      }
    }
    this.customProbeCache.set(trackId, null);
    return null;
  }

  private startProceduralLoop(trackId: MusicTrackId): void {
    const meta = MUSIC_TRACKS.find((t) => t.id === trackId) ?? MUSIC_TRACKS[0];
    const riff = RIFFS[trackId];
    const stepMs = Math.round((60000 / meta.bpm) / 2); // Eighth-note grid
    this.stepIdx = 0;

    this.timerId = window.setInterval(() => {
      if (!this.playing || this.muted) return;
      const ctx = this.ensureContext();
      if (!ctx) return;

      const now = ctx.currentTime;
      const i = this.stepIdx % riff.bass.length;
      const bassFreq = riff.bass[i];
      const leadFreq = riff.lead[i];

      // Distorted Power-Chord Guitar / Bass
      if (bassFreq > 0) {
        const osc = ctx.createOscillator();
        const fifth = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();

        osc.type = trackId === 'stoner-doom' ? 'sawtooth' : 'sawtooth';
        fifth.type = 'square';
        osc.frequency.setValueAtTime(bassFreq, now);
        fifth.frequency.setValueAtTime(bassFreq * 1.498, now); // Power fifth!

        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(trackId === 'stoner-doom' ? 520 : 1200, now);

        const dur = (stepMs / 1000) * (trackId === 'stoner-doom' ? 1.45 : 0.9);
        gain.gain.setValueAtTime(this.volume * 0.24, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

        osc.connect(filter);
        fifth.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        fifth.start(now);
        osc.stop(now + dur + 0.02);
        fifth.stop(now + dur + 0.02);
      }

      // Lead Guitar / Blues Lick (every 2nd bar)
      if (leadFreq > 0 && Math.floor(this.stepIdx / 16) % 2 === 1) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = trackId === 'blues-rasgado' ? 'triangle' : 'square';
        osc.frequency.setValueAtTime(leadFreq, now);
        const dur = (stepMs / 1000) * 0.82;
        gain.gain.setValueAtTime(this.volume * 0.11, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + dur + 0.02);
      }

      // Kick / Snare pulse
      if (i % 4 === 0 || (trackId === 'heavy-metal-80s' && i % 2 === 0)) {
        const kick = ctx.createOscillator();
        const kGain = ctx.createGain();
        kick.type = 'sine';
        kick.frequency.setValueAtTime(125, now);
        kick.frequency.exponentialRampToValueAtTime(38, now + 0.09);
        kGain.gain.setValueAtTime(this.volume * 0.28, now);
        kGain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
        kick.connect(kGain);
        kGain.connect(ctx.destination);
        kick.start(now);
        kick.stop(now + 0.11);
      }

      this.stepIdx++;
    }, stepMs);
  }
}

export const musicEngine = new MusicEngine();
