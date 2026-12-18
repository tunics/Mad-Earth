import {NameLibrary} from './NameLibrary';
import { validPattern } from '../audio/fragments';
import { useState } from 'react';
import seed from '../audio/cabin.json';
import { button } from './Booth';

const storage = 'mad-earth-cabin-writing-br01';
const roles = ['narrator','commentator'] as const;
const labels = {
  name:'Nome de cabine', species:'Espécie', voice:'Voz', bio:'História',
  personality:'Personalidade', knowledge:'Conhecimento', limits:'Limites',
  humor:'Humor', partner:'Relação com a dupla', style:'Direção vocal', example:'Referência de tom'
};
const field = 'block w-full mt-1 rounded border border-zinc-700 bg-zinc-950 p-2 text-sm text-white focus:border-amber-400';
const states = ['Pendente','Aprovado','Descartado'];
type Book = typeof seed;
function read() {
  try {
    const saved = JSON.parse(localStorage.getItem(storage) || 'null') as Book | null;
    if(saved?.rows && saved.version!==seed.version) {
      const replaced = [
        'Fora da prova! Ele deu tudo de si!', 'Mais um eliminado! Vamos ver de novo?',
        'E lá se vai mais um dos seus criadores!', 'Por um triz! Tá vivo!',
        'Bandeirada! Temos um vencedor!', 'Vitória! Hoje esse humano entra pra história!',
        'Temos um único sobrevivente! O pódio é todo dele!', 'Sobrou um! Pode parar, a vitória é sua!',
        'Adeus a um ídolo! A loja oficial já tá de luto!', 'Deixa ele comemorar antes de contar que tem outra.',
        'Pode parar mesmo. Ele precisa ouvir isso duas vezes.', 'Uma vez já foi bastante pra ele.',
        'Adeus, {title}! Uma lenda se despede das pistas!', 'Olha o óleo, {title}! Segura essa traseira!',
        'Só sobrou você, {title}! Pode parar, a vitória é sua!'
      ];
      const previous = new Map(saved.rows.map(r=>[r.id,r]));
      return {...saved,version:seed.version,names:seed.names.map(n=>{const old=saved.names?.find(e=>e.key===n.key);return old && old.name===n.name && old.speech!==old.name?{...n,speech:old.speech}:n}),rows:seed.rows.map(r=>{const old=previous.get(r.id);if(!old)return r;
        const pattern=old.pattern===undefined||replaced.includes(old.pattern)?r.pattern:old.pattern.replaceAll('{titleWithArticle}','{title}');
        return {...old,pattern,narrator:replaced.includes(old.narrator)?r.narrator:old.narrator,
          commentator:replaced.includes(old.commentator)?r.commentator:old.commentator,
          status:old.status==='Descartado'?'Descartado':'Pendente'}})};
    }
    if (saved?.rows && saved.narrator && saved.commentator) return {...seed,...saved,rows:saved.rows.map(r=>{
      if(typeof r.pattern==='string') return r;
      const initial=seed.rows.find(x=>x.id===r.id);
      return {...r,pattern:initial?.narrator===r.narrator && r.status==='Pendente'?initial.pattern:''};
    })};
  } catch { /* storage unavailable */ }
  return seed;
}
function download(data:Book, name:string) {
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
  a.download=name+'.json';
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),10000);
}
export function WritingRoom({profiles,names,library}:{profiles:boolean; library:boolean; names:Record<string,string>}) {
  const [book,setBook]=useState(read);
  const [failed,setFailed]=useState(false);
  const [cue,setCue]=useState('');
  const [filter,setFilter]=useState('');
  const approved=book.rows.filter(r=>r.status==='Aprovado');
  const shown=book.rows.filter(r=>(!cue || cue===r.cue) && (!filter || filter===r.status));
  function save(next:Book) {
    setBook(next);
    try { localStorage.setItem(storage,JSON.stringify(next)); setFailed(false); }
    catch { setFailed(true); }
  }
  function change(id:string,patch:Partial<Book['rows'][number]>) {
    save({...book,rows:book.rows.map(r=>r.id===id?{...r,status:'Pendente',...patch}:r)});
  }
  return <div className="flex-1 overflow-y-auto">
    <div className="mx-auto max-w-5xl px-5 pb-8">
      <div className="sticky top-0 bg-[#0b0b0d] border-b border-zinc-800 py-4 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <strong className="text-amber-400 text-sm mr-auto">PT-BR · Lote 01 / {approved.length} de {book.rows.length} aprovados</strong>
          <button className={button} onClick={()=>download(book,'cabine-br01')}>Exportar tudo</button>
          <button className={button} disabled={!approved.length} onClick={()=>download({...book,rows:approved},'cabine-aprovados')}>Exportar aprovados</button>
        </div>
        <p className={failed?'text-red-400':'text-zinc-400'}>{failed?'Falha ao salvar. Exporte tudo antes de sair.':'Salvamento automático neste navegador. Exporte para levar as alterações ao gerador.'} Aprovar não gera áudio nem altera a corrida.</p>
        {!library && !profiles && <div className="flex gap-2 items-center flex-wrap">
          <select aria-label="Evento" className={button} value={cue} onChange={e=>setCue(e.target.value)}>
            <option value="">Todos os eventos</option>
            {Object.entries(names).map(([k,v])=><option key={k} value={k}>{v}</option>)}
          </select>
          <select aria-label="Revisão" className={button} value={filter} onChange={e=>setFilter(e.target.value)}>
            <option value="">Todos os estados</option>
            {states.map(s=><option key={s}>{s}</option>)}
          </select>
          <span>{shown.length} roteiros · Editar devolve à revisão</span>
        </div>}
      </div>
      {library ? <NameLibrary book={book} save={save}/> : profiles ? <>
        <label className="block mt-5 text-amber-300">Universo e regras de escrita
          <textarea className={field} rows={6} value={book.rules} onChange={e=>save({...book,rules:e.target.value})}/>
        </label>
        <div className="grid md:grid-cols-2 gap-5 mt-5">
          {roles.map(role=><section key={role} className="bg-zinc-900 rounded-lg p-4 space-y-3">
            <h3 className="text-amber-300 text-base">{role==='narrator'?'Narrador':'Comentarista'} · {book[role].voice}</h3>
            {(Object.keys(labels) as (keyof typeof labels)[]).map(k=><label key={k} className="block text-zinc-300">{labels[k]}
              <textarea className={field} rows={k==='style'?5:['name','species','voice'].includes(k)?1:3}
                value={book[role][k]} onChange={e=>save({...book,[role]:{...book[role],[k]:e.target.value}})}/>
            </label>)}
          </section>)}
        </div>
      </> : shown.map(r=><section key={r.id} className="border-b border-zinc-800 py-5 space-y-3">
        <div className="flex gap-2 items-center flex-wrap">
          <h3 className="text-sm font-bold mr-auto">{names[r.cue]} <span className="text-zinc-500 font-mono text-xs">{r.id}</span></h3>
          {states.map(s=><button key={s} className={button+' aria-pressed:border-amber-400 aria-pressed:text-amber-300'}
            aria-pressed={s===r.status} disabled={s==='Aprovado'&&(!r.narrator.trim()||!!r.pattern&&!validPattern(r.pattern))} onClick={()=>change(r.id,{status:s})}>{s}</button>)}
        </div>
        {roles.map(role=><label key={role} className="block text-zinc-400">{book[role].name} · {book[role].voice}
          <textarea className={field} rows={2} placeholder={role==='commentator'?'Sem resposta · chamada solo':'Chamada obrigatória'} value={r[role]} onChange={e=>change(r.id,{[role]:e.target.value})}/>
        </label>)}
        <label className="block text-amber-300">Variante do narrador · opcional
          <input className={field} value={r.pattern} placeholder="A fala integral acima serve de reserva" onChange={e=>change(r.id,{pattern:e.target.value})}/>
        </label>
        <div className="flex gap-2 items-center flex-wrap">
          {['{team}','{title}'].map(token=><button key={token} className={button}
            onClick={()=>change(r.id,{pattern:validPattern(r.pattern)?r.pattern.replace(/\{[^}]+\}/,token):r.pattern+token})}>{token}</button>)}
          <span className="text-zinc-400">Equipe · título com artigo</span>
          {r.pattern&&!validPattern(r.pattern)&&<span className="text-red-400">Use uma única variável válida.</span>}
        </div>
      </section>)}
      {!library&&!profiles&&!shown.length&&<p className="py-6">Nenhum roteiro neste filtro.</p>}
    </div>
  </div>
}
