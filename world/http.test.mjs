import {movementBudget} from './movement.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,rm,writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {randomUUID} from 'node:crypto'
import {once} from 'node:events'
import {app} from '../server.mjs'
import {kitchenDemo} from '../forge.mjs'
import {makeDemoGame} from '../game-spec.mjs'
import {createProgram} from '../public/game-program.mjs'

const kitchen=kitchenDemo('Пиццерия в городе',null,'normal')
const gameSpec={...kitchen,program:{v:1,code:`let n=0;
function setup(){
  spawn("ship","ring",3,0,2);
  spawn("lamp","crystal",5,0,1);
  hide("lamp");focus("ship");hint("Иди к кольцу");
}
function tick(){
 if(dx<0)lose("Попробуй ещё раз");
 if(action){n=n+1;show("lamp");lift("lamp",2);}
 if(near("ship",1)){score(n);win("Готово!");}
}`,test:[{to:'ship',press:false,wait:0}]}}
const world='draft-abcd-1234',source={draft:world,gameSpec}
const frame={dx:0,dz:0,action:true,dt:.05}
const move={...frame,action:false,dx:1,repeat:20}
async function fixture(t,redisUrl=process.env.IGROLAB_TEST_REDIS_URL||'',options={}){
  const dir=await mkdtemp(join(tmpdir(),'world651-'))
  let server,url
  const stop=async()=>{if(server?.listening)await new Promise(r=>server.close(r))}
  const start=async()=>{
    await stop()
    server=app({catalogPath:join(dir,'catalog.json'),redisUrl,key:'',...options})
    server.listen(0,'127.0.0.1')
    await once(server,'listening')
    url='http://127.0.0.1:'+server.address().port
  }
  t.after(async()=>{await stop();await rm(dir,{recursive:true,force:true,maxRetries:5,retryDelay:100})})
  await start()
  async function post(path,body,cookie='',origin=url){
    return fetch(url+'/api/v1/'+path,{method:'POST',headers:{cookie,origin,'content-type':'application/json'},body:JSON.stringify(body)})
  }
  async function user(login){
    const res=await post('session',{action:'register',login,password:randomUUID()})
    assert.ok(res.ok,await res.text())
    return res.headers.get('set-cookie').split(';')[0]
  }
  const cookie=await user('TesterFox')
  const call=async(body,status=200,who=cookie,origin=url)=>{
    const res=await post('world',{v:1,world,...body},who,origin)
    const json=await res.json()
    assert.equal(res.status,status,JSON.stringify(json).slice(0,250))
    return json
  }
  return {call,user,start,cookie,url,dir,post}
}
const open={op:'open',revision:0,requestId:'new',...source}
const write=(revision,op,data={})=>({revision,op,requestId:'r'+revision,...data})
test('real Go session, origin, private saves and conflicting writes',async t=>{
  const {call,user,cookie,url}=await fixture(t)
  assert.equal((await fetch(url+'/api/v1/world')).status,405)
  await call(open,401,'')
  await call(open,403,cookie,'https://other.invalid')
  await call({...open,userId:'fake'},422)
  await call({...open,gameSpec:kitchen})
  const other=await user('TesterCat')
  await call({op:'read'},404,other)
  await call(open,200,other)
  await call(write(1,'batch',{events:[{op:'finish',id:'f'}]}),403)
  await call(write(1,'save',{progress:{won:true}}),422)
  await call(write(1,'step',{frames:[{...frame,score:200}]}),422)
  await call(write(1,'step',{frames:[{...frame,repeat:1300}]}),413)
  const cmds=['a','b'].map(requestId=>({...write(1,'step',{frames:[frame]}),requestId}))
  const results=await Promise.all(cmds.map(c=>fetch(url+'/api/v1/world',{method:'POST',headers:{cookie,origin:url,'content-type':'application/json'},body:JSON.stringify({...c,v:1,world})})))
  assert.deepEqual(results.map(r=>r.status).sort(),[200,409])
  await Promise.all(results.map(r=>r.text()))
  assert.equal((await call({op:'read'},200,other)).revision,1)
})
test('restart, lost response, hidden variables, NPC, difficulty and chapter history',async t=>{
  const {call,start}=await fixture(t)
  const initial=await call(open)
  assert.deepEqual(initial.state.design.gameSpec.program,gameSpec.program)
  const batch=write(1,'batch',{events:[
    {op:'talk',id:'intro',quest:'guide'},{op:'choose',id:'branch',quest:'guide',choice:'help'},
    {op:'talk',id:'badge',quest:'guide'},{op:'talk',id:'again',quest:'guide'},
    {op:'sample',id:'obs',seconds:120,falls:4,errors:3,cleared:false},{op:'decide',id:'accept',accept:true}
  ]})
  const {state}=await call(batch)
  assert.equal(state.parameters.hintDelay,4)
  assert.equal(state.rewards.length,1)
  assert.equal(state.npcs.guide.trust,2)
  const packet=write(2,'step',{frames:[{...frame,repeat:3}]})
  const before=await call(packet)
  assert.ok(before.state.programState.objects.some(o=>o.id==='lamp'&&o.visible&&o.y===2))
  await start()
  const retry=await call(packet)
  assert.equal(retry.replayed,true)
  assert.deepEqual(retry.state,before.state)
  await call({...packet,frames:[move]},409)
  const changed=structuredClone(gameSpec)
  changed.world.time=changed.world.time==='night'?'day':'night'
  await call(write(3,'refresh',{...source,gameSpec:changed}))
  changed.program.code=changed.program.code.replace('score(n)','score(8)')
  assert.equal((await call(write(4,'refresh',{...source,gameSpec:changed}),409)).error,'MIGRATION_REQUIRED')
  const won=(await call(write(4,'step',{frames:[move]}))).state
  assert.ok(won.won)
  assert.equal(won.programState.score,3)
  assert.equal(won.programState.ended,'win')
  await call(write(5,'step',{frames:[move]}),422)
  const next=(await call(write(5,'chapter',{...source,gameSpec:kitchen}))).state
  assert.equal(next.past[0].score,3)
  assert.equal(next.past[0].decisions[0].choice,'help')
  assert.equal(next.npcs.guide.trust,2)
  assert.equal(next.inventory.length,1)
  assert.equal(next.programState.steps,0)
  const greeting=await call(write(6,'batch',{events:[{op:'talk',quest:'guide',id:'welcome'}]}))
  assert.match(greeting.state.line,/прошлый раз/)
})
test('unavailable cache, invalid program, loss and restart',async t=>{
  const {call}=await fixture(t,'redis://127.0.0.1:1')
  await call({...open,gameSpec:{...gameSpec,program:{...gameSpec.program,test:[]}}},422)
  await call(open)
  const lost=(await call(write(1,'step',{frames:[{...move,dx:-1}]}))).state
  assert.equal(lost.won,false)
  assert.equal(lost.programState.ended,'lose')
  await call(write(2,'chapter',source),422)
  assert.equal((await call(write(2,'restart'))).state.programState.steps,0)
})
test('legacy puzzle private save, reconnect and invalid shape',async t=>{
  const {call}=await fixture(t)
  await call({...open,gameSpec:{...makeDemoGame('Кот и 4 кристалла'),template:'puzzle'}})
  const progress={board:Array(9).fill(false),moves:2}
  await call(write(1,'save',{progress}))
  await call(write(2,'save',{progress:{...progress,won:true}}),422)
  assert.deepEqual((await call({op:'read'})).state.resume,progress)
})

