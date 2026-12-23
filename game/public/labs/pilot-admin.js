import { preferences } from '../portraits/engine/affinity.js';
import { allowedEditor } from './pilot-materials.js';
import { roles, types, missing, splitModel, resolveCatalog, snapshot, storage } from './pilot-catalog.js';
import { categories, roleNames, validId, maxSvg, decodeFile } from './pilot-package.js';
import { validateLayers, editableSvg } from './pilot-svg.js';
import { sources } from './pilot-source.js';
import { catalog } from '../portraits/parts/index.js';

const $ = id => document.getElementById(id);
const panel = $('pieceAdmin');
const file = $('adminFile');
const status = $('adminStatus');
const picker = $('adminUpload');
const errorText = e => e.name === 'ConstraintError' ? 'Já existe um rascunho com esse ID.' : e.message;

export function manage(item, refresh, previewEntry) {
  panel.hidden = !storage || (item.slot === 'hair' && item.id === 'bald' && !item.draft);
  if (panel.hidden) return;
  const published = snapshot.changes.find(c => c.key === item.key && !c.deleted);
  const type = item.type || types[item.slot];
  const model = published || item;
  $('adminTags').value = (model.tags || []).join(', ');
  $('adminFrequency').value = model.frequency ?? 1;
  $('generationSettings').open = !!model.tags?.length || (model.frequency ?? 1) !== 1;
  const entries = sources(model);
  const allowed = allowedEditor({ ...model, entries });
  const available = type === 'head' && item.draft ? categories.head.roles : roles(item.slot);
  const find = () => entries.find(e => e.pose === file.value);
  const gender = $('adminGender');
  const name = $('adminName');
  name.value = item.name;
  gender.value = item.gender || '';
  gender.disabled = !item.draft || !!item.originKey;
  $('adminPublish').hidden = !item.draft;
  file.replaceChildren(...available.map(p => new Option(roleNames[p] + (entries.some(e => e.pose === p) ? '' : ' · ausente'),p)));
  file.value = entries[0].pose;
  picker.value = '';
  const sync = () => {
    const entry = find();
    if (!item.draft && entry) previewEntry(entry);
    if (item.draft && !entry) $('pieceImage').replaceChildren();
    if (item.draft && entry) {
      $('draftFile').selectedIndex = entries.indexOf(entry);
      $('draftFile').onchange();
    }
    $('adminReplace').textContent = entry ? 'Substituir SVG' : 'Adicionar SVG';
    $('adminDownload').disabled = !entry;
    $('adminRemove').disabled = !entry || entries.length === 1;
    const absent = splitModel({...item,type,entries}).flatMap(p => missing(p.slot,p.entries));
    status.textContent = absent.length ? 'Faltam ' + absent.map(p => roleNames[p]).join(', ') : item.draft ? 'Pronto para revisão' : 'Publicado · ' + item.id;
    $('adminPublish').disabled = !!absent.length;
  };
  if (item.draft) {
    const preview = $('draftFile').onchange;
    $('draftFile').onchange = () => {
      preview();
      const pose = entries[$('draftFile').selectedIndex].pose;
      if (file.value !== pose) { file.value = pose; sync(); }
    };
  }
  file.onchange = sync;
  sync();

  let busy = false;
  async function run(action) {
    if (busy) return;
    busy = true;
    panel.disabled = true;
    try { await action(); }
    catch (error) { status.textContent = errorText(error); }
    finally { busy = false; panel.disabled = false; }
  }

  function data(id = item.id) {
    const label = name.value.trim() || item.name;
    return { id, name:label, label, gender:gender.value, slot:item.slot, type, category:item.category,
      ...preferences($('adminTags').value.split(','), $('adminFrequency').valueAsNumber),
      entries, allowed, fit:model.fit || {}, baseId:model.baseId || (item.draft ? undefined : item.id) };
  }

  function draftOf(value, copy = false) {
    const originKey = copy ? undefined : item.draft ? item.originKey : item.key;
    return { ...value, draft:true, createdAt:Date.now(), warnings:[], originKey,
      fitRevision:(item.fitRevision || 0)+1, key:'draft/'+type+'/'+value.id };
  }

  async function commit(updates, put, message, question, copy = false) {
    const map = new Map(snapshot.changes.map(c => [c.key,c]));
    for (const change of updates) map.set(change.key, change);
    const changes = [...map.values()];
    const next = resolveCatalog(changes);
    if (question && !confirm(question)) return;
    const remove = item.draft && !copy ? item : null;
    const clear = !copy && (updates.some(c => c.deleted) || (remove && !put)) ? [item.key] : [];
    await storage.commit(snapshot.revision,changes,remove,put,clear);
    snapshot.revision++;
    snapshot.changes = changes;
    Object.assign(catalog,next);
    refresh({remove,put,message,clear});
  }

  async function save(value, publish = false) {
    if (item.draft && !publish) return commit([],draftOf(value),'Rascunho atualizado.');
    if (!value.gender) throw Error('Escolha M ou F para publicar.');
    if (value.id === 'bald' && value.slot === 'hair') throw Error('ID reservado à opção sem cabelo.');
    const updates = splitModel(value).map(({slot,group,key,entries}) => {
      if (item.draft && catalog[group].some(p => p.id === value.id))
        throw Error('ID já publicado. Use Substituir SVG na ficha do modelo ou duplique com outro ID.');
      const absent = missing(slot,entries);
      if (absent.length) throw Error('Faltam ' + absent.map(p => roleNames[p]).join(', '));
      return {...value,slot,group,key,entries,type:types[slot]};
    });
    return commit(updates,null,'Catálogo atualizado · '+value.name,
      'Salvar no catálogo local? '+updates.map(c => categories[c.type].label).join(', ')+' · '+value.id);
  }
  $('adminSave').onclick = () => run(() => save(data()));
  $('adminPublish').onclick = () => run(() => save(data(),true));
  $('adminDuplicate').onclick = () => run(() => {
    const id = prompt('Novo ID para a cópia', item.id+'_copia');
    if (id === null) return;
    if (!validId(id) || id === item.id) throw Error('Use um novo ID com letras minúsculas, números ou _.');
    const copy = data(id);
    if (splitModel(copy).some(p => catalog[p.group].some(x => x.id === id))) throw Error('ID já publicado.');
    copy.label = copy.name = copy.name + ' (cópia)';
    return commit([], draftOf(copy,true),'Cópia criada em Rascunhos.',null,true);
  });
  $('adminDownload').onclick = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([editableSvg(find(), type)],{type:'image/svg+xml'}));
    a.download = item.id+'_'+file.value+'.svg';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href),10000);
  };
  $('adminReplace').onclick = () => { picker.value=''; picker.click(); };
  picker.onchange = () => run(async () => {
    const input = picker.files[0];
    if (!input) return;
    if (input.size > maxSvg || !/\.svg$/i.test(input.name)) throw Error('Escolha um SVG de até 2 MB.');
    const pose = file.value;
    const entry = validateLayers({path:input.name,pose,qa:'revisar',anchor:find()?.anchor,
      svg:decodeFile(new Uint8Array(await input.arrayBuffer()))},type);
    const value = data();
    value.entries = [...entries.filter(e => e.pose !== pose),entry];
    await save(value);
  });
  const tombstone = {key:item.key,id:item.id,group:item.key.split('/')[0],deleted:true};
  $('adminRemove').onclick = () => run(() => {
    const value = data();
    value.entries = entries.filter(e => e.pose !== file.value);
    value.fit = {...value.fit};
    delete value.fit[file.value];
    return commit(item.draft ? [] : [tombstone],draftOf(value),'Conjunto movido para Rascunhos.',
      'Excluir '+roleNames[file.value]+' de '+item.name+'? O restante ficará em Rascunhos.');
  });
  $('adminDelete').onclick = () => run(() => commit(item.draft ? [] : [tombstone],null,
    'Modelo excluído.','Excluir '+item.name+' ('+item.id+') e todos os seus arquivos? Sem lixeira.'));
}
