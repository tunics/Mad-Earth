import { lines, pathOf, replies, validate, type Catalog, type Line } from './voiceManifest.ts';
import { piecesFor } from './fragments.ts';

export function assetsFor(catalog:Catalog){
  const assets=new Set<string>();
  for(const l of lines(catalog)){
    if(l.audio)assets.add(pathOf(l));
    if(l.alternate)assets.add(pathOf(l,true));
    if(l.variant)for(const p of piecesFor(l.variant))assets.add('narrator/'+p.audio);
  }
  return assets;
}

// Keep compatibility with earlier race catalogs. Enforce editorial rules before saving.
export function checkStudio(catalog:Catalog){
  validate(catalog);
  const all=lines(catalog);
  if(!all.length)throw Error('O catálogo precisa de pelo menos uma fala.');
  const cues=new Map(Object.entries(catalog).flatMap(([cue,group])=>group.map(l=>[l.id,cue] as const)));
  const seen=new Set<string>(),stack=new Set<string>();
  function visit(l:Line){
    if(stack.has(l.id))throw Error('Ciclo no diálogo · '+l.id);
    if(seen.has(l.id))return;
    if(l.responseGroup && l.responses?.length)throw Error('Escolha respostas ou grupo · '+l.id);
    if(l.alternate&&!l.audio)throw Error('Falta a gravação principal · '+l.id);
    for(const [key,value] of Object.entries(l.conditions??{})){
      if(typeof value==='string'&&!value.trim())throw Error('Condição vazia · '+key+' · '+l.id);
      if((key==='lap'&&value!=='final'||key==='position')&&(!Number.isInteger(value)||Number(value)<1))
        throw Error('Use um número inteiro a partir de 1 · '+key+' · '+l.id);
    }
    for(const e of l.variant?.entries??[]){
      if(e.kind==='title'&&e.en!==undefined&&!e.en.trim())throw Error('Preencha o título em inglês · '+e.key);
    }
    stack.add(l.id);
    for(const r of replies(catalog,l)){
      if(!l.responseGroup&&cues.get(r.id)!==cues.get(l.id))throw Error('Acontecimentos diferentes · '+l.id);
      visit(r);
    }
    stack.delete(l.id);
    seen.add(l.id);
  }
  all.forEach(visit);
}

export function involved(catalog:Catalog,line:Line){
  return lines(catalog).filter(l=>replies(catalog,l).some(r=>r.id===line.id));
}

export function direction(line:Line,style:string){
  return [style,line.emotion&&'Emoção '+line.emotion+'.',line.speed&&'Ritmo '+line.speed+'.',
    line.energy&&'Intensidade '+line.energy+'.',line.direction].filter(Boolean).join(' ');
}

export function reviewChanges(before:Catalog,after:Catalog){
  const entries=(catalog:Catalog)=>Object.entries(catalog).flatMap(([cue,group])=>group.map(l=>({cue,line:l})));
  const old=new Map(entries(before).map(v=>[v.line.id,v]));
  const report:{type:string;line:Line;previous?:Line}[]=[];
  for(const entry of entries(after)){
    const l=entry.line,prev=old.get(l.id);
    if(JSON.stringify(prev)!==JSON.stringify(entry))report.push({type:prev?'Editada':'Nova',line:l,previous:prev?.line});
    old.delete(l.id);
  }
  old.forEach(({line})=>report.push({type:'Excluída',line}));
  return report;
}