test('pre-template publication is resolved from the catalog only',async t=>{
  const {call,dir}=await fixture(t)
  const publication=randomUUID(),key='pub-'+publication.replaceAll('-','')
  const old=makeDemoGame('Кот и 4 кристалла')
  delete old.template
  delete old.world
  const cmd={...write(0,'open'),publication,world:key}
  await call(cmd,404)
  await writeFile(join(dir,'catalog.json'),JSON.stringify([{id:publication,game:old}]))
  await call({...cmd,gameSpec:kitchen},422)
  const initial=await call(cmd)
  assert.equal(initial.state.design.genre,'explore')
  const saved=await call({...write(1,'save',{progress:{found:[0]}}),world:key})
  assert.deepEqual(saved.state.resume.found,[0])
})
test('real kitchen input replay matches the uninterrupted interpreter',async t=>{
  const {call}=await fixture(t)
  await call({...open,gameSpec:kitchen})
  const game=createProgram(kitchen.program.code)
  let revision=1
  for(const {to,press,wait} of kitchen.program.test){
    if(game.ended)break
    const frames=[]
    const step=(dx,dz,action)=>{
      frames.push({dx,dz,action,dt:.05})
      game.step(dx,dz,action,.05)
    }
    const o=game.objects.get(to)
    for(let i=0;i<movementBudget(game)&&!game.ended;i++){
      const x=o.x-game.state.x,z=o.z-game.state.z,d=Math.hypot(x,z)
      if(d<(o.radius||0)+.22)break
      step(Math.round(x/d),Math.round(z/d),false)
    }
    if(press&&!game.ended)step(0,0,true)
    for(let i=0;i<Math.round(wait*20)&&!game.ended;i++)step(0,0,false)
    if(!frames.length)continue
    const {state}=await call(write(revision++,'step',{frames}))
    const actual=state.programState
    assert.deepEqual(actual.objects,JSON.parse(JSON.stringify([...game.objects.values()])))
    assert.deepEqual(actual.player,JSON.parse(JSON.stringify(game.state)))
    assert.equal(actual.ended,game.ended)
    assert.equal(actual.score,game.score)
    assert.equal(actual.focus,game.focus?.id??null)
  }
  assert.equal(game.ended,'win')
})

test('world cache holds a verified revision and SQLite survives a corrupt cache entry',
  {skip:!process.env.IGROLAB_TEST_REDIS_URL},async t=>{
    const {createClient}=await import('redis')
    const {hash}=await import('./contract.mjs')
    const client=createClient({url:process.env.IGROLAB_TEST_REDIS_URL})
    await client.connect()
    t.after(()=>client.destroy())
    const {call}=await fixture(t)
    const draft='draft-abcd-'+randomUUID().slice(0,8)
    const {state}=await call({...open,world:draft,draft})
    const principal=hash(['igrolab-login','TesterFox'])
    const tag='igrolab:v4:'+hash(['world4',principal,draft])+':1:'+hash(JSON.stringify(state))
    const read=()=>call({op:'read',world:draft})
    for(let i=0;i<15&&!await client.exists(tag);i++){
      await new Promise(r=>setTimeout(r,60))
      await read()
    }
    assert.deepEqual(JSON.parse(await client.get(tag)),state)
    await client.set(tag,'{}',{EX:10})
    assert.deepEqual((await read()).state,state)
    await client.del(tag)
  })

