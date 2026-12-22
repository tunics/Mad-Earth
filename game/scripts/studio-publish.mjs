import fs from 'node:fs';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { zipSync, unzipSync } from 'fflate';

const manifest='broadcast.json';
const audio=/^(narrator|commentator)\/[\p{L}\p{N} _.-]+\.(wav|ogg|mp3)$/iu;
const snapshot=/^\d{13}-[a-f0-9-]{36}\.zip$/;
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const fail=message=>{throw Error(message)};
function directory(folder,create=false){
  if(create&&!fs.existsSync(folder))fs.mkdirSync(folder);
  const stat=fs.lstatSync(folder);
  if(stat.isSymbolicLink()||!stat.isDirectory())fail('Diretório inválido.');
  return folder;
}
function regular(file){
  const stat=fs.lstatSync(file);
  if(stat.isSymbolicLink()||!stat.isFile())fail('Arquivo inválido.');
  return fs.readFileSync(file);
}
function checkAudio(key,bytes){
  if(!audio.test(key)||!bytes||bytes.length<24)fail('Áudio ausente ou inválido · '+key);
  const data=Buffer.from(bytes.buffer,bytes.byteOffset,bytes.length);
  const ext=key.split('.').pop().toLowerCase();
  if(ext==='wav'){
    if(data.length<45||data.toString('ascii',0,4)!=='RIFF'||data.toString('ascii',8,12)!=='WAVE'||data.readUInt32LE(4)+8>data.length)
      fail('WAV inválido · '+key);
  }else if(ext==='ogg'?data.toString('ascii',0,4)!=='OggS':
    data.toString('ascii',0,3)!=='ID3'&&!(data[0]===255&&(data[1]&224)===224))fail('Formato inválido · '+key);
}
function atomicWrite(file,bytes){
  const tmp=file+'.'+randomUUID()+'.tmp';
  try{
    fs.writeFileSync(tmp,bytes,{flag:'wx',flush:true});
    fs.renameSync(tmp,file);
  }finally{fs.rmSync(tmp,{force:true})}
}

export function studioRepository(root,{checkStudio,assetsFor}){
  function paths(locale){
    if(!['pt-BR','en'].includes(locale))fail('Idioma desconhecido.');
    let folder=root;
    for(const part of ['public','audio','voice',locale])folder=directory(path.join(folder,part));
    const backups=directory(path.join(directory(path.join(root,'.studio-backups'),true),locale),true);
    return {folder,backups};
  }
  function read(folder){
    const files={[manifest]:regular(path.join(folder,manifest))};
    for(const speaker of ['narrator','commentator']){
      const sub=path.join(folder,speaker);
      if(!fs.existsSync(sub))continue;
      for(const name of fs.readdirSync(directory(sub))){
        const key=speaker+'/'+name;
        if(audio.test(key))files[key]=regular(path.join(sub,name));
      }
    }
    const revision=digest(JSON.stringify(Object.keys(files).sort().map(k=>[k,digest(files[k])])));
    return {files,revision};
  }
  function validate(files){
    const catalog=JSON.parse(Buffer.from(files[manifest]).toString('utf8'));
    checkStudio(catalog);
    const used=assetsFor(catalog);
    for(const key of used)checkAudio(key,files[key]);
    return {catalog,used};
  }
  function replace(folder,files,current){
    // Update clips first. The manifest is the last file switched.
    const written=[];
    try{
      for(const key of [...Object.keys(files).filter(k=>k!==manifest),manifest]){
        if(key!==manifest&&!audio.test(key))fail('Caminho de áudio inválido.');
        if(current[key]?.equals(files[key]))continue;
        const name=path.join(folder,key);
        directory(path.dirname(name),true);
        if(current[key]?!regular(name).equals(current[key]):fs.existsSync(name))fail('Conflito de arquivo · '+key);
        atomicWrite(name,files[key]);
        written.push(key);
      }
      const result=read(folder);
      validate(result.files);
      return result;
    }catch(e){
      for(const key of written.reverse()){
        const name=path.join(folder,key);
        if(current[key])atomicWrite(name,current[key]);else fs.unlinkSync(name);
      }
      throw e;
    }
  }
  return input=>{
    const {folder,backups}=paths(input.locale);
    const {files,revision}=read(folder);
    const history=fs.readdirSync(backups).filter(key=>snapshot.test(key)).sort().reverse();
    if(input.action==='status')return {revision,history,inventory:Object.keys(files),catalog:JSON.parse(files[manifest].toString('utf8'))};
    if(input.revision!==revision)fail('Conflito externo. Reabra o Studio e confira as alterações antes de salvar.');
    let next;
    if(input.action==='restore'||input.action==='preview'){
      if(!history.includes(input.id))fail('Backup não encontrado.');
      next=unzipSync(regular(path.join(backups,input.id)));
      const {catalog}=validate(next);
      for(const [key,bytes] of Object.entries(next))if(key!==manifest)checkAudio(key,bytes);
      if(input.action==='preview')return {catalog,audios:Object.keys(next).filter(key=>key!==manifest&&!files[key]?.equals(next[key]))};
    }else if(input.action==='save'){
      checkStudio(input.catalog);
      const used=assetsFor(input.catalog);
      next={[manifest]:Buffer.from(JSON.stringify(input.catalog,null,2)+'\n')};
      for(const [key,str] of Object.entries(input.files??{})){
        if(!audio.test(key)||!used.has(key)||typeof str!=='string')fail('Arquivo fora do catálogo.');
        if(!files[key]&&Object.keys(files).some(k=>k.toLowerCase()===key.toLowerCase()))fail('Nome em uso · '+key);
        next[key]=Buffer.from(str,'base64');
        checkAudio(key,next[key]);
      }
      validate({...files,...next});
    }else fail('Operação inválida.');
    const id=Date.now()+'-'+randomUUID()+'.zip';
    const backup=path.join(backups,id);
    atomicWrite(backup,zipSync(files,{level:0}));
    const copy=unzipSync(regular(backup));
    if(!Object.keys(files).every(key=>copy[key]&&files[key].equals(copy[key])))fail('Falha ao verificar o backup.');
    if(read(folder).revision!==revision)fail('Os arquivos mudaram durante a revisão.');
    const saved=replace(folder,next,files);
    return {revision:saved.revision,inventory:Object.keys(saved.files),history:[id,...history],catalog:validate(saved.files).catalog};
  };
}

