import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {zipSync,strToU8} from 'fflate'
import {preferences,affinityFactor} from '../public/portraits/engine/affinity.js'
import {generatePilotDNA} from '../public/portraits/engine/dna.js'
import {catalog} from '../public/portraits/parts/index.js'
import {readPackage} from '../public/labs/pilot-package.js'

test('tags únicas, limite de afinidade e peso',()=>{
  const p=preferences(['Púnk','punk','metal'])
  assert.deepEqual(p.tags,['punk','metal'])
  assert.equal(affinityFactor(p.tags,[p]),2)
  assert.equal(affinityFactor(p.tags,[p,p,p]),3)
  assert.throws(()=>preferences([],0))
})

test('afinidade entre nariz e orelha permanece opcional',t=>{
  const {headgear,noses}=catalog
  t.after(()=>Object.assign(catalog,{headgear,noses}))
  const ring={...headgear[0],id:'ring',tags:['piercing']}
  catalog.headgear=[headgear[0],ring]
  const count=()=>Array.from({length:3000},(_,i)=>generatePilotDNA(i+1).parts.headgear).filter(x=>x==='ring').length
  const normal=count()
  catalog.noses=noses.map(n=>({...n,tags:['piercing']}))
  const tagged=count()
  t.diagnostic(JSON.stringify({normal,tagged}))
  assert.ok(tagged>normal && tagged<3000)
  ring.frequency=.5
  assert.equal(count(),normal)
})

test('manifesto de cabelo do guia do agente',()=>{
  const doc=readFileSync(new URL('../../docs/mad_earth_face_asset_agent.md',import.meta.url),'utf8')
  const manifest=JSON.parse(doc.split('## Cabelos e acessórios integrados')[1].split('```json')[1].split('```')[0])
  const read=()=>readPackage(zipSync({'manifest.json':strToU8(JSON.stringify(manifest)),'svg/front.svg':strToU8('<svg/>')}))
  assert.equal(read().frequency,.8)
  assert.deepEqual(read().tags,['punk'])
  assert.deepEqual(read().allowed,manifest.allowed)
  manifest.allowed.material2=['gold']
  assert.throws(read,/allowed/)
})