test('long attempt beyond 24000 steps survives cold replay and duplicate delivery',async t=>{
  const {call,start}=await fixture(t)
  await call(open)
  for(let i=1;i<=21;i++){
    const c=write(i,'step',{frames:[{...frame,action:false,repeat:1200}]})
    const {state}=await call(c)
    assert.equal(state.programState.steps,1200*i)
    assert.equal(state.programState.inputs.length,1)
  }
  await start()
  const finish=write(22,'step',{frames:[frame,move]})
  const result=await call(finish)
  assert.equal(result.state.programState.score,1)
  assert.equal((await call(finish)).replayed,true)
})
test('segment difficulty is isolated and persists after reconnect',async t=>{
  const {call,start}=await fixture(t)
  await call(open)
  const sample={op:'sample',segment:'bridge',seconds:120,falls:4,errors:3,cleared:false,id:'bridge1'}
  await call(write(1,'batch',{events:[{...sample,segment:'__proto__'}]}),422)
  const result=await call(write(1,'batch',{events:[sample]}))
  assert.equal(result.state.hotspot,'bridge')
  assert.equal(result.state.offer.segment,'bridge')
  await call(write(2,'batch',{events:[{op:'decide',accept:true,id:'yes'}]}))
  await start()
  const {state}=await call({op:'read'})
  assert.equal(state.segmentSettings.bridge.parameters.hintDelay,4)
  assert.equal(state.parameters.hintDelay,8)
  const fast=[1,2,3].map(i=>({...sample,segment:'stairs',seconds:10,errors:0,falls:0,cleared:true,id:'stairs'+i}))
  const next=await call(write(3,'batch',{events:fast}))
  assert.equal(next.state.offer.difficulty,'hard')
  assert.equal(next.state.offer.segment,'stairs')
  assert.equal(next.state.offer.parameters.hintDelay,10)
})
test('migration resets incompatible attempt only and never reissues guide reward',async t=>{
  const {call}=await fixture(t)
  await call(open)
  const talk=id=>({op:'talk',id,quest:'guide'})
  await call(write(1,'batch',{events:[talk('a'),{op:'choose',quest:'guide',choice:'explore',id:'b'},talk('c')]}))
  await call(write(2,'step',{frames:[frame]}))
  const cmd=write(3,'migrate',{draft:world,gameSpec:kitchen})
  await call(cmd,409)
  await call({...cmd,resetAttempt:true,gameSpec:{}},422)
  assert.equal((await call({op:'read'})).state.programState.steps,1)
  const good={...cmd,resetAttempt:true}
  const {state}=await call(good)
  assert.equal(state.programState.steps,0)
  assert.equal(state.migrations.length,1)
  assert.equal(state.npcs.guide.trust,1)
  assert.equal(state.decisions[0].choice,'explore')
  assert.equal((await call(good)).replayed,true)
  const next=await call(write(4,'batch',{events:[talk('d')]}))
  assert.equal(next.state.rewards.length,1)
  assert.equal(next.state.inventory.length,1)
})

test('short step receipt preserves full state and signals an older retry',async t=>{
  const {call,cookie,url}=await fixture(t)
  await call(open)
  const packet=write(1,'step',{frames:[frame]})
  async function send(){
    const r=await fetch(url+'/api/v1/world',{method:'POST',
      headers:{cookie,origin:url,'content-type':'application/json',prefer:'return=minimal'},
      body:JSON.stringify({v:1,world,...packet})})
    assert.equal(r.status,200)
    assert.equal(r.headers.get('preference-applied'),'return=minimal')
    return r.json()
  }
  const short=await send()
  assert.equal(short.steps,1)
  assert.equal(short.requiresRead,false)
  assert.ok(!short.state)
  const full=await call(packet)
  assert.equal(full.state.programState.inputs.length,1)
  assert.equal(full.replayed,true)
  await call(write(2,'step',{frames:[move]}))
  const older=await send()
  assert.equal(older.requiresRead,true)
  assert.equal(older.appliedRevision,2)
  assert.equal(older.revision,3)
  assert.equal(older.won,true)
})

