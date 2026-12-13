import test from 'node:test'
import assert from 'node:assert/strict'
import {buildMissions,chapterMission} from '../public/missions.mjs'
import {verifyProgram} from '../public/game-program.mjs'
import {prepareSeason,routeFor,createRun} from '../public/season.mjs'
import {pathFor} from './demo/run.mjs'
import {play} from './program.mjs'
import {parseGame,suitableText} from '../game-spec.mjs'

const prompts=['Курьер','Пиццерия','Построй мост','Пройди лабиринт','Вырасти тыкву','Питомник','Кафе',
  'Почини маяк','Парковка','Погоня','Построй город','Мелодия','Спаси яйца от лавы','Отведи друзей к ракете',
  'Аквариум','Обменяй ракушки','Зажги фонари','Почини солнечные панели','Светофоры']

test('all 19 non-football stories have five playable stages, over 90 seconds of reference play and one total',()=>{
  for(const difficulty of ['easy','normal','hard'])for(const prompt of prompts){
    const game=prepareSeason(buildMissions(prompt,null,difficulty))
    assert.equal(parseGame(game)?.season,'festival',prompt)
    const route=routeFor(game)
    assert.equal(route.length,5)
    let frames=0
    for(const [index,keys] of route.entries()){
      const stage=index?chapterMission(game,keys,index):game
      frames+=verifyProgram(stage.program,suitableText).frames
    }
    assert.ok(frames>1800,prompt)
    const points=pathFor(game)
    assert.equal(points.length,frames+4)
    assert.ok(points.at(-1).point[2]>=200)
  }
})
test('football waits for input, keeps playing after goals and runs two complete halves against moving NPCs',async()=>{
  for(const difficulty of ['easy','normal','hard']){
    const legacy=buildMissions('Мальчик играет в футбол',null,difficulty)
    const spec=parseGame(prepareSeason(legacy))
    const run=createRun(spec)
    assert.ok(run.match)
    const striker=run.objects.get('striker')
    assert.equal([...run.objects.values()].filter(o=>o.model==='buddy').length,5)
    for(let i=0;i<120;i++)run.step(0,0,false,.05)
    assert.match(run.board,/1 тайм · 1:00/)
    const inputs=[]
    let second=false,goal=false
    for(let i=0;i<5000&&!run.ended;i++){
      const x=run.focus.x-run.state.x,z=run.focus.z-run.state.z
      const near=Math.hypot(x,z)<1.9
      const frame={dx:near?0:Math.sign(x),dz:near?1:Math.sign(z),action:near&&i%5===0,dt:.05}
      inputs.push(frame)
      run.step(frame.dx,frame.dz,frame.action,.05)
      if(i===18)assert.notEqual(striker.z,6)
      if(run.board.includes('2 тайм'))second=true
      if(run.hint.includes('Гол')||run.hint.includes('забили')){goal=true;assert.ok(!run.ended)}
    }
    assert.ok(second&&goal&&run.ended&&inputs.length>=2400)
    const world={design:{gameSpec:spec},profile:{finished:0},attempt:{samples:0},chapter:1}
    await play(world)
    for(let i=0;i<inputs.length;i+=850)await play(world,inputs.slice(i,i+850))
    assert.equal(world.programState.ended,run.ended)
    assert.equal(world.programState.steps,inputs.length)
    assert.equal(world.programState.score,run.score)
  }
})
test('football combined with a delivery keeps the requested tasks and adds a match',()=>{
  const spec=prepareSeason(buildMissions('Футбол и курьер'))
  const run=createRun(spec)
  for(const {input:f} of pathFor({...spec,season:undefined}))run.step(f.dx,f.dz,f.action,f.dt)
  assert.ok(run.waiting&&!run.ended)
  run.step(0,0,false,.05)
  assert.equal(run.index,0)
  run.step(0,0,true,.05)
  assert.ok(run.match&&run.score>0&&!run.ended)
})

test('0.5 saves are replayed and compared before upgrade',async()=>{
  const s={design:{gameSpec:buildMissions('Курьер')}}
  const frame={dx:1,dz:0,action:false,dt:.05}
  await play(s)
  await play(s,[frame])
  const legacy='42d920ee5880cb09ccf82cc1b4015625688552c17581a77cb71f5044ff943cde'
  s.programState.runtimeId=legacy
  const damaged=structuredClone(s)
  damaged.programState.player.x+=2
  await assert.rejects(play(damaged,[frame]),/MIGRATION_REQUIRED/)
  await play(s,[frame])
  assert.equal(s.programState.steps,2)
  assert.notEqual(s.programState.runtimeId,legacy)
})

test('API campaign goes through training and a full match, including server replay',async()=>{
  const {generateFixture}=await import('../campaign.browser.mjs')
  const spec=await generateFixture({key:'test',model:'fake',router:{timeout:2000,retries:0},longPlay:true,difficulty:'normal',prompt:'Динозавр играет в футбол с роботами на вулкане'})
  assert.equal(spec.world.biome,'volcano')
  const run=createRun(spec)
  const inputs=pathFor({...spec,season:undefined}).map(f=>f.input)
  for(const f of inputs)run.step(f.dx,f.dz,f.action,f.dt)
  assert.ok(run.waiting)
  while(!run.ended&&inputs.length<4200){
    const f={dx:0,dz:1,action:run.waiting||inputs.length%15===0,dt:.05}
    inputs.push(f)
    run.step(f.dx,f.dz,f.action,f.dt)
  }
  assert.equal([...run.objects.values()].filter(o=>o.model==='robot').length,3)
  assert.ok(run.ended&&inputs.length>=2400)
  const state={design:{gameSpec:spec},profile:{finished:0},attempt:{samples:0},chapter:1}
  await play(state)
  for(let i=0;i<inputs.length;i+=850)await play(state,inputs.slice(i,i+850))
  assert.equal(state.programState.ended,run.ended)
  assert.equal(state.programState.score,run.score)
})
