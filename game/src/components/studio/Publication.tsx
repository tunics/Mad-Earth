import {changesOf} from '../../audio/studioNames';
import { useEffect, useRef, useState } from 'react';
import { ArchiveRestore, Check, History, Save, X } from 'lucide-react';
import { reviewChanges } from '../../audio/studioRules';
import { encodeFiles, linkedFiles, projectRequest, type Status } from '../../audio/studioPublish';
import type { Catalog, Project } from '../../audio/voiceManifest';
import type { LocaleId } from '../../i18n';

const date=(id:string)=>new Date(Number(id.split('-')[0])).toLocaleString('pt-BR');
type Props={
  locale:LocaleId;status:Status; project:Project; inspect:()=>Promise<void>;
  applied:(result:Status)=>Promise<void>; close:()=>void;lock:(busy:boolean)=>void;
};
export function Publication({locale,status,project,inspect,applied,close,lock}:Props){
  const dialog=useRef<HTMLDialogElement>(null);
  const [target,setTarget]=useState<{catalog:Catalog;audios:string[];id?:string}>({catalog:project.catalog,audios:Object.keys(linkedFiles(project))});
  const [error,fail]=useState('');
  const [working,set]=useState(false);
  const [confirm,accept]=useState(false);
  const [step,describe]=useState('');
  const report=reviewChanges(status.catalog,target.catalog);
  const outdated=!!project.revision&&project.revision!==status.revision;
  useEffect(()=>{
    const modal=dialog.current!;
    modal.showModal();
    return ()=>modal.close();
  },[]);
  async function run(task:()=>Promise<void>){
    set(true);lock(true);fail('');
    try{await task()}catch(e){fail(String(e))}
    finally{set(false);lock(false);describe('')}
  }
  function choose(id:string){
    accept(false);
    void run(async()=>{
      describe('Lendo histórico…');
      const preview=id?await projectRequest<{catalog:Catalog;audios:string[]}>(locale,{action:'preview',id,revision:status.revision})
        :{catalog:project.catalog,audios:Object.keys(linkedFiles(project))};
      setTarget({...preview,id});
    });
  }
  function submit(){
    void run(async()=>{
      if(!target.id){
        describe('Conferindo catálogo e decodificando os áudios…');
        await inspect();
      }
      describe('Verificando conflitos e criando backup…');
      const result=await projectRequest(locale,target.id?
        {action:'restore',id:target.id,revision:status.revision}:
        {action:'save',revision:status.revision,catalog:project.catalog,files:await encodeFiles(project)});
      await applied(result);
    });
  }
  return <dialog className="ms-publish" aria-label="Revisar publicação" ref={dialog} onCancel={e=>{e.preventDefault();if(!working)close()}}>
    <div className="ms-between"><div className="ms-kicker">Projeto local · {locale}</div>
      <button disabled={working} title="Fechar revisão" onClick={close}><X/></button></div>
    <h2>{target.id?'Restaurar versão anterior':'Salvar no jogo'}</h2>
    <p>O Studio vai atualizar o catálogo e as gravações do projeto local. Um backup verificado será criado antes da troca. O Git permanece sob seu controle.</p>
    <label><History size={15}/> Versão a aplicar
      <select value={target.id||''} disabled={working} onChange={e=>choose(e.target.value)}>
        <option value="">Alterações atuais do Studio</option>
        {status.history.map(id=><option value={id} key={id}>Backup · {date(id)}</option>)}
      </select>
    </label>
    {target.id&&<p className="ms-warning">A restauração também substitui o rascunho local. Exporte o ZIP antes de continuar se quiser guardá-lo.</p>}
    <div className="ms-counts">
      {['Nova','Editada','Excluída'].map((kind,i)=><span key={kind}><b>{report.filter(r=>r.type===kind).length}</b>{['Novas','Editadas','Excluídas'][i]}</span>)}
      <span><b>{target.audios.length}</b>Áudios</span>
    </div>
    <div className="ms-report">
      {!report.length&&!target.audios.length&&<p>Nenhuma diferença encontrada.</p>}
      {report.map(r=><section key={r.line.id}><b>{r.type} · {r.line.id}</b>
        {r.previous&&r.previous.text!==r.line.text&&<del>{r.previous.text}</del>}
        <span>{r.line.text}</span>
        {r.previous&&Object.keys({...r.previous,...r.line}).filter(k=>k!=='text'&&JSON.stringify(r.previous?.[k as keyof typeof r.line])!==JSON.stringify(r.line[k as keyof typeof r.line])).map(k=>
          <small key={k}>{k} · {k==='variant'?changesOf(r.previous?.variant,r.line.variant):JSON.stringify(r.line[k as keyof typeof r.line])??'Removido'}</small>)}
        {!r.line.audio&&r.type!=='Excluída'&&<small>Só legenda</small>}
        {r.previous?.audio&&r.previous.audio===r.line.audio&&r.previous.text!==r.line.text&&!target.audios.includes(r.line.speaker+'/'+r.line.audio)&&<small>Legenda alterada com a gravação anterior</small>}
      </section>)}
      {target.audios.map(k=><section key={k}><b>Gravação</b> {k}</section>)}
    </div>
    {outdated&&!target.id&&<p role="alert">A versão do disco mudou desde a criação deste rascunho. Exporte as alterações antes de restaurar do jogo e conciliá-las.</p>}
    {error&&<p role="alert">{error}</p>}
    {working?<p role="status">{step}</p>:<label className="ms-choice"><input type="checkbox" checked={confirm} onChange={e=>accept(e.target.checked)}/>
      Revisei as alterações e quero atualizar o projeto local.</label>}
    <div className="ms-actions">
      <button className="ms-btn" disabled={working} onClick={close}>Cancelar</button>
      <button className="ms-primary" disabled={!confirm||working||(!target.id&&outdated)||(!report.length&&!target.audios.length)} onClick={submit}>
        {target.id?<><ArchiveRestore/> Restaurar backup</>:<><Save/> Confirmar publicação</>}
      </button>
      {status.history.length>0&&<small><Check size={14}/> {status.history.length} backup(s)</small>}
    </div>
  </dialog>
}