test('preview repairs a broken test without mutating code or creating progress',async t=>{
  const {call}=await fixture(t)
  const broken=structuredClone(gameSpec)
  broken.program.test[0].to='unknown'
  const {report}=await call({op:'repair',gameSpec:broken})
  assert.equal(report.status,'repaired')
  assert.equal(report.gameSpec.program.code,gameSpec.program.code)
  assert.ok(report.verification.frames>=6)
  await call({op:'read'},404)
  await call({...open,gameSpec:broken},422)
  const request={...open,gameSpec:broken,autoRepair:true}
  const {state}=await call(request)
  assert.equal(state.repair.status,'repaired')
  assert.equal(state.won,false)
  assert.equal(state.programState.steps,0)
  assert.ok((await call(request)).replayed)
})
test('unreachable program never earns a win or overwrites the world',async t=>{
  const {call}=await fixture(t)
  const broken=structuredClone(gameSpec)
  broken.program.code=broken.program.code.replace('win("Готово!")','lose("Увы!")')
  const {report}=await call({op:'repair',gameSpec:broken})
  assert.equal(report.status,'blocked')
  assert.ok(report.attempts<=12)
  await call({...open,gameSpec:broken,autoRepair:true},422)
  await call({op:'read'},404)
  await call({...open,publication:randomUUID(),autoRepair:true},422)
})
test('idle hints escalate without identifiers and clear on completing a task',async t=>{
  const {call}=await fixture(t)
  await call(open)
  const idle={...frame,action:false,repeat:170}
  const first=(await call(write(1,'step',{frames:[idle]}))).state
  assert.equal(first.guidance.level,1)
  assert.match(first.guidance.text,/кольцо/)
  assert.doesNotMatch(first.guidance.text,/ship|lamp/)
  const second=(await call(write(2,'step',{frames:[idle]}))).state
  assert.equal(second.guidance.level,2)
  assert.equal(second.profile.activity.actions,0)
  const won=(await call(write(3,'step',{frames:[move]}))).state
  assert.equal(won.guidance,null)
  assert.equal(won.profile.pattern.wins,1)
})
for(const choice of ['help','explore'])test('previous choice affects next chapter: '+choice,async t=>{
  const {call,start}=await fixture(t)
  await call(open)
  await call(write(1,'batch',{events:[
    {op:'talk',id:'intro',quest:'guide'},{op:'choose',id:'pick',quest:'guide',choice}
  ]}))
  await call(write(2,'step',{frames:[move]}))
  const next=structuredClone(gameSpec)
  next.program.code=next.program.code.replace('hide("lamp");','').replace('5,0,1','0,0,1')
  const {state}=await call(write(3,'chapter',{draft:world,gameSpec:next}))
  assert.equal(state.bonus.kind,choice==='help'?'helper':'scout')
  const wait=write(4,'step',{frames:[{...frame,action:false,repeat:110}]})
  const waiting=(await call(wait)).state
  assert.equal(!!waiting.guidance,choice==='help')
  await start()
  const finish=write(5,'step',{frames:[move]})
  const won=(await call(finish)).state
  assert.equal(won.profile.recentAttempts.length,2)
  assert.equal(won.achievements.some(x=>x.id==='scout'),choice==='explore')
  assert.equal(won.achievements.filter(x=>x.id==='detour').length,1)
  assert.deepEqual((await call(finish)).state.achievements,won.achievements)
})
test('new code plus a verified win unlocks remix, whitespace alone does not',async t=>{
  const {call}=await fixture(t)
  await call(open)
  const modified=structuredClone(gameSpec)
  modified.program.code+=' '
  const migrate=revision=>write(revision,'migrate',{resetAttempt:true,draft:world,gameSpec:modified})
  await call(migrate(1))
  assert.equal((await call(write(2,'step',{frames:[move]}))).state.achievements.length,0)
  modified.program.code=modified.program.code.replace('score(n)','score(n+2)')
  assert.equal((await call(migrate(3))).state.achievements.length,0)
  const {state}=await call(write(4,'step',{frames:[move]}))
  assert.deepEqual(state.achievements.map(a=>a.id),['remix'])
})
test('loss pattern and activity survive restart without double counting replay',async t=>{
  const {call,start}=await fixture(t)
  await call(open)
  const loss=revision=>write(revision,'step',{frames:[{...move,dx:-1}]})
  await call(loss(1))
  await call(write(2,'restart'))
  await call(loss(3))
  await call(write(4,'restart'))
  await call(write(5,'step',{frames:[frame]}))
  await start()
  const {state}=await call(write(6,'step',{frames:[frame]}))
  assert.equal(state.profile.pattern.style,'practice')
  assert.equal(state.profile.activity.actions,1)
  assert.equal(state.profile.pattern.losses,2)
})

