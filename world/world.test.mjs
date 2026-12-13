import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {sqlite} from './storage.mjs'
import {createWorld} from './index.mjs'
import {outbox} from './outbox.mjs'
import design from './example-design.json' with {type:'json'}
const v={v:1,world:'bay'}
const read={...v,op:'read'}
const create=(d=design)=>({...v,op:'create',revision:0,requestId:'create',design:d})
const batch=(revision,requestId,...events)=>({...v,op:'batch',revision,requestId,events})
const more=revision=>({...v,op:'continue',revision,requestId:'next'+revision,prompt:'Фестиваль настольных роботов на Сатурне'})
function setup(t,options={}){
  const store=sqlite(':memory:')
  t.after(()=>store.close())
  const call=createWorld({store,...options})
  return (c,user='p')=>call(user,c)
}
const core=[{id:'a',op:'talk',quest:'lamp'},{id:'b',op:'collect',item:'spark'},{id:'c',op:'talk',quest:'lamp'}]
const finish=[{op:'move',to:'port',id:'port'},{op:'finish',id:'fin'}]
const bonus=[{op:'move',to:'hidden',id:'d'},{op:'collect',item:'pearl',id:'e'},
  {op:'talk',quest:'extra',id:'f'},{op:'talk',quest:'extra',id:'g'},{op:'move',to:'camp',id:'h'}]
