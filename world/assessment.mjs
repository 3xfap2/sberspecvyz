import {routeFor} from '../public/season.mjs'
import {chapterMission} from '../public/missions.mjs'
import {setImmediate as pause} from 'node:timers/promises'
import {createProgram,walkTo} from '../public/game-program.mjs'
import {parseGame,suitableText} from '../game-spec.mjs'
import {check} from './core/common.mjs'

const fixes={
  REFERENCE_FAILED:'Перепроверь маршрут в штатном интерпретаторе.',
  CHECK_ANALOG_MOVEMENT:'Проверь радиусы целей и движение джойстиком по диагонали.',
  CHECK_TIME_PRESSURE:'Проверь, хватает ли времени для паузы перед действием.',
  CHECK_RECOVERY_AFTER_DETOUR:'Проверь путь обратно после ухода в сторону.',
  NO_START_CUE:'Добавь начальную подсказку или отметку цели.',
  REPEATED_TARGET:'Проверь, достаточно ли отличаются действия у повторяющейся цели.',
  NEAR_FRAME_LIMIT:'Проверь длину маршрута и суммарное время ожидания.'
}
const tactics=['reference','analog','hesitant','detour']

// The reference follows verifyProgram at 20 Hz. Every simulation owns a fresh interpreter.
export async function simulate(program,tactic,observe){
  const game=createProgram(program.code,suitableText)
  let frames=0,index=0,stalled=false,injected=0
  const tick=(dx=0,dz=0,action=false)=>{
    if(frames>=3600||game.ended)return
    game.step(dx,dz,action,.05)
    observe?.({dx,dz,action,dt:.05},index,game)
    frames++
  }
  let outcome
  try{
    for(const step of program.test){
      if(game.ended||frames>=3600)break
      index++
      const obj=game.objects.get(step.to)
      if(!obj){outcome='missing';break}
      if(tactic==='hesitant')for(let i=0;i<12;i++)tick()
      if(tactic==='extra'&&index===1){tick(0,0,true);injected++}
      if(tactic==='detour'||tactic==='return'){
        injected++
        const side=index%2?1:-1
        for(let i=0;i<6;i++)tick(0,side)
        if(tactic==='return')for(let i=0;i<6;i++)tick(0,-side)
      }
      if(!walkTo(game,obj,tick,tactic==='analog'))stalled=true
      if(tactic==='retry'&&step.press&&!injected&&!game.ended){
        injected++
        for(let i=0;i<10;i++)tick()
      }
      if(step.press)tick(0,0,true)
      const wait=Math.round(step.wait*20)
      for(let i=0;i<wait&&!game.ended&&frames<3600;i++)tick()
      await pause()
    }
  }catch{outcome='runtime'}
  return {tactic,outcome:outcome||game.ended||(frames>=3600?'budget':stalled?'stalled':'unfinished'),
    frames,seconds:frames/20,lastStep:index,...(tactic==='reference'||tactic==='analog'||tactic==='hesitant'?{}:{injected}),...(game.ended==='lose'?{reason:game.hint}:{})}
}

export async function assess(raw,observe,prepare){
  check(raw&&typeof raw==='object'&&!Array.isArray(raw),'INVALID_SPEC')
  const spec=parseGame(raw)
  if(!spec||raw.template&&raw.template!==spec.template)
    return {status:'blocked',scope:'parser',runs:[],issues:['INVALID_SPEC_OR_ROUTE']}
  if(spec.template!=='program')return {status:'limited',scope:'schema',template:spec.template??'explore',
    runs:[],issues:['NO_PROGRAM_SIMULATION']}
  prepare?.(spec)
  const runs=[]
  for(const name of tactics)runs.push(await simulate(spec.program,name,name==='reference'?observe:undefined))
  // The opening program is also retained in older drafts. Measure subsequent stages separately.
  const stages=[]
  let alternate
  if(spec.season){
    if(spec.director?.paths.length)alternate=await simulate(chapterMission(spec,[spec.director.paths[0].task],1).program,'reference')
    for(const [index,route] of routeFor(spec).entries()){
      if(route==='match')stages.push({kind:'match',seconds:120})
      else if(index)stages.push(await simulate(chapterMission(spec,route,index).program,'reference'))
      else stages.push(runs[0])
    }
  }
  const wins=runs.filter(r=>r.outcome==='win').length
  const targets=new Set(spec.program.test.map(x=>x.to)).size
  const presses=spec.program.test.filter(x=>x.press).length
  const setup=createProgram(spec.program.code,suitableText)
  const models=new Set([...setup.objects.values()].map(o=>o.model)).size
  const issues=[]
  const blocked=runs[0].outcome!=='win'||stages.some(s=>s.outcome&&s.outcome!=='win')||!!alternate&&alternate.outcome!=='win'
  if(blocked)issues.push('REFERENCE_FAILED')
  if(runs[1].outcome!=='win')issues.push('CHECK_ANALOG_MOVEMENT')
  if(runs[2].outcome!=='win')issues.push('CHECK_TIME_PRESSURE')
  if(runs[3].outcome!=='win')issues.push('CHECK_RECOVERY_AFTER_DETOUR')
  if(!setup.hint&&!setup.focus)issues.push('NO_START_CUE')
  if(targets===1&&spec.program.test.length>=4)issues.push('REPEATED_TARGET')
  if(runs[0].frames>=3240)issues.push('NEAR_FRAME_LIMIT')
  return {scope:'program',...(alternate?{alternate}:{}),...(stages.length?{stages}:{}),status:blocked?'blocked':issues.length?'review':'passed',
    runs,wins,issues,recommendations:issues.map(k=>fixes[k]),metrics:{targets,presses,models,objects:setup.objects.size,routeLength:spec.program.test.length}}
}
