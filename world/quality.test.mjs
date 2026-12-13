import test from 'node:test'
import assert from 'node:assert/strict'
import {quality} from './quality.mjs'
import {buildMissions} from '../public/missions.mjs'
import {makeDemoGame} from '../game-spec.mjs'
const source=buildMissions('Кафе',null,'normal')
const game=(code,test)=>({...source,program:{v:1,code,test}})
const step=(to,press=false)=>({to,press,wait:0})
const code=`function setup(){
  spawn("first","ring",5,0,1);focus("first");hint("Иди к кольцу");
}
function tick(){if(near("first",1)){score(2);win("Готово!");}}`
const base=game(code,[step('first')])
test('quality: rename, text and reposition have the same observed trace',async()=>{
  const edited=game(code.replaceAll('first','renamed').replace('5,0','8,0').replace('кольцу','цели'),[step('renamed')])
  const report=await quality(edited,base)
  assert.deepEqual(report.comparison,{sameCode:false,sameTrace:true})
  assert.ok(report.issues.includes('REPEATED_TRACE'))
  assert.equal(report.status,'review')
})
test('quality: different score affects comparison without a uniqueness claim',async()=>{
  const report=await quality(game(code.replace('score(2)','score(7)'),base.program.test),base)
  assert.deepEqual(report.comparison,{sameCode:false,sameTrace:false})
  assert.equal(report.status,'passed')
})
test('quality: optional and required presses are distinguished',async()=>{
  const extra=await quality(game(code,[step('first',true)]))
  assert.ok(extra.issues.includes('PRESS_OPTIONAL'))
  const required=await quality(game(code.replace('if(near','if(action&&near'),[step('first',true)]))
  assert.equal(required.probes[0].outcome,'unfinished')
  assert.ok(!required.issues.includes('PRESS_OPTIONAL'))
})
test('quality: wrong first target can end the attempt while reference remains valid',async()=>{
  const spec=game(`let seen=0;function setup(){
    spawn("a","ring",5,0,1);spawn("b","star",-5,0,1);focus("a");hint("К кольцу");}
    function tick(){
      if(near("a",1)){seen=1;focus("b");}
      if(near("b",1)){if(seen==0)lose("Попробуй снова");else win("Успех!");}
    }`,[step('a'),step('b')])
  const before=structuredClone(spec)
  const report=await quality(spec)
  assert.equal(report.status,'review')
  assert.ok(report.issues.includes('ORDER_SENSITIVE'))
  assert.equal(report.probes[0].outcome,'lose')
  assert.equal(report.runs[0].outcome,'win')
  assert.deepEqual(spec,before)
})
test('quality: technical hint is flagged, original program stays intact',async()=>{
  const report=await quality(game(code.replace('Иди к кольцу','Иди к m0_desk'),base.program.test))
  assert.ok(report.issues.includes('TECHNICAL_HINT'))
})
test('quality: blocked game and legacy template do not get simulated wins',async()=>{
  const bad=await quality(game(code,[step('missing')]))
  assert.equal(bad.status,'blocked')
  assert.deepEqual(bad.runs,[])
  const legacy=await quality(makeDemoGame('Кот и 4 кристалла'))
  assert.equal(legacy.status,'limited')
})

test('quality: the maze can be completed without presses and the mentor respects the result',async()=>{
  const {mentor}=await import('./director.mjs')
  const gameSpec=buildMissions('Пройди лабиринт. Каждую пятую секунду двери меняются',null,'hard')
  const report=await quality(gameSpec)
  assert.ok(!report.issues.includes('PRESS_OPTIONAL'))
  const s={quality:report,design:{gameSpec},past:[],programState:{objects:[]}}
  assert.doesNotMatch(mentor(s,'rules').text,/кнопк/)
})

test('World queue limits simultaneous checks and reuses a version without sharing mutable state',async()=>{
  const {qualityQueue}=await import('./checks.mjs')
  let count=0,max=0,running=0
  const diagnose=qualityQueue(async()=>{
    count++;max=Math.max(max,++running)
    await new Promise(resolve=>setImmediate(resolve))
    running--
    return {status:'passed',issues:[]}
  })
  const results=await Promise.all(Array.from({length:100},(_,i)=>diagnose({seed:i%20})))
  assert.equal(count,20)
  assert.equal(max,3)
  assert.ok(results.every(r=>r.status==='passed'))
  results[0].issues.push('test')
  assert.deepEqual((await diagnose({seed:0})).issues,[])
})