const simple=(genre,win)=>({genre,win,map:{...design.map,areas:[design.map.areas[0]],goal:'camp',edges:[],items:[],quests:[]}})
const sample={op:'sample',seconds:65,falls:4,errors:3,cleared:false,id:'slow'}
for(const [genre,metric,cmp,value,key] of [
  ['race','rank','lte',1,'opponentSpeed'],['survival','seconds','gte',90,'spawnRate'],
  ['simulator','orders','gte',3,'productionRate'],['parkour','gates','eq',7,'platformGap'],
  ['competition','points','gte',30,'opponentSkill']
])test(genre+' requires evidence, offers genre settings',async t=>{
  const send=setup(t)
  const d=simple(genre,{all:[{metric,cmp,value},{custom:'ended'}]})
  assert.ok((await send(create(d))).ok)
  assert.equal((await send(batch(1,'early',...finish.slice(1)))).error,'NOT_READY')
  const s=(await send(batch(1,'try',sample))).state
  assert.equal(s.parameters[key],1)
  assert.notEqual(s.offer.parameters[key],1)
  const r=await send(batch(2,'end',{op:'decide',accept:true,id:'yes'},{op:'metric',name:metric,value,id:'value'},
    {op:'flag',name:'ended',id:'flag'},{op:'finish',id:'f'}))
  assert.equal(r.state.parameters[key],s.offer.parameters[key])
  assert.equal(r.state.won,true)
})
test('custom policy and alternative predicates',async t=>{
  const send=setup(t,{policies:{garden:level=>({growth:level==='easy'?1.5:1})}})
  await send(create(simple('garden',{any:[{custom:'bloom'},{metric:'trees',cmp:'gte',value:8}]})))
  const r=await send(batch(1,'r',sample,{op:'flag',id:'end',name:'bloom'},{id:'f',op:'finish'}))
  assert.equal(r.state.offer.parameters.growth,1.5)
  assert.ok(r.state.won)
})
test('sandbox can leave without winning',async t=>{
  const send=setup(t,{demo:true})
  const d=simple('sandbox',null);delete d.map.goal
  assert.ok((await send(create(d))).ok)
  assert.equal((await send(batch(1,'r',{id:'f',op:'finish'}))).error,'OPEN_WORLD')
  assert.equal((await send(more(1))).state.past[0].won,false)
})
for(const extra of [true,false])test('optional content and ending '+extra,async t=>{
  const send=setup(t)
  await send(create())
  const r=await send(batch(1,'done',...core,...(extra?bonus:[]),...finish))
  assert.equal(r.state.ending.id,extra?'treasure':'light')
  assert.equal(r.state.visited.includes('hidden'),extra)
})
test('bad maps, dangling rules, optional gates and cycles',async t=>{
  const send=setup(t)
  for(const bad of [
    {items:[null]},{edges:[]},{start:'missing'},{areas:[null]},
    {quests:[{id:'lamp',area:'camp',needs:['lamp']}]},
    {edges:[{a:'camp',b:'port',needs:['pearl']},design.map.edges[1]]},
    {items:[{...design.map.items[0],label:'spark'},design.map.items[1]]}
  ]){
    const r=await send(create({...design,map:{...design.map,...bad}}))
    assert.ok(['INVALID_MAP','OPTIONAL_REQUIRED','INVALID_LABEL'].includes(r.error),r.error)
  }
  for(const win of [{item:'missing'},{any:[]},{custom:'__proto__'},{item:'pearl'},null,{metric:'rank',value:1,cmp:'execute'}]){
    assert.equal((await send(create({...design,win}))).error,'INVALID_RULE')
  }
  assert.equal((await send(read)).error,'NOT_FOUND')
})
test('readable labels and no internal identifiers in dialogue',async t=>{
  const send=setup(t)
  await send(create())
  const s=(await send(batch(1,'first',core[0]))).state
  assert.match(s.line,/огонёк/);assert.doesNotMatch(s.line,/spark|lamp/)
  const ready=await send(batch(2,'second',core[1]))
  assert.match(ready.state.line,/Лагерь у моря/);assert.doesNotMatch(ready.state.line,/camp/)
})
test('atomic rollback, duplicate ids and replay after additional writes',async t=>{
  const send=setup(t)
  await send(create())
  const failed=await send(batch(1,'bad',...core,{op:'move',to:'missing',id:'broken'}))
  assert.equal(failed.error,'LOCKED')
  assert.deepEqual((await send(read)).state.inventory,[])
  const ok=batch(1,'request',...core,core[2])
  assert.equal((await send(ok)).state.inventory.length,1)
  const dup=await send(batch(2,'retry',...core,{...core[2],id:'new'}))
  assert.equal(dup.state.rewards.length,1)
  const again=await send(ok)
  assert.equal(again.replayed,true);assert.equal(again.revision,3);assert.equal(again.appliedRevision,2)
  assert.equal((await send({...ok,events:[core[0]]})).error,'TOKEN_REUSED')
  assert.equal((await send(batch(3,'collision',{...core[0],quest:'extra'}))).error,'TOKEN_REUSED')
})
test('cosmetic changes preserve progress, structural changes rejected',async t=>{
  const send=setup(t)
  const d={...design,gameSpec:{hero:'cat',world:{seed:15,time:'day'}}}
  await send(create(d));const prev=await send(batch(1,'items',...core))
  const edit={...v,revision:2,op:'edit',requestId:'edit',design:{...d,gameSpec:{hero:'fox',world:{seed:15,time:'night'}}}}
  const r=await send(edit)
  for(const k of ['inventory','npcs','found','completed','profile','rewards'])assert.deepEqual(r.state[k],prev.state[k])
  edit.design.gameSpec.world.seed=10
  assert.equal((await send({...edit,revision:3,requestId:'e2'})).error,'MIGRATION_REQUIRED')
  assert.equal((await send(read)).revision,3)
})
test('generator sees two chapters with trust and unique request key',async t=>{
  const calls=[]
  const send=setup(t,{generator:(ctx,opts)=>{
    calls.push({ctx,key:opts.idempotencyKey})
    return {...design,artifactId:'code-'+calls.length,map:{...design.map,story:'Клуб настольных роботов'}}
  }})
  await send(create())
  await send(batch(1,'play',...core,...finish))
  const first=await send(more(2))
  assert.equal(first.state.npcs.lamp.trust,1)
  assert.ok((await send(more(2))).replayed)
  await send(batch(3,'play2',...[...core,...finish].map(e=>({...e,id:'two'+e.id}))))
  const second=await send(more(4))
  assert.equal(second.state.chapter,3)
  assert.equal(calls.length,2)
  assert.equal(calls[1].ctx.history.length,2)
  assert.equal(calls[1].ctx.history[1].relationships.mira.trust,2)
  assert.equal(calls[1].ctx.prompt,more(4).prompt)
  assert.notEqual(calls[0].key,calls[1].key)
  assert.equal(second.state.rewards.length,2)
  assert.equal(second.state.past[0].ending.id,'light')
})
for(const [label,generator,code] of [
  ['offline',undefined,'GENERATOR_UNAVAILABLE'],['timeout',()=>new Promise(()=>{}),'GENERATOR_UNAVAILABLE'],
  ['error',()=>{throw Error('private')},'GENERATOR_UNAVAILABLE'],
  ['bad',()=>({artifactId:'bad',map:{}}),'GENERATOR_INVALID'],['reused',()=>design,'GENERATOR_INVALID']
])test('generator '+label+' leaves previous world intact',async t=>{
  const send=setup(t,{generator,timeoutMs:15})
  await send(create());await send(batch(1,'r',...core,...finish))
  const old=await send(read)
  assert.equal((await send(more(2))).error,code)
  assert.deepEqual(await send(read),old)
})
async function temp(t){
  const folder=await mkdtemp(join(tmpdir(),'world4-'))
  t.after(()=>rm(folder,{recursive:true,force:true,maxRetries:3}))
  return folder
}
test('disconnect after commit and restart of both processes',async t=>{
  const folder=await temp(t)
  const open=()=>sqlite(join(folder,'db')),queue=()=>outbox(join(folder,'q'),'p','bay')
  let store=open(),box=queue(),call=createWorld({store})
  try{
    await call('p',create());box.enqueue(batch(1,'b',...core))
    await assert.rejects(box.flush(async c=>{await call('p',c);throw Error('lost')}),/lost/)
    box.close();store.close();store=open();box=queue();call=createWorld({store})
    assert.equal((await box.flush(c=>call('p',c))).sent,1)
    assert.equal((await call('p',read)).state.rewards.length,1)
    box.enqueue(batch(1,'old',sample))
    assert.equal((await box.flush(c=>call('p',c))).blocked.error,'CONFLICT')
    assert.equal(box.peek().requestId,'old')
  }finally{box.close();store.close()}
})
test('two SQLite connections: one winner and one conflict',async t=>{
  const file=join(await temp(t),'db')
  const stores=[sqlite(file),sqlite(file)]
  try{
    const calls=stores.map(store=>createWorld({store}))
    await calls[0]('p',create())
    const results=await Promise.all(calls.map((call,i)=>call('p',batch(1,'r'+i,...core))))
    assert.equal(results.filter(x=>x.ok).length,1)
    assert.equal(results.find(x=>!x.ok).error,'CONFLICT')
    assert.equal((await calls[0]('p',read)).state.rewards.length,1)
  }finally{stores.forEach(x=>x.close())}
})
test('cache offline or corrupt cannot overwrite SQLite',async t=>{
  const store=sqlite(':memory:',{cache:{get:()=>'{invalid',set(){throw Error('offline')}}})
  t.after(()=>store.close())
  const send=createWorld({store})
  await send('p',create());assert.equal((await send('p',read)).revision,1)
})
test('parallel first prompt is delegated once with no user identifier',async t=>{
  let calls=0,context
  const send=setup(t,{generator:async ctx=>{
    calls++;context=ctx;await new Promise(r=>setTimeout(r,15));return design
  }})
  const request={...v,op:'generate',revision:0,requestId:'first',prompt:'Город на спине кита'}
  const pair=await Promise.all([send(request),send(request)])
  assert.ok(pair.every(x=>x.ok&&x.revision===1))
  assert.equal(calls,1);assert.deepEqual(context.history,[])
  assert.equal(context.prompt,request.prompt);assert.ok(!('userId' in context))
  assert.equal((await send({...request,prompt:'Другой мир'})).error,'TOKEN_REUSED')
})
test('new demo works offline and generator cannot return executable top-level fields',async t=>{
  const c={...v,op:'generate',requestId:'new',revision:0,prompt:'Космос'}
  assert.equal((await setup(t,{demo:true})(c)).state.source,'demo')
  assert.equal((await setup(t,{generator:()=>({...design,code:'unused'})})(c)).error,'GENERATOR_INVALID')
})
test('contradictory goals are rejected',async t=>{
  const send=setup(t)
  for(const all of [[{at:'port'},{at:'camp'}],[{metric:'rank',cmp:'lte',value:1},{metric:'rank',cmp:'gte',value:3}]]){
    assert.equal((await send(create({...design,win:{all}}))).error,'INVALID_RULE')
  }
})
test('late generator result cannot replace a concurrent edit',async t=>{
  let release,started
  const pending=new Promise(resolve=>{release=resolve})
  const entered=new Promise(resolve=>{started=resolve})
  const send=setup(t,{generator:async()=>{started();await pending;return design}})
  const d=simple('sandbox',null)
  await send(create(d))
  const next=send(more(1));await entered
  assert.ok((await send({...v,op:'edit',revision:1,requestId:'skin',design:{...d,appearance:{color:'blue'}}})).ok)
  release()
  assert.equal((await next).error,'CONFLICT')
  assert.equal((await send(read)).state.design.appearance.color,'blue')
})

