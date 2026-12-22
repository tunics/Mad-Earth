import { connectLabFilters, type LabFilters } from './labFilters';
import { joinClips, type resolveCall } from './fragments';
import { audioMixer } from './audioMixer';
import { recording, type Project, type Line } from './voiceManifest';
import type { LocaleId } from '../i18n';

export const defaults = {
  narrator: 0.88,
  commentator: 0.88,
  robot: 0.06,
  musicCut: 0.62,
  engineCut: 0.35,
  frequency: 1,
  captions: true,
  enabled: true,
  narratorRadio:0, narratorMetal:0, commentatorRadio:0, commentatorMetal:0,
  narratorRate:1, commentatorRate:1,
};
export type Settings = typeof defaults;
const key = 'mad-earth-cabin-v1';
function initial() {
  const prefs = { ...defaults };
  try {
    const raw = JSON.parse(localStorage.getItem(key) ?? '{}');
    for (const k of Object.keys(defaults) as (keyof Settings)[]) {
      const v = raw[k];
      if (
        typeof defaults[k] === typeof v &&
        (typeof v === 'boolean' || (Number.isFinite(v) && v >= 0 && v <= (k === 'frequency' ? 2 : 1)))
      )
        Object.assign(prefs, { [k]: v });
    }
  } catch {
    /* private storage */
  }
  return prefs;
}
export const settings = initial();
export const preferredTake = (_line:Line)=>false;
export function channelFilters(speaker:Line['speaker'],preview?:LabFilters):LabFilters{
  if(preview?.bypass)return preview;
  return {bypass:false,radio:preview?.radio||settings[(speaker+'Radio') as 'narratorRadio'|'commentatorRadio']*100,
    metal:preview?.metal||settings[(speaker+'Metal') as 'narratorMetal'|'commentatorMetal']*100};
}
const players = new Set<VoicePlayer>();
export function configure(change: Partial<Settings>) {
  Object.assign(settings, change);
  try {
    localStorage.setItem(key, JSON.stringify(settings));
  } catch {
    /* session only */
  }
  audioMixer.setSpeechMix(settings.musicCut, settings.engineCut);
  for (const player of players) player.refresh();
}

