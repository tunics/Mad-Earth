// Run from game/ with node scripts/audit-studio.cjs [--backup].
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const ts = require('typescript');
const { zipSync, unzipSync } = require('fflate');
require.extensions['.ts'] = (mod, file) => mod._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true },
}).outputText, file);
const { validate, lines, replies, pathOf } = require('../src/audio/voiceManifest.ts');
const { piecesFor } = require('../src/audio/fragments.ts');
const book = require('../src/audio/cabin.json');
const folder = 'public/audio/voice';
const files = {};
for (const name of ['src/audio/cabin.json', ...fs.readdirSync(folder, {recursive:true}).map(p => folder+'/'+p.replaceAll('\\','/'))]) {
  if (fs.statSync(name).isFile()) files[name] = fs.readFileSync(name);
}
for (const locale of ['pt-BR','en']) {
  const root = folder+'/'+locale+'/';
  const cat = JSON.parse(files[root+'broadcast.json']);
  validate(cat);
  const all = lines(cat), used = new Set();
  function walk(line, seen = []) {
    assert(!seen.includes(line.id), 'Ciclo em '+line.id);
    for (const reply of replies(cat,line)) walk(reply,[...seen,line.id]);
  }
  for (const l of all) {
    walk(l);
    if (l.audio) used.add(pathOf(l));
    if (l.alternate) used.add(pathOf(l,true));
    if (l.variant) for (const p of piecesFor(l.variant)) used.add(l.speaker+'/'+p.audio);
  }
  for (const name of used) {
    const bytes = files[root+name];
    assert(bytes?.length, 'Ausente ou vazio: '+name);
    if (/\.wav$/i.test(name)) assert(bytes.length>44 && bytes.toString('ascii',0,4)==='RIFF' && bytes.toString('ascii',8,12)==='WAVE',name);
  }
  const orphans=Object.keys(files).filter(k=>k.startsWith(root)&&/\.(wav|mp3|ogg)$/i.test(k)&&!used.has(k.slice(root.length)));
  console.log(locale,orphans.length,'gravações fora do catálogo');
  if(process.argv.includes('--list-unused'))for(const k of orphans)console.log(k);
  const silent=all.filter(l=>!l.audio);
  if(silent.length)console.log('Somente legenda',silent.length);
  console.log(locale, all.length,'falas,',used.size,'áudios,',all.filter(l=>replies(cat,l).length).length,'vínculos de saída');
  if (locale==='pt-BR') {
    const ids = new Set(all.map(l=>l.id));
    console.log('Roteiros vinculados', book.rows.filter(r=>ids.has(r.id+'_n')).length,'/',book.rows.length);
  }
}
if (process.argv.includes('--backup')) {
  const dest = path.join('.studio-backups','voice-'+Date.now()+'.zip');
  fs.mkdirSync(path.dirname(dest),{recursive:true});
  fs.writeFileSync(dest,zipSync(files,{level:0}),{flag:'wx'});
  const copy = unzipSync(fs.readFileSync(dest));
  for (const [name,data] of Object.entries(files)) assert(data.equals(copy[name]),name);
  console.log('Backup verificado',dest,Object.keys(files).length,'arquivos');
}

const { indexCatalog, changes, fold, migrateBook, workingKey } = require('../src/audio/studioProject.ts');
const catalog = JSON.parse(files[folder+'/pt-BR/broadcast.json']);
const original = JSON.stringify(catalog);
const legacy = structuredClone(book);
legacy.rows[0].commentator='Alteração editorial';
legacy.commentator.style='Direção local';
const migrated = migrateBook(JSON.stringify(legacy));
const rows = indexCatalog(catalog,migrated);
assert.equal(migrated.commentator.style,'Direção local');
assert.equal(rows.length,lines(catalog).length);
assert.equal(rows.find(r=>r.line.id===legacy.rows[0].id+'_c').suggestion,'Alteração editorial');
assert.equal(JSON.stringify(catalog),original);
assert.equal(fold('MÍSSIL'),'missil');
assert(rows.some(r=>r.prev.length&&r.next.length));
assert.equal(changes({catalog,files:{}},catalog).size,0);
const edited=structuredClone(catalog);
edited.start[0].text='Edição';
assert.deepEqual([...changes({catalog:edited,files:{}},catalog)],[edited.start[0].id]);
assert.notEqual(workingKey('pt-BR'),'pt-BR');
assert.notEqual(workingKey('pt-BR'),workingKey('en'));
console.log('Studio OK · indexação, migração editorial, alterações e idiomas');
