import test from 'node:test'
import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
import {adapter651} from './adapter.mjs'
import {createWorld} from './index.mjs'
import {sqlite} from './storage.mjs'
import {makeDemoGame} from '../game-spec.mjs'
import {kitchenDemo} from '../forge.mjs'
import {createProgram} from '../public/game-program.mjs'
import {play} from './program.mjs'

const adapter=await adapter651(fileURLToPath(new URL('../',import.meta.url)))
const kitchen=kitchenDemo('Пиццерия в городе',null,'normal')
const base=makeDemoGame('Кот и 4 кристалла')
const templates=['race','islands','explore','flight','expedition','puzzle','survival']
const world='draft-abcd-1234'
const json=x=>JSON.parse(JSON.stringify(x))
function scenario(t){
  const store=sqlite(':memory:')
  t.after(()=>store.close())
  return ()=>createWorld({store,policies:adapter.policies,resolveSource:c=>adapter.design(c.gameSpec)})
}
test('300 deterministic programs: cold replay vs uninterrupted simulation',async t=>{
  const service=scenario(t)
  for(let i=0;i<300;i++){
    const user='p'+i
    const code=`let n=${i};
function setup(){spawn("goal","ring",${4+i%9},0,2);hint("Иди к кольцу");}
function tick(){
 if(action){n=n+1;jump(5);}
 score(n);
 if(dx<0)lose("Попробуй снова");
 if(near("goal",1))win("Готово!");
}`
    const gameSpec={...kitchen,program:{v:1,code,test:[{to:'goal',press:false,wait:0}]}}
    const game=createProgram(code)
    const send=(op,revision,extra)=>service()(user,{v:1,world,op,revision,requestId:'k'+revision,...extra})
    const analysis=await service()(user,{v:1,world,op:'assess',gameSpec})
    assert.equal(analysis.report.runs.length,4)
    assert.equal(analysis.report.runs[0].outcome,'win')
    assert.ok(analysis.report.runs.every(r=>r.frames<=3600&&r.outcome!=='runtime'))
    const open=await send('open',0,{draft:world,gameSpec})
    assert.ok(open.ok,i+' '+open.error)
    const packets=[
      {dx:0,dz:0,action:true,dt:1/(20+i%60),repeat:1+i%8},
      {dx:i%3===0?-1:i%3===1?1:0,dz:0,action:false,dt:.05,repeat:60}
    ]
    for(const [j,f] of packets.entries()){
      for(let k=0;k<f.repeat&&!game.ended;k++)game.step(f.dx,f.dz,f.action,f.dt)
      const r=await send('step',j+1,{frames:[f]})
      assert.ok(r.ok,i+' '+r.error)
      const p=r.state.programState
      assert.deepEqual(json(p.player),json(game.state))
      assert.deepEqual(json(p.objects),json([...game.objects.values()]))
      assert.equal(p.score,game.score)
      assert.equal(p.ended,game.ended)
    }
    assert.equal(game.ended,['lose','win',''][i%3])
  }
})
test('300 legacy saves with replay, invalid progress and revision conflict',async t=>{
  const service=scenario(t),dispatch=service()
  for(let i=0;i<300;i++){
    const template=templates[i%templates.length]
    const gameSpec={...base,template,world:{...base.world,seed:i+1}}
    const send=(op,extra)=>dispatch('old'+i,{v:1,world,op,...extra})
    const opened=await send('open',{draft:world,gameSpec,requestId:'new',revision:0})
    assert.ok(opened.ok,i+' '+opened.error)
    const progress={
      race:{lap:1,sector:1,next:1},islands:{lap:1,sector:1,next:1},explore:{found:[0]},
      puzzle:{board:Array(9).fill(false),moves:i},flight:{next:0},expedition:{next:0},survival:{lives:2,time:12}
    }[template]
    const write={requestId:'save',revision:1,progress}
    assert.ok((await send('save',write)).ok)
    assert.ok((await send('save',write)).replayed)
    assert.equal((await send('save',{...write,requestId:'late'})).error,'CONFLICT')
    assert.equal((await send('save',{...write,requestId:'bad',revision:2,progress:{won:true}})).ok,false)
    const read=await send('read',{})
    assert.equal(read.revision,2)
    assert.deepEqual(read.state.resume,progress)
  }
})
test('trusted snapshot adapter and fallback when snapshot cannot load',async()=>{
  // The fixture only exercises codec plumbing. Production interpreter has private state.
  const s={design:{gameSpec:kitchen}}
  const codec={version:'fixture',capture:game=>({steps:0}),restore:code=>createProgram(code)}
  await play(s,null,null,'demo',codec)
  assert.equal(s.programState.snapshot.version,'fixture')
  const frame={dx:0,dz:0,action:false,dt:.05}
  let count=0
  codec.restore=code=>{count++;return createProgram(code)}
  await play(s,[frame],null,'demo',codec)
  assert.equal(count,1)
  await play(s,[frame],null,'demo',codec)
  assert.equal(s.programState.player.t,.1)
  codec.restore=()=>{throw Error('offline')}
  await play(s,[frame],null,'demo',codec)
  assert.ok(Math.abs(s.programState.player.t-.15)<1e-8)
})

