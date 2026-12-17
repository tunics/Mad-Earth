/**
 * Lightweight procedural Web Audio synthesizer for MAD EARTH SFX.
 * Routed through audioMixer buses so global mute, limiter, and Voice/Replay ducking apply automatically.
 */
import { audioMixer, type AudioBusId } from './audioMixer';

import { effectMix } from './audioMixConfig';

class SoundEngine {
  public get muted(): boolean {
    return audioMixer.isMuted();
  }

  public set muted(val: boolean) {
    audioMixer.setMuted(val);
  }

  private getBusContext(busId: AudioBusId): { ctx: AudioContext; bus: GainNode } | null {
    if (audioMixer.isMuted()) return null;
    const ctx = audioMixer.ensureContext();
    const bus = audioMixer.getBus(busId);
    if (!ctx || !bus) return null;
    return { ctx, bus: effectMix.input('bonus', bus) };
  }

  playGunBurst(): void {
    const target = this.getBusContext('combat');
    if (!target) return;
    const { ctx, bus } = target;
    const now = ctx.currentTime;
    for (let i = 0; i < 8; i++) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(240 - (i % 3) * 28, now + i * 0.05);
      osc.frequency.exponentialRampToValueAtTime(60, now + i * 0.05 + 0.04);
      gain.gain.setValueAtTime(0.045, now + i * 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.05 + 0.045);
      osc.connect(gain).connect(bus);
      osc.start(now + i * 0.05);
      osc.stop(now + i * 0.05 + 0.05);
    }
  }

  playMissileLaunch(): void {
    const target = this.getBusContext('combat');
    if (!target) return;
    const { ctx, bus } = target;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(540, now + 0.28);
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
    osc.connect(gain).connect(bus);
    osc.start(now);
    osc.stop(now + 0.34);
  }

  playExplosion(big = false): void {
    const target = this.getBusContext(big ? 'replay' : 'combat');
    if (!target) return;
    const { ctx, bus } = target;
    const now = ctx.currentTime;
    const duration = big ? 0.55 : 0.3;
    const bufferSize = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / bufferSize, 1.8);
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(big ? 420 : 620, now);
    filter.frequency.exponentialRampToValueAtTime(70, now + duration);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(big ? 0.22 : 0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    noise.connect(filter).connect(gain).connect(bus);
    noise.start(now);
    noise.stop(now + duration);
  }

  playSponsorDrop(): void {
    const target = this.getBusContext('ambience');
    if (!target) return;
    const { ctx, bus } = target;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.06);
      gain.gain.setValueAtTime(0.06, now + idx * 0.06);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.06 + 0.22);
      osc.connect(gain).connect(bus);
      osc.start(now + idx * 0.06);
      osc.stop(now + idx * 0.06 + 0.24);
    });
  }

  playLuckySave(): void {
    const target = this.getBusContext('replay');
    if (!target) return;
    const { ctx, bus } = target;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(440, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.22);
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    osc.connect(gain).connect(bus);
    osc.start(now);
    osc.stop(now + 0.32);
  }

  playWeaponsUnlocked(): void {
    const target = this.getBusContext('replay');
    if (!target) return;
    const { ctx, bus } = target;
    const now = ctx.currentTime;
    for (let i = 0; i < 2; i++) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(340, now + i * 0.22);
      osc.frequency.linearRampToValueAtTime(620, now + i * 0.22 + 0.16);
      gain.gain.setValueAtTime(0.08, now + i * 0.22);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.22 + 0.19);
      osc.connect(gain).connect(bus);
      osc.start(now + i * 0.22);
      osc.stop(now + i * 0.22 + 0.2);
    }
  }
}

export const soundEngine = new SoundEngine();