test('locked item repair preserves locks, optional content and victory rule',async t=>{
  const send=setup(t)
  const broken=structuredClone(design)
  broken.map.items[0].area='port'
  const {report}=await send({...v,op:'repair',design:broken})
  assert.equal(report.status,'repaired')
  assert.equal(report.verification.status,'passed')
  assert.deepEqual(report.design,design)
  assert.equal(broken.map.items[0].area,'port')
  assert.equal((await send(read)).error,'NOT_FOUND')
  await send(create(report.design))
  const won=await send(batch(1,'final',...core,...bonus,...finish))
  assert.equal(won.state.won,true)
  assert.deepEqual(won.state.achievements.map(a=>a.id),['secret','ending'])
})
test('cycles are reported, never bypassed by removing quest requirements',async t=>{
  const send=setup(t)
  const cycle=structuredClone(design)
  cycle.map.quests[0].needs=['lamp']
  const {report}=await send({...v,op:'repair',design:cycle})
  assert.equal(report.status,'blocked')
  assert.ok(report.issues.some(x=>x.code==='CYCLE'))
  assert.equal(report.design,undefined)
})
test('generator graph repair is explicitly enabled and fails closed otherwise',async t=>{
  const broken=structuredClone(design)
  broken.map.items[0].area='port'
  const cmd={...v,op:'generate',revision:0,requestId:'auto',prompt:'Помоги найти ключ'}
  const generator=async()=>broken
  assert.equal((await setup(t,{generator})(cmd)).error,'GENERATOR_INVALID')
  const send=setup(t,{generator,autoRepair:true})
  const result=await send(cmd)
  assert.equal(result.state.repair.status,'repaired')
  assert.equal(result.state.design.map.items[0].area,'camp')
  assert.equal((await send(cmd)).replayed,true)
})
test('failed batch never persists partial achievements',async t=>{
  const send=setup(t)
  await send(create(design))
  const bad=await send(batch(1,'bad',bonus[0],{op:'move',to:'port',id:'locked'}))
  assert.equal(bad.error,'LOCKED')
  assert.deepEqual((await send(read)).state.achievements,[])
})
