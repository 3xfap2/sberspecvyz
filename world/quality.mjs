import {assess,simulate} from './assessment.mjs'
import {parseGame,suitableText} from '../game-spec.mjs'
import {createProgram} from '../public/game-program.mjs'
import {hash} from './contract.mjs'
import {check} from './core/common.mjs'

// A coarse comparison of observed changes. Cosmetic strings, coordinates,
// model names, object IDs and time spent walking are deliberately excluded.
function trace(){
  const changes=[],ids=new Map()
  let previous='',technical=false,presses=0
  function key(id){
    if(id==null)return null
    if(!ids.has(id))ids.set(id,ids.size)
    return ids.get(id)
  }
  function observe(input,index,game){
    if(input.action)presses++
    const visible=Array.from(game.objects.values()).filter(o=>o.visible).length
    const state=JSON.stringify([key(game.focus?.id),game.score,visible,game.ended])
    if(state!==previous)changes.push(state)
    previous=state
    if(/\b(?:m\d+_[a-z0-9_]+|[a-z]+_[a-z0-9_]+)\b/i.test(game.hint))technical=true
  }
  return {observe,finish:()=>({signature:hash([changes,presses]),transitions:Math.max(0,changes.length-1),technical})}
}
function initialize(spec,t){
  t.observe({},0,createProgram(spec.program.code,suitableText))
}
const tips={
  TECHNICAL_HINT:'Замени служебный код в подсказке понятным названием.',
  PRESS_OPTIONAL:'Проверь, должна ли кнопка действия влиять на победу.',
  ORDER_SENSITIVE:'Проверь, понятно ли, с какой цели начать и как вернуться после ошибки.',
  REPEATED_TRACE:'Сравни действия, изменения счёта и условия финала с предыдущей игрой.',
  SAME_CODE:'Если нужна новая механика, измени правило и проверь его в игре.'
}
export async function quality(raw,previous){
  const t=trace()
  // Only parseGame-approved code may enter the simulator.
  let spec
  const base=await assess(raw,t.observe,game=>{spec=game;initialize(game,t)})
  if(!spec)return base
  const {signature,transitions,technical}=t.finish()
  const issues=[...base.issues]
  const probes=[]
  if(technical)issues.push('TECHNICAL_HINT')
  const program=spec.program,route=program.test
  if(route.some(s=>s.press)){
    const run=await simulate({...program,test:route.map(s=>({...s,press:false}))},'noPress')
    probes.push(run)
    if(run.outcome==='win')issues.push('PRESS_OPTIONAL')
  }
  const other=route.find(step=>step.to!==route[0].to)
  if(other){
    const run=await simulate({...program,test:[other,...route]},'wrongFirst')
    probes.push(run)
    if(run.outcome!=='win')issues.push('ORDER_SENSITIVE')
  }
  let comparison=null
  if(previous!==undefined){
    const before=parseGame(previous)
    check(before?.template==='program','INVALID_SPEC')
    const old=trace()
    initialize(before,old)
    const result=await simulate(before.program,'reference',old.observe)
    check(result.outcome==='win','INVALID_SPEC')
    const sameCode=before.program.code===program.code
    const sameTrace=old.finish().signature===signature
    comparison={sameCode,sameTrace}
    if(sameCode)issues.push('SAME_CODE')
    else if(sameTrace)issues.push('REPEATED_TRACE')
  }
  return {...base,status:base.status==='blocked'?'blocked':issues.length?'review':'passed',
    issues,probes,comparison,metrics:{...base.metrics,transitions},
    recommendations:[...base.recommendations,...issues.filter(i=>tips[i]).map(i=>tips[i])]}
}
