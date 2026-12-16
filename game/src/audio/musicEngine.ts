/**
 * MAD EARTH — Track-Aware Music & Retro UI SFX Engine
 *
 * - Supports dropping real .ogg or .mp3 tracks per circuit in:
 *     game/public/audio/music/<trackFolder>/01.mp3 (or .ogg)
 *     game/public/audio/music/<trackFolder>/02.mp3 (or .ogg)
 *     game/public/audio/music/<trackFolder>/03.mp3 (or .ogg)
 *     (also accepts <trackFolder>_01.mp3 .. <trackFolder>_05.mp3 / .ogg)
 * - When a track has multiple songs, picks one at random (avoiding immediate repeat)
 *   and smoothly chains to another random song if a race outlasts the current song.
 * - Routes all playback through audioMixer's 'music' bus so Voice/Replay auto-ducking
 *   and global mute work seamlessly.
 * - Falls back cleanly to legacy game/public/music/* or zero-dependency procedural rock synth.
 */

import { audioMixer } from './audioMixer';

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

// Scale/riff frequencies in Hz (procedural fallback)
const RIFFS: Record<MusicTrackId, { bass: number[]; lead: number[] }> = {
  'heavy-metal-80s': {
    bass: [82.41, 82.41, 82.41, 98.0, 82.41, 82.41, 110.0, 98.0, 82.41, 82.41, 123.47, 110.0, 98.0, 92.5, 82.41, 73.42],
    lead: [329.63, 0, 392.0, 440.0, 329.63, 0, 493.88, 440.0, 392.0, 0, 440.0, 493.88, 587.33, 493.88, 440.0, 392.0],
  },
  'blues-rasgado': {
    bass: [110.0, 138.59, 164.81, 185.0, 196.0, 185.0, 164.81, 138.59, 146.83, 185.0, 220.0, 246.94, 164.81, 146.83, 130.81, 110.0],
    lead: [440.0, 0, 523.25, 587.33, 622.25, 587.33, 523.25, 0, 440.0, 392.0, 440.0, 0, 523.25, 440.0, 392.0, 329.63],
  },
  'stoner-doom': {
    bass: [65.41, 65.41, 0, 77.78, 87.31, 0, 92.5, 87.31, 65.41, 65.41, 0, 58.27, 65.41, 0, 77.78, 58.27],
    lead: [130.81, 0, 0, 155.56, 174.61, 0, 185.0, 174.61, 130.81, 0, 0, 116.54, 130.81, 0, 0, 116.54],
  },
};

export function resolveTrackMusicFolder(trackId: string): string {
  const lower = trackId.toLowerCase();
  if (lower.includes('paris')) return 'paris';
  if (lower.includes('atacama') || lower.includes('desert')) return 'atacama';
  if (lower.includes('tokyo') || lower.includes('neo')) return 'neotokyo';
  if (lower.includes('scrap') || lower.includes('sp')) return 'spscrap';
  return lower.replace(/[^a-z0-9_-]/g, '') || 'default';
}

class MusicEngine {
  private playing = false;
  private playSessionId = 0;
  private currentTrackId: MusicTrackId = 'heavy-metal-80s';
  private activeSongUrl: string | null = null;
  private timerId: number | null = null;
  private stepIdx = 0;

  private audioEl: HTMLAudioElement | null = null;
  private mediaSource: MediaElementAudioSourceNode | null = null;
  private trackFadeGain: GainNode | null = null;

  private customProbeCache = new Map<MusicTrackId, string | null>();
  private folderProbeCache = new Map<string, string[]>();
  private lastPlayedByFolder = new Map<string, string>();
  private pendingAutoplayRetry: (() => void) | null = null;

  // ---- Retro Rock n' Roll Racing Menu SFX ----

