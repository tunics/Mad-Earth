export type Entry = {kind:string; key:string; name:string; article:string; speech:string; category?:string; gender?:string; en?:string; id?:string};
export type Variant = { pattern:string; gap:number; entries:Entry[] };
export type Piece = { audio:string; text:string; speech:string };
export const slot = /\{(team|title)\}/;
export function validPattern(pattern:string) {
  return slot.test(pattern) && !/[{}]/.test(pattern.replace(slot,''));
}
export function applicable(pattern:string, entry:Entry) {
  return entry.kind === (pattern.includes('{team}') ? 'team' : 'title');
}
export function piece(text:string,speech=text,kind='part'):Piece {
  let hash=2166136261;
  for (const ch of speech) hash=Math.imul(hash ^ ch.codePointAt(0)!,16777619);
  return {text,speech,audio:kind+'_'+(hash>>>0).toString(16)+'.wav'};
}
export function splitCall(pattern:string,entry:Entry, locale="pt-BR") {
  if(!validPattern(pattern)||!applicable(pattern,entry)) throw Error('Modelo incompatível');
  const [left,,right]=pattern.split(slot);
  const english = locale==='en' && entry.kind==='title' && entry.en;
  const article=entry.kind==='title' && entry.article ? entry.article+' ' : '';
  const prefix=(!left.trim() || /[.!?]$/.test(left.trim())) && article ? article.toUpperCase() : article;
  const name=piece(english||prefix+entry.name,english||article+entry.speech,entry.kind);
  const parts=[name];
  if(/[\p{L}\p{N}]/u.test(left)) parts.unshift(piece(left.trim()));
  if(/[\p{L}\p{N}]/u.test(right)) parts.push(piece(right.replace(/^[\s,.:;!?…]+/,'').trim()));
  return {text:left+name.text+right,parts};
}
export function piecesFor(v:Variant){
  const map=new Map<string,Piece>();
  for(const e of v.entries) for(const p of splitCall(v.pattern,e).parts) map.set(p.audio,p);
  return [...map.values()];
}
export function resolveCall(v:Variant,ctx:{team?:string;title?:string;gender?:string},locale="pt-BR") {
  const e=v.entries.find(n=>(!n.gender||n.gender==='any'||n.gender===(ctx.gender??'M')) && (n.key===(n.kind==='team'?ctx.team:ctx.title) || (n.kind==='title' && n.id!==undefined && n.id===ctx.title)));
  if(!e) return;
  return {...splitCall(v.pattern,e,locale),gap:v.gap};
}
// Create a single buffer so pause, resume, ducking and captions share one clock.
export function joinClips(ctx:BaseAudioContext, clips:AudioBuffer[], gap:number) {
  const pause=Math.round(ctx.sampleRate*gap/1000);
  const frames=clips.reduce((n,b)=>n+b.length,0)+pause*(clips.length-1);
  const out=ctx.createBuffer(1,frames,ctx.sampleRate);
  const data=out.getChannelData(0);
  let offset=0;
  for(const clip of clips) {
    const fade=Math.min(Math.floor(ctx.sampleRate*.003),Math.floor(clip.length/2));
    for(let c=0;c<clip.numberOfChannels;c++){
      const src=clip.getChannelData(c);
      for(let i=0;i<src.length;i++) data[offset+i]+=src[i]/clip.numberOfChannels;
    }
    for(let i=0;i<fade;i++){
      data[offset+i]*=i/fade;
      data[offset+clip.length-1-i]*=i/fade;
    }
    offset+=clip.length+pause;
  }
  return out;
}
