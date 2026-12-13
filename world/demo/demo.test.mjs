import test from 'node:test'
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {mkdtemp,writeFile,rm} from 'node:fs/promises'
import {demo,inspect} from './run.mjs'
import {offlineGame,stories} from './stories.mjs'

test('three chapters via Go, restart, duplicate receipt, support, history, timer warning',async()=>{
  const result=await demo()
  assert.equal(result.checks.chapters,3)
  assert.equal(result.checks.recovery.rewards,1)
  assert.deepEqual(result.chapters.map(c=>c.report.wins),[4,4,3])
  assert.deepEqual(result.chapters[2].report.issues,['CHECK_TIME_PRESSURE'])
  assert.deepEqual(result.chapters.map(c=>c.score),[460,30,25])
  for(const c of result.chapters){
    const stages=c.report.stages||[c.report.runs[0]]
    assert.equal(c.points.length,stages.reduce((n,stage)=>n+stage.frames,stages.length-1))
    assert.equal(c.events.at(-1),'complete')
  }
  assert.doesNotMatch(JSON.stringify(result),/igrolab_session|password|DemoFox|DemoOwl|Bearer /)
})
test('external export supports raw GameSpec and team API envelope',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'expert-input-'))
  t.after(()=>rm(dir,{recursive:true,force:true,maxRetries:5}))
  const game=await offlineGame(stories[0])
  for(const [index,data] of [game,{game},{data:{game}}].entries()){
    const file=join(dir,index+'.json')
    await writeFile(file,JSON.stringify(data))
    assert.equal((await inspect(file)).status,'passed')
  }
  const bad=join(dir,'bad.json')
  await writeFile(bad,JSON.stringify({...game,program:{...game.program,test:[]}}))
  assert.equal((await inspect(bad)).status,'blocked')
})