test('assessment requires a session and never creates a world or credits a win',async t=>{
  const {call}=await fixture(t)
  const cmd={op:'assess',gameSpec:kitchen}
  await call(cmd,401,'')
  const {report}=await call(cmd)
  assert.equal(report.status,'passed')
  assert.equal(report.wins,4)
  assert.deepEqual(report.runs.map(r=>r.tactic),['reference','analog','hesitant','detour'])
  assert.ok(report.runs.every(r=>r.outcome==='win'&&r.frames<=3600))
  assert.ok(report.runs[2].frames>report.runs[0].frames)
  await call({op:'read'},404)
  await call(open)
  assert.deepEqual((await call(cmd)).report,report)
  const current=await call({op:'read'})
  assert.equal(current.revision,1)
  assert.equal(current.state.won,false)
  assert.equal(current.state.programState.steps,0)
})
test('reference success with reaction delay loss requires review',async t=>{
  const {call}=await fixture(t)
  const timed=structuredClone(gameSpec)
  timed.program.code=timed.program.code.replace('if(dx<0)','if(t>0.6)')
  const {report}=await call({op:'assess',gameSpec:timed})
  assert.equal(report.status,'review')
  assert.equal(report.runs[0].outcome,'win')
  assert.equal(report.runs[2].outcome,'lose')
  assert.ok(report.issues.includes('CHECK_TIME_PRESSURE'))
  assert.match(report.recommendations.join(' '),/пауз/)
})
test('blocked route and legacy game never report simulated wins',async t=>{
  const {call}=await fixture(t)
  const broken=structuredClone(gameSpec)
  broken.program.test[0].to='missing'
  for(const [spec,status] of [[broken,'blocked'],[makeDemoGame('Кот и 4 кристалла'),'limited']]){
    const {report}=await call({op:'assess',gameSpec:spec})
    assert.equal(report.status,status)
    assert.deepEqual(report.runs,[])
  }
})
test('director changes pace, suppresses duplicate events and respects a terminal loss',async t=>{
  const {call,start}=await fixture(t)
  const state=(await call(open)).state
  assert.equal(state.director.phase,'welcome')
  const idle=repeat=>[{...frame,action:false,repeat}]
  const playing=await call(write(1,'step',{frames:idle(70)}))
  assert.equal(playing.state.director.phase,'play')
  const help=write(2,'step',{frames:idle(120)})
  const support=await call(help)
  assert.equal(support.state.director.pace,'gentle')
  assert.equal(support.state.director.current.event,'coach')
  const seq=support.state.director.seq
  await start()
  assert.equal((await call(help)).state.director.seq,seq)
  assert.equal((await call(write(3,'step',{frames:idle(5)}))).state.director.seq,seq)
  const lost=await call(write(4,'step',{frames:[{...move,dx:-1}]}))
  assert.equal(lost.state.director.phase,'retry')
  await call(write(5,'restart'))
  const won=await call(write(6,'step',{frames:[move]}))
  assert.equal(won.state.director.phase,'celebrate')
  assert.equal(won.state.director.pace,'rest')
})
test('mentor uses trusted save, simple names, private read-only replies',async t=>{
  const {call,user}=await fixture(t)
  await call({op:'mentor'},404)
  await call(open)
  const other=await user('VisitorWolf')
  await call({op:'mentor'},404,other)
  await call({op:'mentor',topic:'id'},422)
  await call({op:'mentor',topic:'next',won:true},422)
  for(const topic of ['rules','next','explain','camp','nearby']){
    const result=await call({op:'mentor',topic})
    assert.equal(result.revision,1)
    assert.doesNotMatch(result.answer.text,/ship|lamp|guide|stage|[_{}]/)
    if(topic==='next')assert.match(result.answer.text,/кольцо/)
  }
  assert.equal((await call({op:'read'})).revision,1)
})
test('camp records both choices across three chapters and unlocks nearby landmarks',async t=>{
  const {call,start}=await fixture(t)
  await call(open)
  for(const [i,choice] of ['help','explore'].entries()){
    const n=1+i*3
    await call(write(n,'batch',{events:[{op:'talk',id:'hi'+i,quest:'guide'},
      {op:'choose',id:'pick'+i,quest:'guide',choice}]}))
    await call(write(n+1,'step',{frames:[move]}))
    await call(write(n+2,'chapter',source))
  }
  await start()
  const {state}=await call({op:'read'})
  assert.deepEqual(state.camp.landmarks.map(x=>x.id),['beacon','atlas'])
  assert.equal(state.camp.light,'warm')
  assert.equal(state.director.phase,'explore')
  const {answer}=await call({op:'mentor',topic:'nearby'})
  assert.match(answer.text,/кольцо/)
  assert.doesNotMatch(answer.text,/кристалл|lamp|ship/)
  assert.equal((await call({op:'read'})).revision,7)
})

test('0.3 mixed game: edit visuals, cold retry, finish and retain guide in chapter two',async t=>{
  const {buildMissions}=await import('../public/missions.mjs')
  const {pathFor}=await import('./demo/run.mjs')
  const {call,start}=await fixture(t)
  const game=buildMissions('Футбол · Курьер · Кафе',null,'normal')
  const inputs=pathFor(game).map(x=>x.input)
  const cut=Math.floor(inputs.length/2)
  await call({...open,gameSpec:game})
  const batch=write(1,'batch',{events:[
    {op:'talk',id:'intro',quest:'guide'},{op:'choose',id:'choice',quest:'guide',choice:'help'},
    {op:'talk',id:'gift',quest:'guide'},{op:'sample',id:'obs',seconds:120,falls:4,errors:3,cleared:false},
    {op:'decide',id:'yes',accept:true}]})
  const guide=await call(batch)
  assert.equal(guide.state.rewards.length,1)
  assert.equal(guide.state.parameters.hintDelay,4)
  const packet=write(2,'step',{frames:inputs.slice(0,cut)})
  const half=await call(packet)
  game.hero='penguin'
  game.world.time='night'
  const edit=await call(write(3,'refresh',{draft:world,gameSpec:game}))
  assert.deepEqual(edit.state.programState,half.state.programState)
  await start()
  const retry=await call(packet)
  assert.equal(retry.appliedRevision,3)
  assert.equal(retry.revision,4)
  assert.equal(retry.state.design.gameSpec.hero,'penguin')
  assert.equal(retry.state.design.gameSpec.world.time,'night')
  assert.equal((await call(batch)).state.rewards.length,1)
  const final=await call(write(4,'step',{frames:inputs.slice(cut)}))
  assert.equal(final.state.won,true)
  assert.equal(final.state.programState.steps,inputs.length)
  const next=await call(write(5,'chapter',source))
  assert.equal(next.state.past.length,1)
  assert.equal(next.state.npcs.guide.trust,2)
  assert.equal(next.state.rewards.length,1)
  assert.equal(next.state.programState.steps,0)
})

