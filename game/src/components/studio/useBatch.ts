import {useEffect,useRef,useState} from 'react';
import {emptyBatch,type Batch} from '../../audio/studioBatch';
import {voiceStore,type Project} from '../../audio/voiceManifest';
import {workingKey} from '../../audio/studioProject';
import type {Change} from '../../audio/studioRun';
import type {LocaleId} from '../../i18n';

const queueKey=(locale:LocaleId)=>'studio:queue:v1:'+locale;
// Compare and swap inside the same transaction to prevent a stale tab from
// repeating a paid call. Approval writes both the draft and the queue atomically.
export function persist(locale:LocaleId,next:Batch,draft?:Project){
  return new Promise<void>((resolve,reject)=>{
    const req=indexedDB.open('mad-earth-voice-lab',1);
    req.onupgradeneeded=()=>req.result.createObjectStore('projects');
    req.onerror=()=>reject(req.error);
    req.onsuccess=()=>{
      const db=req.result;
      const tx=db.transaction('projects','readwrite');
      const store=tx.objectStore('projects');
      const key=queueKey(locale);
      const read=store.get(key);
      let cause:unknown;
      read.onsuccess=()=>{
        try{
          if((read.result?.version??0)!==next.version-1)throw Error('A fila mudou em outra aba. Reabra o Studio.');
          store.put(next,key);
          if(draft)store.put(draft,workingKey(locale));
        }catch(e){cause=e;tx.abort()}
      };
      tx.oncomplete=()=>{db.close();resolve()};
      tx.onabort=()=>{db.close();reject(cause??tx.error)};
    };
  });
}
export function useBatch(locale:LocaleId){
  const [batch,set]=useState(emptyBatch);
  const [error,fail]=useState('');
  const [ready,loaded]=useState(false);
  const [pending,count]=useState(0);
  const state=useRef(batch);
  const chain=useRef(Promise.resolve());
  const blocked=useRef(false);
  useEffect(()=>{
    let active=true;
    voiceStore<Batch>(queueKey(locale)).then(data=>{
      if(!active)return;
      state.current=data??emptyBatch();set(state.current);loaded(true);
    }).catch(e=>{if(active){fail(String(e));loaded(true);blocked.current=true}});
    return ()=>{active=false};
  },[locale]);
  function commit(change:Change,draft?:Project){
    if(blocked.current)return Promise.reject(Error('Fila bloqueada. Reabra o Studio.'));
    const prev=state.current;
    const next={...change(prev),version:prev.version+1};
    state.current=next;
    set(next);count(n=>n+1);
    const saving=chain.current.then(()=>{
      if(blocked.current)throw Error('Gravação interrompida.');
      return persist(locale,next,draft);
    });
    chain.current=saving.catch(e=>{
      if(!blocked.current){
        blocked.current=true;
        fail('Falha ao salvar a fila. '+String(e));
      }
    }).finally(()=>count(n=>n-1));
    return saving;
  }
  return {batch,commit,error,ready,pending};
}
export type Queue=ReturnType<typeof useBatch>;

