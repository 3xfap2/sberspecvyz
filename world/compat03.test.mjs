import test from 'node:test'
import assert from 'node:assert/strict'
import {buildMissions} from '../public/missions.mjs'
import {verifyProgram} from '../public/game-program.mjs'
import {suitableText} from '../game-spec.mjs'
import {pathFor} from './demo/run.mjs'
import {assess} from './assessment.mjs'
import {repairProgram} from './repair.mjs'
import {play,runtimeId} from './program.mjs'

const mixed=()=>buildMissions('Футбол · Курьер · Кафе',null,'normal')
const wide={...mixed(),program:{
  "v": 1,
  "code": "let n=0; function setup(){arena(50);spawn('a','ring',40,0,1);spawn('b','star',-40,0,1);hint('К кольцу и к звезде');focus('a');} function tick(){if(near('a',1)){n=1;focus('b');}if(n==1&&near('b',1))win('Готово!');}",
  "test": [
    {
      "to": "a",
      "press": false,
      "wait": 0
    },
    {
      "to": "b",
      "press": false,
      "wait": 0
    }
  ]
}}
for(const radius of [18,30,50,60])test('0.3: reference parity, radius '+radius,async()=>{
  const game=structuredClone(wide)
  game.program.code=game.program.code.replace('arena(50)','arena('+radius+')').replaceAll('40',String(radius-2))
  const {frames}=verifyProgram(game.program,suitableText)
  const report=await assess(game)
  assert.equal(report.runs[0].frames,frames)
  assert.equal(report.wins,4)
  assert.equal(pathFor(game).length,frames)
})
test('0.3: audit fixture 397 frames, no repair required',async()=>{
  const report=await assess(wide)
  assert.equal(report.status,'passed')
  assert.equal(report.runs[0].frames,397)
  assert.equal((await repairProgram(wide)).attempts,0)
})
test('0.3: impossible final condition cannot be repaired by changing the witness',async()=>{
  const game=structuredClone(wide)
  game.program.code=game.program.code.replace('n==1','n==2')
  assert.equal((await assess(game)).status,'blocked')
  const result=await repairProgram(game)
  assert.equal(result.status,'blocked')
  assert.ok(result.attempts<=12)
})
for(const kind of ['missing','short'])test('0.3: late mission target '+kind,async()=>{
  const game=mixed()
  const last=game.program.test.at(-1).to
  if(kind==='missing')game.program.test.at(-1).to='missing'
  else game.program.test.pop()
  const before=structuredClone(game)
  const report=await repairProgram(game)
  assert.deepEqual(game,before)
  assert.equal(report.status,'repaired')
  assert.equal(report.gameSpec.program.code,game.program.code)
  assert.equal(report.gameSpec.program.test.at(-1).to,last)
  assert.equal((await assess(report.gameSpec)).runs[0].outcome,'win')
})
test('0.3: runtime mismatch preserves the attempt until explicit restart',async()=>{
  const s={design:{gameSpec:wide}}
  await play(s,null)
  s.programState.runtimeId='previous'
  const before=structuredClone(s)
  await assert.rejects(play(s,[pathFor(wide)[0].input]),{code:'MIGRATION_REQUIRED'})
  assert.deepEqual(s,before)
  await play(s,null)
  assert.equal(s.programState.runtimeId,runtimeId)
})
test('0.3: unversioned journals need matching visible state before adoption',async()=>{
  const s={design:{gameSpec:wide}}
  const frame=pathFor(wide)[0].input
  await play(s,null)
  await play(s,[frame])
  delete s.programState.runtimeId
  const bad=structuredClone(s)
  bad.programState.player.x+=1
  await assert.rejects(play(bad,[frame]),{code:'MIGRATION_REQUIRED'})
  await play(s,[frame])
  assert.equal(s.programState.steps,2)
  assert.equal(s.programState.runtimeId,runtimeId)
})