export class VoicePlayer {
  private preview?: LabFilters;
  private effects?: ReturnType<typeof connectLabFilters>;
  setPreview(filters: LabFilters) {
    this.preview = filters;
    this.refresh();
  }
  private monitor = 1;
  setMonitor(volume:number) {
    this.monitor = volume;
    this.refresh();
  }
  get position() {
    return this.offset + (this.paused || !this.line || !this.remaining ? 0 :
      Math.min(this.remaining,(performance.now()-this.start)/1000));
  }
  seek(seconds:number) {
    if (!this.line || !this.buffer) return;
    this.detach();
    this.offset = Math.max(0,Math.min(this.buffer.duration-0.001,seconds));
    this.remaining = this.buffer.duration-this.offset;
    if (!this.paused) this.begin();
  }
  private node?: AudioBufferSourceNode;
  private gain?: GainNode;
  private wet?: GainNode;
  private line?: Line;
  private offset = 0;
  private start = 0;
  private paused = false;
  private epoch = 0;
  private buffer?: AudioBuffer;
  private done?: () => void;
  private timer?: ReturnType<typeof setTimeout>;
  private remaining = 0;
  gridLoaded=false;
  private names=new Map<string,Promise<AudioBuffer|undefined>>();
  private cache = new Map<string, Promise<AudioBuffer | undefined>>();
  constructor(
    private project: Project,
    private locale: LocaleId,
    private show: (line: Line | null) => void,
  ) {
    audioMixer.setSpeechMix(settings.musicCut, settings.engineCut);
  }
  load(line: Line, alt = false) {
    const ctx = audioMixer.ensureContext();
    if (!ctx || !(alt ? line.alternate : line.audio)) return Promise.resolve(undefined);
    const id = line.speaker + '/' + (alt ? line.alternate : line.audio);
    const cache=/^narrator\/(team|title)_/.test(id)?this.names:this.cache;
    let task = cache.get(id);
    if (!task) {
      task = recording(this.project, this.locale, line, alt)
        .then((b) => b.arrayBuffer())
        .then((b) => ctx.decodeAudioData(b))
        .catch(() => {
          if(cache.get(id)===task)cache.delete(id);
          return undefined;
        });
      if (cache===this.cache && this.cache.size >= 30) this.cache.delete(this.cache.keys().next().value!);
      cache.set(id, task);
    }
    return task;
  }
  async play(line: Line, done: () => void, alt = false, call?: ReturnType<typeof resolveCall>, prepared?: AudioBuffer) {
    this.stop();
    const epoch = this.epoch;
    this.done = done;
    this.line = line;
    let buffer = prepared;
    if (call && !alt) {
      const ctx = audioMixer.ensureContext();
      const clips = await Promise.all(call.parts.map(p=>this.load({...line,audio:p.audio})));
      if (epoch !== this.epoch) return;
      if (ctx && clips.every((clip): clip is AudioBuffer => !!clip)) {
        buffer = joinClips(ctx,clips,call.gap);
        this.line = {...line,text:call.text};
      }
    }
    if (!buffer) buffer = await this.load(line,alt);
    if (epoch !== this.epoch) return;
    this.buffer = buffer;
    this.remaining = buffer?.duration ?? Math.max(1.6, Math.min(6, line.text.length / 15));
    if (!this.paused) this.begin();
  }
  private begin() {
    const ctx = audioMixer.ensureContext(),
      bus = audioMixer.getBus('voice');
    if (!this.line) return;
    players.add(this);
    this.show(this.line);
    const finish = () => {
      const done = this.done;
      this.stop();
      done?.();
    };
    this.start = performance.now();
    if (!this.buffer || !ctx || !bus || ctx.state === 'suspended') {
      this.timer = setTimeout(finish, this.remaining * 1000);
      return;
    }
    const host = this.line.speaker === 'narrator';
    const src = (this.node = ctx.createBufferSource());
    src.buffer = this.buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = host ? 'highpass' : 'lowshelf';
    filter.frequency.value = host ? 180 : 120;
    filter.gain.value = host ? 0 : 2;
    const delay = ctx.createDelay(0.1);
    delay.delayTime.value = host ? 0.032 : 0.008;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -15;
    comp.ratio.value = host ? 3 : 1.6;
    this.gain = ctx.createGain();
    this.wet = ctx.createGain();
    this.effects = connectLabFilters(ctx, src, filter);
    this.effects.update(channelFilters(this.line.speaker,this.preview));
    filter.connect(comp).connect(this.gain).connect(bus);
    filter.connect(delay).connect(this.wet).connect(comp);
    this.gain.gain.value = this.monitor * settings[this.line.speaker] * (this.line.volume ?? 1);
    this.wet.gain.value = host ? 0 : settings.robot;
    this.refresh();
    src.onended = () => {
      if (this.node === src) finish();
    };
    src.start(0, this.offset);
  }
  refresh() {
    if (!this.line || !this.gain || !this.wet) return;
    this.effects?.update(channelFilters(this.line.speaker,this.preview));
    const v = this.monitor * settings[this.line.speaker] * (this.line.volume ?? 1);
    this.gain.gain.setTargetAtTime(v, this.gain.context.currentTime, 0.012);
    this.wet.gain.setTargetAtTime(
      this.line.speaker === 'narrator' ? 0 : settings.robot,
      this.gain.context.currentTime,
      0.012,
    );
    audioMixer.setVoiceDucking(v > 0);
  }
  private detach() {
    this.effects?.dispose();
    this.effects = undefined;
    if (this.node) {
      this.node.onended = null;
      this.node.stop();
      this.node.disconnect();
    }
    clearTimeout(this.timer);
    this.gain?.disconnect();
    this.node = undefined;
    this.gain = undefined;
    this.wet = undefined;
    if (players.delete(this)) audioMixer.setVoiceDucking(false);
  }
  pause(on: boolean) {
    if (on === this.paused) return;
    this.paused = on;
    if (!this.line || !this.remaining) return;
    if (on) {
      const elapsed = Math.min((performance.now() - this.start) / 1000, this.remaining);
      this.remaining = Math.max(0.001, this.remaining - elapsed);
      this.offset += elapsed;
      this.detach();
    } else this.begin();
  }
  stop() {
    this.epoch++;
    this.detach();
    this.show(null);
    this.line = undefined;
    this.done = undefined;
    this.buffer = undefined;
    this.remaining = this.offset = 0;
  }
}