export function studioPublisher(rules){
  return {
    name:'mad-earth-studio-publish',
    apply:'serve',
    configureServer(server){
      const repo=studioRepository(server.config.root,rules);
      // Voice writes are ignored by HMR, so Vite's startup public-file index
      // can miss new recordings. Resolve just these assets from disk per request.
      server.middlewares.use('/audio/voice',(req,res,next)=>{
        if(!['GET','HEAD'].includes(req.method))return next();
        let url;
        try{url=decodeURIComponent(req.url.split('?')[0])}catch{return next()}
        const [,locale,...parts]=url.split('/');
        const key=parts.join('/');
        if(!['pt-BR','en'].includes(locale)||!audio.test(key))return next();
        try{
          let folder=server.config.root;
          for(const part of ['public','audio','voice',locale,parts[0]])folder=directory(path.join(folder,part));
          const data=regular(path.join(folder,parts[1]));
          const type={wav:'audio/wav',ogg:'audio/ogg',mp3:'audio/mpeg'}[path.extname(key).slice(1).toLowerCase()];
          res.setHeader('Content-Type',type);
          res.setHeader('Content-Length',data.length);
          res.setHeader('Cache-Control','no-store');
          res.end(req.method==='HEAD'?undefined:data);
        }catch{res.statusCode=404;res.end()}
      });
      server.middlewares.use('/__voice/project',async(req,res)=>{
        res.setHeader('Cache-Control','no-store');
        res.setHeader('Content-Type','application/json');
        const {host,origin}=req.headers;
        if(!['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress)||
          !/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host||'')||
          origin!==(req.socket.encrypted?'https://':'http://')+host||
          req.method!=='POST'||req.headers['content-type']!=='application/json'||req.headers['x-voice-lab']!=='project'){
          res.statusCode=403;res.end(JSON.stringify({error:'Abra o Studio no Vite local.'}));return;
        }
        try{
          let raw='';
          req.setEncoding('utf8');
          for await(const chunk of req){
            raw+=chunk;
            if(raw.length>96*1024*1024)fail('Lote muito grande. Reduza o número de áudios.');
          }
          res.end(JSON.stringify(repo(JSON.parse(raw))));
        }catch(e){
          res.statusCode=409;
          res.end(JSON.stringify({error:e.code?'Falha de disco no projeto · '+e.code:e.message}));
        }
      });
    }
  };
}
