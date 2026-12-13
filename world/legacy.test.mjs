import {adapter651,worldKey} from './adapter.mjs'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {fileURLToPath} from 'node:url'
const core=fileURLToPath(new URL('.',import.meta.url)),team=resolve(core,'..')
const load=(root,name)=>import(pathToFileURL(resolve(root,name)))
const {createWorld}=await load(core,'index.mjs')
const {sqlite}=await load(core,'storage.mjs')
const {makeDemoGame}=await load(team,'game-spec.mjs')
const {planRegion}=await load(team,'public/expedition.mjs')
const {makeCourse}=await load(team,'public/course.mjs')
const {design,completed,policies}=await adapter651(team)
const game=makeDemoGame('Кот и 4 кристалла')
const valley=makeDemoGame('Хочу быть лисёнком в ночном лесу. Соберу пять кристаллов, получу ключ и открою замок. Хочу секретный путь через пещеру.')
const world=worldKey('publication','0783c432-6111-48cb-9136-aacd303cbf51')
test('publication UUID including numeric prefix, draft and invalid IDs',()=>{
  assert.equal(world.length,36)
  assert.equal(worldKey('draft','draft-23fa-abcd'),'draft-23fa-abcd')
  assert.throws(()=>worldKey('publication','123'))
  assert.throws(()=>worldKey('draft','draft-../bad'))
})
async function verify(t,g,state,sector=1){
  const store=sqlite(':memory:');t.after(()=>store.close())
  const call=createWorld({store,policies})
  const send=cmd=>call('fixture',{v:1,world,...cmd})
  const original=structuredClone(g)
  const d=design(g)
  const created=await send({op:'create',revision:0,requestId:'a',design:d})
  assert.ok(created.ok,created.error)
  assert.deepEqual(original,g)
  const events=completed(g,state,'run',sector)
  const c={op:'batch',revision:1,requestId:'b',events}
  const result=await send(c)
  assert.ok(result.state?.won,result.error)
  assert.equal((await send(c)).replayed,true)
  const next=structuredClone(g)
  next.world.time=g.world.time==='night'?'day':'night'
  const edit=await send({op:'edit',revision:2,requestId:'edit',design:design(next)})
  assert.equal(edit.state?.won,true)
  return result.state
}
for(const template of ['explore','race','islands','survival','puzzle','expedition','flight'])test(template+' GameSpec and completion contract',async t=>{
  const g={...game,template}
  assert.deepEqual(completed(g,{},'run'),[])
  let state={won:true}
  if(template==='race'||template==='islands')Object.assign(state,{next:makeCourse(g).points.length,lap:1})
  if(template==='survival')state={time:0,lives:1}
  if(template==='puzzle')state={board:Array(9).fill(true)}
  if(['flight','expedition'].includes(template))state={next:planRegion(g).stops.length}
  await verify(t,g,state)
})
test('circuit requires second lap',async t=>{
  const g={...game,template:'race'},s={won:true,next:makeCourse({...g,sector:2}).points.length,lap:1}
  assert.deepEqual(completed(g,s,'run',2),[])
  await verify(t,g,{...s,lap:2},2)
})
for(const secret of [true,false])test('Valley with secret '+secret,async t=>{
  assert.ok(valley.adventure)
  assert.deepEqual(completed(valley,{won:true},'run'),[])
  const result=await verify(t,valley,{won:true,key:true,secret})
  assert.equal(result.ending.id,secret?'hidden':'valley')
})
test('escort, patrol and invalid maps',async t=>{
  const escort={...game,mission:'rescue',escort:true}
  assert.deepEqual(completed(escort,{won:true},'run'),[])
  await verify(t,escort,{won:true,companion:true})
  await verify(t,{...game,mode:'patrol'},{won:true})
  assert.throws(()=>design({...valley,adventure:{version:'wrong'}}))
  assert.throws(()=>design({...game,template:'other'}))
})

// Exercise engine state transitions in addition to the contract fixtures above.
const {beginLevel,advance,playableLevel}=await load(team,'public/level.mjs')
const {talkOrUnlock}=await load(team,'public/valley.mjs')
const {startJourney,stepJourney}=await load(team,'public/expedition.mjs')
test('Both physical Valley routes through the actual controller and Core',async t=>{
  for(const x of [10,-10]){
    const level=playableLevel(valley),s=beginLevel(level)
    function move(x,z){
      for(let i=0;i<800;i++){
        const dx=x-s.x,dz=z-s.z
        if(Math.hypot(dx,dz)<.12)return
        advance(level,s,valley,{x:dx,z:dz},.04)
      }
      assert.fail('Cannot reach waypoint')
    }
    for(const i of level.items.filter(i=>i.z>0))move(i.x,i.z)
    move(x,6);move(x,-6)
    for(const i of level.items.filter(i=>i.z<0))move(i.x,i.z)
    move(0,-19);talkOrUnlock(level,s)
    assert.ok(!completed(valley,s,'r').some(e=>e.op==='finish'))
    move(0,-28);talkOrUnlock(level,s)
    assert.equal((await verify(t,valley,s)).ending.id,x<0?'hidden':'valley')
  }
})
for(const template of ['flight','expedition'])test(template+' real last waypoint triggers completion',async t=>{
  const g={...game,template},p=planRegion(g),s=startJourney(p)
  for(let i=0;i<9500&&s.next<p.stops.length;i++){
    const target=p.stops[s.next]
    const angle=Math.atan2(s.x-target.x,s.z-target.z)-s.yaw
    stepJourney(p,s,Math.max(-1,Math.min(1,angle*4)),Math.abs(angle)>.3?0:1,false,1/30)
  }
  assert.equal(s.next,p.stops.length)
  await verify(t,g,s)
})