test('recovery report requires session, leaves no progress and identifies the solar hazard',async t=>{
  const {buildMissions}=await import('../public/missions.mjs')
  const {call}=await fixture(t)
  const spec=buildMissions('Открой пиццерию. Готовь заказы и получай монеты. Я курьер. Развези три посылки в нужном порядке. Почини три солнечные панели, обходя движущиеся камни',null,'hard')
  assert.equal((await call({op:'recovery',gameSpec:spec})).report.runs[1].outcome,'win')
  // Recreate the legacy hazard to keep exercising the diagnosis.
  spec.program.code=spec.program.code.replaceAll('-4+0.55*sin(t)','-4+1.5*sin(t)')
  const cmd={op:'recovery',gameSpec:spec}
  await call(cmd,401,'')
  const {report}=await call(cmd)
  assert.equal(report.status,'review')
  assert.deepEqual(report.warnings,['detour'])
  assert.match(report.runs[1].reason,/Камень/)
  assert.equal(report.returnHelps,true)
  await call({op:'read'},404)
  await call({op:'recovery',gameSpec:{...spec,program:{...spec.program,test:[]}}},422)
})
test('recovery with no press marks delayed press as not applicable',async t=>{
  const {call}=await fixture(t)
  const {report}=await call({op:'recovery',gameSpec})
  assert.equal(report.runs.at(-1).outcome,'not_applicable')
})
test('practice retry: loss, rewind, cold duplicate, reward once and hidden variable replay',async t=>{
  const {call,start,user}=await fixture(t)
  await call(open)
  await call(write(1,'batch',{events:[{op:'talk',id:'intro',quest:'guide'},
    {op:'choose',id:'aid',quest:'guide',choice:'help'},{op:'talk',id:'gift',quest:'guide'}]}))
  const idle={...frame,action:false}
  await call(write(2,'step',{frames:[frame,{...idle,repeat:1199}]}))
  const lost=await call(write(3,'step',{frames:[{...idle,repeat:120},{...move,dx:-1}]}))
  assert.equal(lost.state.programState.ended,'lose')
  const cmd=write(4,'rewind')
  await call({...cmd,revision:0},404,await user('OtherFox'))
  await call({...cmd,score:99},422)
  await call({...cmd,revision:3},409)
  const back=await call(cmd)
  assert.equal(back.state.programState.steps,1261)
  assert.equal(back.state.profile.recentAttempts.length,1)
  assert.equal(back.state.npcs.guide.trust,2)
  assert.equal(back.state.rewards.length,1)
  assert.ok(!back.state.won&&!back.state.programState.ended)
  await start()
  const retry=await call(cmd)
  assert.ok(retry.replayed)
  assert.deepEqual(retry.state,back.state)
  const won=await call(write(5,'step',{frames:[move]}))
  assert.equal(won.state.programState.score,1)
  assert.equal(won.state.won,true)
  assert.equal(won.state.rewards.length,1)
  await call(write(6,'rewind'),422)
})
test('rewind rejects short losses without changing revision and accepts normal restart',async t=>{
  const {call}=await fixture(t)
  await call(open)
  await call(write(1,'rewind'),422)
  await call(write(1,'step',{frames:[{...move,dx:-1}]}))
  assert.equal((await call(write(2,'rewind'),422)).error,'NOT_READY')
  assert.equal((await call({op:'read'})).revision,2)
  await call(write(2,'restart'))
})
test('rewind is forbidden on a published game',async t=>{
  const {call,dir}=await fixture(t)
  const publication=randomUUID(),key='pub-'+publication.replaceAll('-','')
  await writeFile(join(dir,'catalog.json'),JSON.stringify([{id:publication,game:gameSpec}]))
  await call({...write(0,'open'),publication,world:key})
  await call({...write(1,'rewind'),world:key},403)
})

test('rewind counts simulation time across mixed dt and ignores client-supplied frames',async t=>{
  const {call}=await fixture(t)
  await call(open)
  const idle={dx:0,dz:0,action:false,dt:.05}
  await call(write(1,'step',{frames:[{...idle,repeat:40},{...idle,dt:.025,repeat:80},{...move,dx:-1}]}))
  await call(write(2,'rewind',{frames:[move]}),422)
  const back=await call(write(2,'rewind'))
  assert.equal(back.state.programState.steps,21)
  assert.ok(Math.abs(back.state.programState.player.t-1.05)<1e-8)
})
test('practice replay beyond the bounded workload refuses without erasing progress',async t=>{
  const {call}=await fixture(t)
  await call(open)
  for(let i=1;i<=30;i++)await call(write(i,'step',{frames:[{...frame,action:false,repeat:1200}]}))
  await call(write(31,'step',{frames:[{...move,dx:-1}]}))
  assert.equal((await call(write(32,'rewind'),413)).error,'TOO_LARGE')
  const s=await call({op:'read'})
  assert.equal(s.revision,32)
  assert.equal(s.state.programState.steps,36001)
})

