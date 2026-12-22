import {slot,splitCall,type Variant} from './fragments.ts';
import {entriesOf} from './studioNames.ts';
import type {Catalog,Project} from './voiceManifest.ts';

export function fields(pattern:string){
  const [left,kind,right]=pattern.split(slot);
  return {left:left.replace(/ $/,''),kind,right:right.replace(/^ /,'')};
}
export function patternOf(left:string,kind:string,right:string){
  left=left.trimStart();
  right=right.trimStart();
  const before=left?left+' ':'';
  const after=right&&!/^[,.:;!?…]/.test(right)?' '+right:right;
  return before+'{'+kind+'}'+after;
}
export function variantFor(catalog:Catalog,kind:string,current?:Variant):Variant{
  const {left,right}=current?fields(current.pattern):{left:kind==='team'?'A equipe':'',right:''};
  return {pattern:patternOf(left,kind,right),gap:current?.gap??65,
    entries:entriesOf(catalog).filter(e=>e.kind===kind)};
}
export function previewCall(project:Project,v:Variant,index:number,inventory?:string[]){
  const call=splitCall(v.pattern,v.entries[index]??v.entries[0]);
  const clips=call.parts.map(part=>{
    const key='narrator/'+part.audio;
    const state=project.files[key]?'Rascunho':!inventory?'Sem verificação':inventory.includes(key)?'Gravado':'Ausente';
    return {key,part,state,fragment:part.audio.startsWith('part_')};
  });
  const missing=[...new Set(clips.filter(c=>c.fragment&&c.state==='Ausente').map(c=>c.key))];
  return {...call,clips,missing};
}
