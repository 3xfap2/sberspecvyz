import {setImmediate as pause} from 'node:timers/promises'
import {createProgram,verifyProgram,walkTo} from '../public/game-program.mjs'
import {parseGame,suitableText} from '../game-spec.mjs'
import {normalize} from './contract.mjs'
import {validate} from './core/validation.mjs'
import {check} from './core/common.mjs'

// Follow only a well-formed prefix to discover the actual focus of a later
// mission. This is a hint for candidate ordering, never proof of a win.
function prefixFocus(game,test){
  let frames=0
  function tick(x=0,z=0,press=false){
    if(++frames>3600)throw Error('budget')
    game.step(x,z,press,.05)
  }
  try{
    for(const step of test){
      const o=game.objects.get(step?.to)
      if(!o||!Number.isFinite(step.wait)||step.wait<0||step.wait>15||typeof step.press!=='boolean')return
      walkTo(game,o,tick)
      if(step.press&&!game.ended)tick(0,0,true)
      for(let i=0;i<Math.round(step.wait*20)&&!game.ended;i++)tick()
      if(game.ended)return
    }
    return game.focus?.id
  }catch{return}
}

// A bounded search for a witness. Never rewrite the game code or the victory condition.
export async function repairProgram(raw){
  check(raw?.template==='program'&&raw.program?.v===1,'INVALID_SPEC')
  const {code,test}=raw.program
  check(Array.isArray(test)&&test.length<=36,'INVALID_SPEC')
  let game
  try{game=createProgram(code,suitableText)}catch{check(false,'INVALID_SPEC')}
  const original=parseGame(raw)
  if(original)return {status:'valid',gameSpec:original,changes:[],attempts:0}
  const targets=[...game.objects.keys()]
  const candidates=[]
  function offer(route,change){
    if(candidates.length<12&&route.length&&route.length<=36)candidates.push({route,change})
  }
  const missing=test.findIndex(step=>!game.objects.has(step?.to))
  const focus=prefixFocus(game,missing<0?test:test.slice(0,missing))
  const used=new Set(test.map(step=>step?.to))
  const ordered=[...new Set([focus,...targets.filter(t=>!used.has(t)),...targets])].filter(t=>game.objects.has(t))
  if(missing>=0){
    for(const to of ordered)offer(test.with(missing,{...test[missing],to}),{op:'target',index:missing,to})
  }else if(focus){
    for(const press of [false,true])offer([...test,{to:focus,press,wait:0}],{op:'append',to:focus,press})
  }
  for(let i=test.length-1;i>=0&&candidates.length<(focus?12:10);i--){
    const step=test[i]
    if(typeof step?.press==='boolean')offer(test.with(i,{...step,press:!step.press}),{op:'press',index:i})
  }
  for(const to of ordered.filter(to=>to!==focus).slice(0,6)){
    for(const press of [false,true])offer([...test,{to,press,wait:0}],{op:'append',to,press})
  }
  let attempts=0
  for(const {route,change} of candidates){
    await pause()
    attempts++
    const gameSpec=parseGame({...raw,program:{v:1,code,test:route}})
    if(!gameSpec)continue
    const verification=verifyProgram(gameSpec.program,suitableText)
    return {status:'repaired',changes:[change],gameSpec,verification,attempts}
  }
  return {status:'blocked',attempts,changes:[],reason:'NO_VERIFIED_ROUTE'}
}

// Move only mandatory keys stuck behind a lock, never remove a gate or make a secret mandatory.
export function repairGraph(raw,policies){
  check(raw?.map&&!raw.gameSpec,'INVALID_MAP')
  const design=structuredClone(raw)
  const m=design.map,changes=[]
  for(let round=0;round<=8;round++){
    const result=validate(m)
    if(result.status==='passed'){
      normalize(design,policies)
      return {status:changes.length?'repaired':'valid',changes,design,verification:result}
    }
    const blocked=()=>({status:'blocked',changes:[],issues:result.issues})
    if(!result.reachable||round===8||result.issues.some(x=>x.code==='CYCLE'))return blocked()
    const seen=new Set(result.reachable)
    const gate=m.edges.find(e=>seen.has(e.a)!==seen.has(e.b)&&e.needs.length)
    if(!gate)return blocked()
    const needs=new Set(gate.needs)
    for(const key of needs){
      const quest=m.quests.find(q=>q.id===key)
      if(quest)for(const item of quest.needs)needs.add(item)
    }
    const item=m.items.find(x=>needs.has(x.id)&&!seen.has(x.area)&&!x.optional&&!x.secret)
    if(!item)return blocked()
    const to=seen.has(gate.a)?gate.a:gate.b
    changes.push({op:'moveKey',item:item.id,from:item.area,to})
    item.area=to
  }
}