async function secondChapter(t,choice){
  const api=await fixture(t)
  const {call}=api
  await call(open)
  await call(write(1,'batch',{events:[{op:'talk',id:'hi',quest:'guide'},
    {op:'choose',id:'dec',quest:'guide',choice}]}))
  await call(write(2,'step',{frames:[move]}))
  const next=await call(write(3,'chapter',source))
  return {...api,next}
}
const respondToGuide=(choice,revision=4,id='reply')=>write(revision,'batch',{events:[{op:'bond',id,choice}]})

for(const [choice,kind] of [['help','lantern'],['explore','atlas']]){
  test('R3 guide '+kind+' from choice to memory after cold restart',async t=>{
    const {call,start,next,user}=await secondChapter(t,choice)
    assert.equal(next.state.bond.kind,kind)
    assert.equal(next.state.bond.status,'offered')
    const trust=next.state.npcs.guide.trust
    const join=respondToGuide('join')
    await call({op:'mentor',topic:'memory'},404,await user('OtherBear'))
    await call({...join,events:[{...join.events[0],trust:99}]},422)
    const active=await call(join)
    assert.equal(active.state.bond.status,'active')
    await call(respondToGuide('solo',5,'change'),422)
    const lost=await call(write(5,'step',{frames:[{...move,dx:-1}]}))
    assert.equal(lost.state.bond.status,'active')
    assert.equal(lost.state.npcs.guide.trust,trust)
    await call(write(6,'restart'))
    const finish=write(7,'step',{frames:[move]})
    const done=await call(finish)
    assert.equal(done.state.bond.status,'complete')
    assert.equal(done.state.npcs.guide.trust,trust+1)
    assert.equal(done.state.achievements.filter(a=>a.id==='friends-'+kind).length,1)
    await start()
    const retry=await call(finish)
    assert.ok(retry.replayed)
    assert.deepEqual(retry.state,done.state)
    const third=await call(write(8,'chapter',source))
    assert.ok(third.state.camp.landmarks.some(x=>x.id==='friends-'+kind))
    assert.equal(third.state.npcs.guide.trust,trust+1)
    assert.equal(third.state.past.at(-1).bond.status,'complete')
    const answer=(await call({op:'mentor',topic:'memory'})).answer
    assert.match(answer.text,kind==='atlas'?/карт/:/фонарик/)
    if(kind==='atlas'){
      const marks=third.state.past.at(-1).bond.markers
      assert.deepEqual(marks,[{x:3,z:0,label:'Находка 1'}])
    }
    assert.doesNotMatch(JSON.stringify(answer),/m0_|ship|lamp|friends-/)
    assert.equal((await call({op:'read'})).revision,9)
  })
}
test('R3 solo and ignored invitations are optional and have no penalty',async t=>{
  for(const solo of [true,false]){
    const {call,next}=await secondChapter(t,'help')
    if(solo)await call(respondToGuide('solo'))
    const {state}=await call(write(solo?5:4,'step',{frames:[move]}))
    assert.ok(state.won)
    assert.equal(state.bond.status,solo?'declined':'expired')
    assert.equal(state.npcs.guide.trust,next.state.npcs.guide.trust)
    assert.ok(!state.achievements.some(a=>a.id.startsWith('friends-')))
  }
})
test('R3 lantern offers an earlier hint and persists through cosmetic refresh',async t=>{
  const {call}=await secondChapter(t,'help')
  await call(respondToGuide('join'))
  const changed=structuredClone(gameSpec)
  changed.hero='penguin'
  await call(write(5,'refresh',{draft:world,gameSpec:changed}))
  const {state}=await call(write(6,'step',{frames:[{...frame,action:false,repeat:80}]}))
  assert.equal(state.bond.status,'active')
  assert.ok(state.guidance?.text)
  assert.equal(state.bond.text,state.guidance.text)
})
test('R3 invitation cannot be invented and invalid choices roll back the batch',async t=>{
  const {call}=await fixture(t)
  await call(open)
  await call(respondToGuide('join',1),422)
  const {state,revision}=await call({op:'read'})
  assert.equal(revision,1)
  assert.equal(state.bond,undefined)
  const other=await secondChapter(t,'explore')
  await other.call(write(4,'batch',{events:[{op:'bond',id:'a',choice:'join'},{op:'bond',id:'b',choice:'solo'}]}),422)
  assert.equal((await other.call({op:'read'})).state.bond.status,'offered')
})
test('R3 quality is authenticated and read-only with no implicit publication',async t=>{
  const {call}=await fixture(t)
  const cmd={op:'quality',gameSpec,previous:{...gameSpec,hero:'penguin'}}
  await call(cmd,401,'')
  const {report}=await call(cmd)
  assert.equal(report.status,'review')
  assert.deepEqual(report.comparison,{sameCode:true,sameTrace:true})
  await call({op:'read'},404)
  await call(open)
  await call({...cmd,previous:{}},422)
  assert.equal((await call({op:'read'})).revision,1)
})