  public playMenuBlip(): void {
    if (audioMixer.isMuted()) return;
    const ctx = audioMixer.ensureContext();
    const bus = audioMixer.getBus('combat');
    if (!ctx || !bus) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(760, now);
    osc.frequency.exponentialRampToValueAtTime(1180, now + 0.055);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    osc.connect(gain).connect(bus);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  public playMenuConfirm(): void {
    if (audioMixer.isMuted()) return;
    const ctx = audioMixer.ensureContext();
    const bus = audioMixer.getBus('combat');
    if (!ctx || !bus) return;
    const now = ctx.currentTime;
    [520, 780, 1040].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.045);
      gain.gain.setValueAtTime(0.11, now + i * 0.045);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.045 + 0.09);
      osc.connect(gain).connect(bus);
      osc.start(now + i * 0.045);
      osc.stop(now + i * 0.045 + 0.1);
    });
  }

  public playCashRegister(): void {
    if (audioMixer.isMuted()) return;
    const ctx = audioMixer.ensureContext();
    const bus = audioMixer.getBus('combat');
    if (!ctx || !bus) return;
    const now = ctx.currentTime;
    [988, 1318].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.07);
      gain.gain.setValueAtTime(0.11, now + i * 0.07);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.07 + 0.18);
      osc.connect(gain).connect(bus);
      osc.start(now + i * 0.07);
      osc.stop(now + i * 0.07 + 0.2);
    });
  }

  public playGavel(): void {
    if (audioMixer.isMuted()) return;
    const ctx = audioMixer.ensureContext();
    const bus = audioMixer.getBus('combat');
    if (!ctx || !bus) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(65, now + 0.14);
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain).connect(bus);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  // ---- Soundtrack Controls ----

  public getTrackId(): MusicTrackId {
    return this.currentTrackId;
  }

  public getActiveSongUrl(): string | null {
    return this.activeSongUrl;
  }

  public isMuted(): boolean {
    return audioMixer.isMuted();
  }

  public isPlaying(): boolean {
    return this.playing;
  }

  public getVolume(): number {
    return audioMixer.getVolumes().music;
  }

  public setMuted(m: boolean): void {
    audioMixer.setMuted(m);
  }

  public setVolume(v: number): void {
    audioMixer.setVolume('music', v);
  }

  /**
   * Plays a random song from `game/public/audio/music/<trackFolder>/` (supports .ogg and .mp3).
   * Avoids repeating the previous song on the same track. Falls back cleanly if no files are dropped yet.
   */
  public async playForTrack(trackId: string): Promise<void> {
    const folder = resolveTrackMusicFolder(trackId);
    const session = ++this.playSessionId;
    this.stopInternal();
    this.playing = true;

    const urls = await this.probeTrackFolder(folder);
    if (!this.playing || session !== this.playSessionId) return;

    if (urls.length > 0) {
      const chosen = this.pickRandomUrl(folder, urls);
      this.lastPlayedByFolder.set(folder, chosen);
      await this.playAudioFile(chosen, session, urls.length === 1, () => {
        if (!this.playing || session !== this.playSessionId) return;
        const nextUrl = this.pickRandomUrl(folder, urls);
        this.lastPlayedByFolder.set(folder, nextUrl);
        void this.playAudioFile(nextUrl, session, false, undefined);
      });
      return;
    }

    // Fallback to legacy single track or procedural synth
    const legacyFallback: MusicTrackId =
      folder === 'atacama' ? 'blues-rasgado' : folder === 'spscrap' ? 'stoner-doom' : 'heavy-metal-80s';
    this.currentTrackId = legacyFallback;
    await this.playLegacyOrProcedural(legacyFallback, session);
  }

  public async play(trackId?: MusicTrackId): Promise<void> {
    if (trackId) this.currentTrackId = trackId;
    const session = ++this.playSessionId;
    this.stopInternal();
    this.playing = true;
    await this.playLegacyOrProcedural(this.currentTrackId, session);
  }

  public stop(): void {
    this.playSessionId++;
    this.stopInternal();
  }

  public nextTrack(): void {
    const idx = MUSIC_TRACKS.findIndex((t) => t.id === this.currentTrackId);
    const next = MUSIC_TRACKS[(idx + 1) % MUSIC_TRACKS.length];
    this.currentTrackId = next.id;
    if (this.playing) {
      void this.play(next.id);
    }
  }

  private stopInternal(): void {
    this.playing = false;
    this.activeSongUrl = null;
    this.clearAutoplayRetry();

    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
    if (this.audioEl) {
      this.audioEl.onended = null;
      this.audioEl.pause();
      this.audioEl.currentTime = 0;
      this.audioEl.src = '';
      this.audioEl = null;
    }
    if (this.mediaSource) {
      try {
        this.mediaSource.disconnect();
      } catch {
        // ignore
      }
      this.mediaSource = null;
    }
    if (this.trackFadeGain) {
      try {
        this.trackFadeGain.disconnect();
      } catch {
        // ignore
      }
      this.trackFadeGain = null;
    }
  }

  private clearAutoplayRetry(): void {
    if (this.pendingAutoplayRetry && typeof window !== 'undefined') {
      window.removeEventListener('pointerdown', this.pendingAutoplayRetry);
      window.removeEventListener('keydown', this.pendingAutoplayRetry);
      this.pendingAutoplayRetry = null;
    }
  }

  private pickRandomUrl(folder: string, urls: string[]): string {
    if (urls.length <= 1) return urls[0];
    const last = this.lastPlayedByFolder.get(folder);
    const pool = last ? urls.filter((u) => u !== last) : urls;
    const list = pool.length > 0 ? pool : urls;
    return list[Math.floor(Math.random() * list.length)];
  }

  private async playAudioFile(
    url: string,
    session: number,
    loop: boolean,
    onEnded?: () => void
  ): Promise<void> {
    if (typeof Audio === 'undefined') return;
    const ctx = audioMixer.ensureContext();
    const musicBus = audioMixer.getBus('music');

    const audio = new Audio(url);
    audio.crossOrigin = 'anonymous';
    audio.loop = loop;
    audio.preload = 'auto';
    this.audioEl = audio;
    this.activeSongUrl = url;

    if (ctx && musicBus) {
      try {
        const src = ctx.createMediaElementSource(audio);
        const fade = ctx.createGain();
        const now = ctx.currentTime;
        fade.gain.setValueAtTime(0.001, now);
        fade.gain.linearRampToValueAtTime(1.0, now + 1.1);
        src.connect(fade).connect(musicBus);
        this.mediaSource = src;
        this.trackFadeGain = fade;
      } catch {
        audio.volume = audioMixer.getVolumes().music;
        audio.muted = audioMixer.isMuted();
      }
    } else {
      audio.volume = audioMixer.getVolumes().music;
      audio.muted = audioMixer.isMuted();
    }

    if (onEnded && !loop) {
      audio.onended = () => {
        if (this.playing && session === this.playSessionId) {
          onEnded();
        }
      };
    }

    const startPlayback = async () => {
      try {
        audioMixer.unlock();
        await audio.play();
      } catch {
        // Browser autoplay policy: retry once on first user gesture
        this.clearAutoplayRetry();
        if (typeof window !== 'undefined' && this.playing && session === this.playSessionId) {
          const retry = () => {
            this.clearAutoplayRetry();
            if (this.playing && session === this.playSessionId && this.audioEl === audio) {
              audioMixer.unlock();
              void audio.play().catch(() => {});
            }
          };
          this.pendingAutoplayRetry = retry;
          window.addEventListener('pointerdown', retry, { once: true });
          window.addEventListener('keydown', retry, { once: true });
        }
      }
    };

    await startPlayback();
  }

  private async playLegacyOrProcedural(trackId: MusicTrackId, session: number): Promise<void> {
    const customUrl = await this.probeCustomAudioUrl(trackId);
    if (!this.playing || session !== this.playSessionId) return;
    if (customUrl) {
      await this.playAudioFile(customUrl, session, true);
      return;
    }
    this.startProceduralLoop(trackId);
  }

  private async urlExistsAudio(url: string): Promise<boolean> {
    if (typeof fetch === 'undefined') return false;
    try {
      const res = await fetch(url, { method: 'HEAD' });
      const ct = (res.headers.get('content-type') ?? '').toLowerCase();
      return res.ok && (ct.includes('audio') || ct.includes('octet-stream') || ct.includes('ogg') || ct.includes('mpeg'));
    } catch {
      return false;
    }
  }

  /**
   * Probes `game/public/audio/music/<folder>/` for 01..05 and <folder>_01..05 in .ogg / .mp3.
   */
  private async probeTrackFolder(folder: string): Promise<string[]> {
    if (this.folderProbeCache.has(folder)) {
      return this.folderProbeCache.get(folder) ?? [];
    }

    const found: string[] = [];
    const prefixes = ['', `${folder}_`];
    const exts = ['.ogg', '.mp3'];

    for (let slot = 1; slot <= 5; slot++) {
      const num = String(slot).padStart(2, '0');
      let matchedForSlot = false;
      for (const prefix of prefixes) {
        for (const ext of exts) {
          const url = `./audio/music/${folder}/${prefix}${num}${ext}`;
          if (await this.urlExistsAudio(url)) {
            found.push(url);
            matchedForSlot = true;
            break;
          }
        }
        if (matchedForSlot) break;
      }
    }

    this.folderProbeCache.set(folder, found);
    return found;
  }

  private async probeCustomAudioUrl(trackId: MusicTrackId): Promise<string | null> {
    if (this.customProbeCache.has(trackId)) {
      return this.customProbeCache.get(trackId) ?? null;
    }
    const meta = MUSIC_TRACKS.find((t) => t.id === trackId);
    if (!meta) return null;

    for (const ext of ['.ogg', '.mp3']) {
      const url = `${meta.customUrlBase}${ext}`;
      if (await this.urlExistsAudio(url)) {
        this.customProbeCache.set(trackId, url);
        return url;
      }
    }
    this.customProbeCache.set(trackId, null);
    return null;
  }

  private startProceduralLoop(trackId: MusicTrackId): void {
    const meta = MUSIC_TRACKS.find((t) => t.id === trackId) ?? MUSIC_TRACKS[0];
    const riff = RIFFS[trackId];
    const stepMs = Math.round(60000 / meta.bpm / 2);
    this.stepIdx = 0;

    this.timerId = window.setInterval(() => {
      if (!this.playing || audioMixer.isMusicMuted()) return;
      const ctx = audioMixer.ensureContext();
      const musicBus = audioMixer.getBus('music');
      if (!ctx || !musicBus) return;

      const now = ctx.currentTime;
      const i = this.stepIdx % riff.bass.length;
      const bassFreq = riff.bass[i];
      const leadFreq = riff.lead[i];

      if (bassFreq > 0) {
        const osc = ctx.createOscillator();
        const fifth = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();

        osc.type = 'sawtooth';
        fifth.type = 'square';
        osc.frequency.setValueAtTime(bassFreq, now);
        fifth.frequency.setValueAtTime(bassFreq * 1.498, now);

        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(trackId === 'stoner-doom' ? 520 : 1200, now);

        const dur = (stepMs / 1000) * (trackId === 'stoner-doom' ? 1.45 : 0.9);
        gain.gain.setValueAtTime(0.24, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

        osc.connect(filter);
        fifth.connect(filter);
        filter.connect(gain).connect(musicBus);
        osc.start(now);
        fifth.start(now);
        osc.stop(now + dur + 0.02);
        fifth.stop(now + dur + 0.02);
      }

      if (leadFreq > 0 && Math.floor(this.stepIdx / 16) % 2 === 1) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = trackId === 'blues-rasgado' ? 'triangle' : 'square';
        osc.frequency.setValueAtTime(leadFreq, now);
        const dur = (stepMs / 1000) * 0.82;
        gain.gain.setValueAtTime(0.11, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
        osc.connect(gain).connect(musicBus);
        osc.start(now);
        osc.stop(now + dur + 0.02);
      }

      if (i % 4 === 0 || (trackId === 'heavy-metal-80s' && i % 2 === 0)) {
        const kick = ctx.createOscillator();
        const kGain = ctx.createGain();
        kick.type = 'sine';
        kick.frequency.setValueAtTime(125, now);
        kick.frequency.exponentialRampToValueAtTime(38, now + 0.09);
        kGain.gain.setValueAtTime(0.28, now);
        kGain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
        kick.connect(kGain).connect(musicBus);
        kick.start(now);
        kick.stop(now + 0.11);
      }

      this.stepIdx++;
    }, stepMs);
  }
}

export const musicEngine = new MusicEngine();