test('assessment concurrency cap releases slots and leaves no state',async t=>{
  const send=scenario(t)()
  const check=()=>send('player',{v:1,world,op:'assess',gameSpec:kitchen})
  const results=await Promise.all([check(),check(),check(),check()])
  assert.equal(results.filter(x=>x.ok).length,3)
  assert.equal(results[3].error,'SERVICE_UNAVAILABLE')
  assert.equal((await check()).report.wins,4)
  assert.equal((await send('player',{v:1,world,op:'read'})).error,'NOT_FOUND')
})
test('director uses only relevant samples and bounds its event history',async t=>{
  const send=scenario(t)()
  const user='player'
  const gameSpec={...base,template:'race'}
  const open=await send(user,{v:1,world,op:'open',revision:0,requestId:'start',draft:world,gameSpec})
  assert.equal(open.state.director.phase,'welcome')
  const sample=(revision,segment,cleared)=>send(user,{v:1,world,revision,requestId:'r'+revision,op:'batch',events:[
    {op:'sample',segment,id:'sample'+revision,seconds:20,cleared,errors:0,falls:0}
  ]})
  await sample(1,'bridge',false)
  const different=await sample(2,'turn',false)
  assert.equal(different.state.director.phase,'play')
  const supported=await sample(3,'turn',false)
  assert.equal(supported.state.director.phase,'support')
  let last
  for(let i=4;i<24;i++)last=await sample(i,'turn',i%4<2)
  assert.equal(last.state.director.log.length,8)
  assert.ok(last.state.director.seq>8)
  assert.equal(last.state.director.current.id,last.state.director.seq)
  assert.equal(last.state.won,false)
})

test('R3 automatic report compares consecutive chapters, never credits a run and is opt-in',async t=>{
  const store=sqlite(':memory:')
  t.after(()=>store.close())
  const send=createWorld({store,policies:adapter.policies,autoQuality:true,resolveSource:c=>adapter.design(c.gameSpec)})
  const gameSpec={...kitchen,program:{v:1,code:'function setup(){spawn("a","ring",4,0,1);focus("a");hint("К цели");} function tick(){if(near("a",1))win("Готово!");}',test:[{to:'a',press:false,wait:0}]}}
  const open={v:1,world,op:'open',revision:0,requestId:'a',draft:world,gameSpec}
  const initial=await send('p',open)
  assert.equal(initial.state.quality.status,'passed')
  assert.equal(initial.state.programState.steps,0)
  assert.equal(initial.state.won,false)
  const won=await send('p',{v:1,world,op:'step',revision:1,requestId:'b',frames:[{dx:1,dz:0,action:false,dt:.05,repeat:40}]})
  assert.equal(won.state.won,true)
  const next=await send('p',{...open,op:'chapter',requestId:'c',revision:2})
  assert.ok(next.state.quality.issues.includes('SAME_CODE'))
  assert.equal(next.state.quality.status,'review')
  assert.equal(next.state.won,false)
  assert.equal(next.state.programState.steps,0)
  const manual=await scenario(t)()('p',open)
  assert.equal(manual.state.quality,undefined)
})
test('R3 simultaneous probes still allow queued checks but still open the game',async t=>{
  const store=sqlite(':memory:')
  t.after(()=>store.close())
  let release
  const gate=new Promise(resolve=>{release=resolve})
  let ready
  const entered=new Promise(resolve=>{ready=resolve})
  const send=createWorld({store,policies:adapter.policies,autoQuality:true,resolveSource:async c=>{
    ready()
    await gate
    return adapter.design(c.gameSpec)
  }})
  const open=send('p',{v:1,world,op:'open',revision:0,requestId:'open',draft:world,gameSpec:kitchen})
  await entered
  const probes=['quality','assess','recovery'].map(op=>send('p',{v:1,world,op,gameSpec:kitchen}))
  release()
  const result=await open
  assert.ok(result.ok)
  assert.ok(['passed','review'].includes(result.state.quality.status))
  assert.ok((await Promise.all(probes)).every(r=>r.ok))
})
