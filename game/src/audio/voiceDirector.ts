import {genderOf,titleKey} from '../sim/titleForms';
import { resolveCall } from './fragments';
import type { RaceState, RaceEvent, RacerState } from '../sim/types';
import type { CareerState } from '../sim/careerTypes';
import { TEAMS } from '../sim/data';
import { getLocale, type LocaleId } from '../i18n';
import {
  cueLimit,
  loadProject,
  matches,
  replies,
  type Conditions,
  type Cue,
  type Line,
  type Catalog,
} from './voiceManifest';
import { VoicePlayer, settings, preferredTake } from './voicePlayer';

type Context = Conditions & { last: boolean; title?: string; gender?: string };
type Call = { cue: Cue; context: Context; rank: number; due: number; expires: number };
const history = new Map<string, string>();
export function choose(pool: Line[], previous?: string, random = Math.random) {
  const valid = pool.filter((l) => l.weight !== 0);
  const list = valid.length > 1 ? valid.filter((l) => l.id !== previous) : valid;
  let roll = random() * list.reduce((n, l) => n + (l.weight ?? 1), 0);
  return list.find((l) => (roll -= l.weight ?? 1) < 0);
}

export class VoiceDirector {
  private player?: VoicePlayer;
  private locale?: LocaleId;
  private catalog: Catalog = {};
  private queue: Call[] = [];
  private spoken = new Map<string, number>();
  private now = 0;
  private lastSpeech = -Infinity;
  private plays = new Map<string,number>();
  private allowVoice(line:Line,important=false){
    const rate=line.speaker==='narrator'?settings.narratorRate:settings.commentatorRate;
    return important||rate===1||Math.random()<rate;
  }
  private eligible(line:Line,context:Context) {
    const last=this.spoken.get(line.id);
    return line.weight!==0 && (this.plays.get(line.id)??0)<(line.maxPlays??1) &&
      (last===undefined || this.now-last>=(line.cooldown??18)) && matches(line,context);
  }
  private reply?: { line: Line; due: number; context: Context };
  private busy = false;
  private closed = false;
  private weapons = false;
  private last = false;
  private winner = false;
  private ended = false;
  private started = false;
  private leader = '';
  private nextIdle = 30;
  private nextAside = 27;
  private counts = new Map<Cue,number>();
  private shots = new Map<string,number>();
  private lastMine = new Map<string,number>();
  private lastRear = new Map<string,number>();
  private nextGunCheck = 0;
  private nextCombat = 0;
  private available(cue:Cue) {
    return (this.counts.get(cue)??0)<cueLimit(cue);
  }
  private lastKill = -10;
  private lastBurst = -10;
  private lastCheck = -1;
  private streak = 0;
  private languageVersion = 0;
  constructor(
    private show: (line: Line | null) => void,
    private team?: string,
    private career?: CareerState,
  ) {
    this.language(getLocale());
  }
  private language(locale: LocaleId) {
    this.player?.stop();
    this.player = undefined;
    this.reply = undefined;
    this.busy = false;
    this.locale = locale;
    const version = ++this.languageVersion;
    loadProject(locale)
      .then((project) => {
        if (this.closed || this.languageVersion !== version) return;
        this.catalog = project.catalog;
        this.player = new VoicePlayer(project, locale, this.show);
        for (const cue of ['start', 'weapons', 'kill', 'final', 'finish'] as const) {
          const first = this.catalog[cue]?.[0];
          if (first) void this.player.load(first, preferredTake(first));
        }
      })
      .catch(() => console.warn('[Cabine] Catálogo indisponível', locale));
  }
  stop() {
    this.closed = true;
    this.player?.stop();
    this.queue = [];
    this.reply = undefined;
  }
  private context(s: RaceState, r?: RacerState): Context {
    const d = r?.driver;
    const team = this.career?.teams.find((t) => t.teamId === d?.teamId);
    const human = d && this.career?.worldHumans[d.id];
    const cause = r?.deathCause ?? '';
    return {
      track: s.track.id,
      team: d?.teamId,
      title: titleKey(d?.earnedTitle ?? human?.profile.earnedTitle ?? "") || undefined,
      gender: genderOf(d),
      driver: d?.id,
      personality: d?.trait,
      weapon: /míssil/.test(cause)
        ? 'missile'
        : /mina/.test(cause)
          ? 'mine'
          : /metralhadora/.test(cause)
            ? 'gun'
            : undefined,
      position: r
        ? 1 +
          s.racers.filter(
            (x) =>
              x !== r &&
              ((x.finished && (!r.finished || x.finishTime! < r.finishTime!)) ||
                (!x.finished && x.alive && x.totalDistance > r.totalDistance)),
          ).length
        : undefined,
      lap: r?.lap,
      last: r?.lap === s.config.totalLaps,
      hpBelow: r ? r.hp / r.maxHp : undefined,
      killsAbove: r?.kills,
      isPlayerTeam: !!this.team && d?.teamId === this.team,
      isChampion: !!human?.championshipSeasons.length,
      isFamous: !!r && (r.driver.skills.fama >= 35 || r.audience >= 700),
      cashBelow: team?.cash,
    };
  }
  private offer(cue: Cue, context: Context, rank: number, delay = 0) {
    if (!settings.enabled || !this.available(cue)) return;
    if (this.now<this.nextCombat && ['gun','rear','evade','mine','doubleMine','selfMine'].includes(cue)) return;
    if (this.player && !this.catalog[cue]?.length && cue !== 'multi' && cue !== 'famous') return;
    const due = this.now + delay;
    if (rank < 3 && this.queue.some(c=>c.expires>this.now && c.rank>=rank)) return;
    // Keep milestones and at most one pending reaction.
    this.queue = this.queue.filter((c) => c.rank >= 3);
    this.queue.push({
      cue,
      context,
      rank,
      due,
      expires: rank >= 3 ? Infinity : due + (rank === 2 ? 3.5 : 5),
    });
  }
  private scan(s: RaceState, events: RaceEvent[]) {
    const leader = s.racers.reduce<RacerState | undefined>(
      (best, r) => (r.alive && !r.finished && (!best || r.totalDistance > best.totalDistance) ? r : best),
      undefined,
    );
    if (!this.started) {
      this.started = true;
      this.offer('start', this.context(s, leader), 3);
      const team = this.career?.teams.find((t) => t.teamId === this.team);
      const entry = s.racers.find((r) => r.driver.teamId === this.team);
      if (
        team &&
        entry &&
        (team.cash < 500 ||
          team.cars.some((c) => c.hpCapRatio < 0.7) ||
          s.racers.some(
            (r) =>
              r.driver.teamId === this.team &&
              (this.career?.worldHumans[r.driver.id]?.malnutritionStage ?? 0) > 0,
          ))
      ) {
        this.offer('poor', this.context(s, entry), 3, 1);
      }
    }
    if (s.weaponsUnlocked && !this.weapons) {
      this.weapons = true;
      this.offer('weapons', this.context(s, leader), 3, 0.2);
    }
    if (leader && !this.last && leader.lap === s.config.totalLaps && s.config.totalLaps > 1) {
      this.last = true;
      this.offer('final', this.context(s, leader), 3);
    }
    if (!this.winner) {
      const first = s.racers.filter((r) => r.finished).sort((a, b) => a.finishTime! - b.finishTime!)[0];
      if (first || s.finished) {
        this.winner = true;
        this.queue = [];
        this.reply = undefined;
        const solo = first && first.totalDistance < s.track.totalLength * s.config.totalLaps;
        this.offer(!first ? 'end' : solo ? 'survivor' : 'finish', this.context(s, first), 4);
      }
    }
    if (s.finished && !this.ended) {
      this.ended = true;
      if (!this.queue.some((c) => c.rank === 4)) this.offer('end', this.context(s), 3);
    }
    if (this.winner) return;
    if (leader && leader.id !== this.leader) {
      this.leader = leader.id;
      const level =
        this.career?.teams.find((t) => t.teamId === leader.driver.teamId)?.level ??
        TEAMS.find((t) => t.id === leader.driver.teamId)?.level;
      if (leader.lap > 1 && level && level >= 8) this.offer('underdog', this.context(s, leader), 1);
    }
    for (const e of events) {
      const r = s.racers.find((x) => x.id === e.focusRacerId);
      if (e.kind === 'kill' || e.kind === 'famous_kill') {
        this.streak = this.now - this.lastKill < 2 ? this.streak + 1 : 1;
        this.lastKill = this.now;
        const ctx = this.context(s, r);

        if (this.streak > 1) {
          this.queue = this.queue.filter((c) => c.cue !== 'kill' && c.cue !== 'famous');
          if (this.now - this.lastBurst > 5) {
            this.lastBurst = this.now;
            this.offer('multi', ctx, 2, 0.25);
          }
        } else this.offer(e.kind === 'famous_kill' || ctx.isChampion ? 'famous' : 'kill', ctx, 2, 0.3);
      } else if(e.combat==='evade') this.offer('evade',this.context(s,r),1.4);
      else if(e.kind==='mine' && r){
        const last=this.lastMine.get(r.id)??-Infinity;
        this.lastMine.set(r.id,e.time);
        const cue=e.combat==='selfMine'?'selfMine':e.time-last<10?'doubleMine':'mine';
        this.offer(cue,this.context(s,r),cue==='mine'?1.1:1.7);
      } else if (e.kind === 'lucky_save') this.offer('lucky', this.context(s, r), 1);
      else if (e.kind === 'oil' || e.kind === 'wreck_hit' || e.kind === 'drop')
        this.offer(e.kind, this.context(s, r), 0);
    }
    if (s.weaponsUnlocked) {
      const check=s.elapsed>=this.nextGunCheck;
      if(check)this.nextGunCheck=s.elapsed+1.2;
      for(const r of s.racers){
        if(r.rearMissileAt!==undefined && this.lastRear.get(r.id)!==r.rearMissileAt){
          this.lastRear.set(r.id,r.rearMissileAt);
          if(r.alive)this.offer('rear',this.context(s,r),1.6);
        }
        if(check){
          const delta=r.bulletsUsed-(this.shots.get(r.id)??0);
          this.shots.set(r.id,r.bulletsUsed);
          if(delta>=4 && r.alive)this.offer('gun',this.context(s,r),1.2);
        }
      }
    }
    const quiet=this.now-this.lastSpeech;
    if (events.some(e => e.kind !== 'race' && e.kind !== 'camarote'))
      this.nextIdle = Math.max(this.nextIdle, this.now + 6);
    if(!this.busy && !this.reply && !this.last && !s.finished && quiet>=[7,4,2][settings.frequency]){
      // World conversations only fill a lull. Never replace a pending race call.
      const canChat = this.now >= this.nextIdle && quiet >= 6 && this.now - this.lastKill >= 10 &&
        this.available('idle') && !this.queue.some(c => c.expires > this.now);
      if(canChat && !this.weapons)
        this.offer('idle',this.context(s,leader),1.05);
      else if(this.now>=this.nextAside && this.available('aside'))
        this.offer('aside',this.context(s,leader),this.weapons?1.3:1.8);
      else if(canChat && this.weapons)
        this.offer('idle',this.context(s,leader),1.05);
    }
  }
  private speak(line: Line, reply?: Line, context?: Context) {
    this.busy = true;
    this.spoken.set(line.id, this.now);
    this.plays.set(line.id,(this.plays.get(line.id)??0)+1);
    void this.player!.play(
      line,
      () => {
        this.busy = false;
        this.lastSpeech = this.now;
        if (reply && context && !this.queue.some((c) => c.rank >= 3))
          this.reply = { line: reply, context, due: this.now + 0.35 + Math.random() * 0.2 };
      },
      preferredTake(line),
      context && line.variant ? resolveCall(line.variant,context,this.locale) : undefined,
    );
  }
  tick(s: RaceState, events: RaceEvent[], dt: number, paused: boolean) {
    if (this.closed) return;
    if (this.locale !== getLocale()) this.language(getLocale());
    if(this.player && !this.player.gridLoaded){
      this.player.gridLoaded=true;
      const variants=Object.values(this.catalog).flat().flatMap(l=>l.variant?[l.variant]:[]);
      for(const r of s.racers){
        const ctx=this.context(s,r);
        for(const v of variants){
          const part=resolveCall(v,ctx,this.locale)?.parts.find(p=>!p.audio.startsWith('part_'));
          if(part) void this.player.load({id:'grid',speaker:'narrator',audio:part.audio,text:part.text});
        }
      }
    }
    this.player?.pause(paused);
    if (paused) return;
    this.now += dt;
    if (events.length || this.now - this.lastCheck > 0.08 || (s.finished && !this.ended)) {
      this.lastCheck = this.now;
      this.scan(s, events);
    }
    if (!settings.enabled) {
      if (this.busy) this.player?.stop();
      this.busy = false;
      this.queue = [];
      this.reply = undefined;
      return;
    }
    if (this.busy || !this.player) return;
    this.queue = this.queue.filter((c) => c.expires > this.now);
    if (this.queue.some((c) => c.rank >= 3)) this.reply = undefined;
    if (this.reply) {
      if (this.now >= this.reply.due) {
        const { line,context } = this.reply;
        this.reply = undefined;
        const follow=choose(replies(this.catalog,line).filter(l=>this.eligible(l,context)));
        this.speak(line,follow&&this.allowVoice(follow)?follow:undefined,context);
      }
      return;
    }
    const since = this.now - this.lastSpeech;
    const index = this.queue.findIndex((c) => {
      const interval = c.rank===2 ? [8,3,1] : c.rank>1 ? [7,4,2] : [15,9,4];
      return c.due <= this.now && (c.rank >= 3 || since >= interval[settings.frequency]);
    });
    if (index < 0) return;
    const [call] = this.queue.splice(index, 1);
    const eligible = (l: Line) => this.eligible(l,call.context);
    const group =
      this.catalog[call.cue] ??
      (call.cue === 'multi' || call.cue === 'famous' ? (this.catalog.kill ?? []) : []);
    const pool = group.filter(eligible);
    const hosts = pool.filter(l=>l.speaker==='narrator' && !group.some(n=>n.responses?.includes(l.id)));
    const starters=pool.filter(l=>!group.some(n=>n.responses?.includes(l.id)) &&
      (call.cue!=='aside'||this.weapons||!['br02_aside_4_1','br02_aside_4_2'].includes(l.id)));
    const key = this.locale + ':' + call.cue;
    const line = choose(
      hosts.length ? hosts : starters,
      history.get(key),
    );
    if (!line||!this.allowVoice(line,call.rank>=3)){
      // A skipped ambient line must not roll again every frame.
      if(call.cue==='idle')this.nextIdle=this.now+45;
      if(call.cue==='aside')this.nextAside=this.now+40;
      return;
    }
    this.counts.set(call.cue,(this.counts.get(call.cue)??0)+1);
    if(call.cue==='idle'){
      this.nextIdle=this.now+90;
      this.nextAside=Math.max(this.nextAside,this.now+30);
    }
    if(call.cue==='aside'){
      this.nextAside=this.now+40;
      this.nextIdle=Math.max(this.nextIdle,this.now+30);
    }
    if(['gun','rear','evade','mine','doubleMine','selfMine'].includes(call.cue))this.nextCombat=this.now+10;
    history.set(key, line.id);
    const response =
      (call.rank > 0 || Math.random() > 0.12)
        ? choose(replies(this.catalog, line).filter(eligible), history.get(key + '-reply'))
        : undefined;
    if(response&&!this.allowVoice(response)){this.speak(line,undefined,call.context);return}
    if (response) history.set(key + '-reply', response.id);
    this.speak(line, response, call.context);
  }
}
