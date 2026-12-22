import type { LocaleId } from '../i18n';
import type { Catalog, Project } from './voiceManifest';
import { assetsFor } from './studioRules';

export type Status={inventory?:string[];catalog:Catalog;revision:string;history:string[]};
export async function projectRequest<T=Status>(locale:LocaleId,payload:Record<string,unknown>):Promise<T>{
  const res=await fetch('/__voice/project',{
    method:'POST',headers:{'Content-Type':'application/json','X-Voice-Lab':'project'},
    body:JSON.stringify({locale,...payload}),
  });
  if(!res.headers.get('content-type')?.includes('application/json'))throw Error('Reinicie o Vite local para publicar.');
  const data=await res.json();
  if(!res.ok)throw Error(data.error||'Falha no projeto.');
  return data;
}

export function linkedFiles(project:Project){
  const used=assetsFor(project.catalog);
  return Object.fromEntries(Object.entries(project.files).filter(([key])=>used.has(key)));
}

export async function encodeFiles(project:Project){
  const files:Record<string,string>={};
  for(const [key,blob] of Object.entries(linkedFiles(project))){
    const bytes=new Uint8Array(await blob.arrayBuffer());
    let raw='';
    for(let i=0;i<bytes.length;i+=32768)raw+=String.fromCharCode(...bytes.subarray(i,i+32768));
    files[key]=btoa(raw);
  }
  return files;
}
