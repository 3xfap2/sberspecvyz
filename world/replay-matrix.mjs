// Feed the JSONL from recovery-matrix on stdin. Only local corpus games are expected.
import {createInterface} from 'node:readline'
import {createReadStream} from 'node:fs'
import assert from 'node:assert/strict'
import {buildMissions} from '../public/missions.mjs'
import {createProgram,walkTo} from '../public/game-program.mjs'
import {suitableText} from '../game-spec.mjs'
import {simulate} from './assessment.mjs'
import {play} from './program.mjs'
import {rewind} from './rewind.mjs'
import {chapter} from './world.mjs'
import {adapter651} from './adapter.mjs'
import {fileURLToPath} from 'node:url'

const adapter=await adapter651(fileURLToPath(new URL('../',import.meta.url)))
const stats={losses:0,restored:0,finished:{}}
for await(const line of createInterface({input:process.argv[2]?createReadStream(process.argv[2]):process.stdin})){
  if(!line.trim())continue
  const record=JSON.parse(line)
  if(!record.prompt||record.runs[1].outcome!=='lose')continue
  const spec=buildMissions(record.prompt,null,record.difficulty)
  assert.equal(record.seed,spec.world.seed)
  const s=chapter(adapter.design(spec),adapter.policies)
  const inputs=[]
  const result=await simulate(spec.program,'detour',frame=>inputs.push(JSON.parse(JSON.stringify(frame))))
  assert.deepEqual(result,record.runs[1])
  const send=async frames=>{
    for(let i=0;i<frames.length;i+=1200)await play(s,frames.slice(i,i+1200))
  }
  await play(s,null)
  await send(inputs)
  assert.equal(s.programState.ended,'lose')
  stats.losses++
  await rewind(s)
  const p=s.programState
  assert.equal(p.steps,inputs.length-60)
  assert.equal(s.profile.recentAttempts.length,1)
  assert.ok(!p.ended&&!s.won)
  const game=createProgram(spec.program.code,suitableText)
  for(const f of inputs.slice(0,p.steps))game.step(f.dx,f.dz,f.action,f.dt)
  assert.deepEqual(p.player,game.state)
  assert.deepEqual(p.objects,[...game.objects.values()])
  assert.equal(p.score,game.score)
  stats.restored++
  // Offline control only. Follow the remaining ordered targets from the restored focus.
  const route=spec.program.test
  const start=route.findIndex(step=>step.to===p.focus)
  assert.ok(start>=0)
  const next=[]
  const tick=(dx=0,dz=0,action=false)=>{
    if(game.ended||next.length>=3600)return
    next.push({dx,dz,action,dt:.05})
    game.step(dx,dz,action,.05)
  }
  for(const step of route.slice(start)){
    if(game.ended||next.length>=3600)break
    const o=game.objects.get(step.to)
    walkTo(game,o,tick)
    if(step.press)tick(0,0,true)
    for(let i=0;i<Math.round(step.wait*20);i++)tick()
  }
  await send(next)
  assert.equal(s.programState.ended,game.ended)
  const outcome=game.ended||'unfinished'
  stats.finished[outcome]=(stats.finished[outcome]||0)+1
  console.log(JSON.stringify({seed:record.seed,steps:p.steps,focus:p.focus,outcome}))
}
assert.ok(stats.losses>0)
console.log(JSON.stringify(stats))