test('World memory reaches only the owner’s generation request, and only as a summary',async t=>{
  const seen=[]
  const {call,cookie,post,user}=await fixture(t,'',{fixture:true,key:'test',router:{},imageKey:'',
    generateCode:async({memory})=>{seen.push(memory);return kitchen}})
  await call(open)
  await call(write(1,'batch',{events:[{op:'talk',id:'intro',quest:'guide'},
    {op:'choose',id:'decision',quest:'guide',choice:'explore'}]}))
  const request={worldId:world,prompt:'Курьер доставляет посылку',memory:{trust:999}}
  assert.equal((await post('game-specs',request,await user('OtherRunner'))).status,409)
  assert.equal(seen.length,0)
  const response=await post('game-specs',request,cookie)
  assert.equal(response.status,200)
  assert.ok((await response.json()).data.quality.status)
  assert.equal(seen[0].choice,'explore')
  assert.equal(seen[0].trust,0)
  assert.doesNotMatch(JSON.stringify(seen),/TesterFox|programState|inputs|draft-|999/)
})
test('Mobile step receipts omit inputs, and a 60 Hz loss rewinds after one minute',async t=>{
  const {call,cookie,url}=await fixture(t)
  await call(open)
  for(let i=1;i<=4;i++)await call(write(i,'step',{frames:[{...frame,action:false,dt:1/60,repeat:1200}]}))
  const res=await fetch(url+'/api/v1/world',{method:'POST',headers:{cookie,origin:url,prefer:'return=play','content-type':'application/json'},
    body:JSON.stringify({v:1,world,...write(5,'step',{frames:[{...move,dx:-1,dt:1/60}]})})})
  const result=await res.json()
  assert.equal(result.delta.ended,'lose')
  assert.equal(result.state,undefined)
  const back=await call(write(6,'rewind'))
  assert.equal(back.state.programState.steps,4621)
})

test('World saves do not exhaust the studio write quota',async t=>{
  const {call,post,cookie}=await fixture(t)
  await call(open)
  for(let i=1;i<=46;i++)await call(write(i,'step',{frames:[{...frame,action:false}]}))
  const response=await post('game-specs',{prompt:'Пиццерия в городе'},cookie)
  assert.equal(response.status,200)
})

test('deleting a draft checks ownership and revision and clears the saved run and receipts',async t=>{
  const {call,user,start}=await fixture(t)
  const other=await user('OtherPlayer')
  await call(open)
  await call(write(1,'remove'),401,'')
  await call(write(1,'remove'),409,other)
  await call(write(0,'remove'),409)
  await call(open,200,other)
  await call(write(1,'remove'))
  await start()
  await call({op:'read'},404)
  assert.equal((await call({op:'read'},200,other)).revision,1)
  assert.equal((await call(open)).revision,1)
})

test('Глава и карточка записываются вместе, устаревшие правки и повтор не теряют победу',async t=>{
  const {post,cookie,call,start,url,dir}=await fixture(t)
  const {DatabaseSync}=await import('node:sqlite')
  const legacy=new DatabaseSync(join(dir,'drafts.sqlite'))
  const card={owner:'TesterFox',id:world,updatedAt:Date.now(),version:1,idea:'Космос',source:'demo',gameSpec}
  legacy.exec('CREATE TABLE shelves(owner TEXT PRIMARY KEY, rev INTEGER NOT NULL, data TEXT NOT NULL)')
  legacy.prepare('INSERT INTO shelves VALUES(?,?,?)').run(card.owner,1,JSON.stringify([card]))
  legacy.close()
  const shelf=async()=> (await (await fetch(url+'/api/v1/drafts',{headers:{cookie}})).json()).data
  assert.equal((await shelf()).rev,1)
  await call({...open,draftVersion:1})
  await call(write(1,'step',{frames:[move]}))
  const chapter=write(2,'chapter',{draft:world,gameSpec:kitchen,draftVersion:1,chapterCard:{idea:'Пиццерия',rev:0,source:'demo'}})
  await call(chapter,409)
  assert.equal((await call({op:'read'})).state.won,true)
  assert.equal((await shelf()).drafts[0].version,1)
  chapter.chapterCard.rev=1
  assert.equal((await call(chapter)).state.chapter,2)
  assert.equal((await call(chapter)).replayed,true)
  const after=await shelf()
  assert.equal(after.rev,2)
  assert.equal(after.drafts[0].version,2)
  assert.equal(after.drafts[0].past.length,1)
  assert.equal(after.drafts[0].gameSpec.title,kitchen.title)
  assert.equal((await post('drafts',{rev:2,drafts:[],remove:{id:world,worldRev:2}},cookie)).status,409)
  await call(write(3,'migrate',{...source,resetAttempt:true,draftVersion:1}),409)
  await start()
  assert.equal((await call({op:'read'})).state.chapter,2)
})
