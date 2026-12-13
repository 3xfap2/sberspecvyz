import {simulate} from './assessment.mjs'
import {parseGame} from '../game-spec.mjs'
import {check} from './core/common.mjs'

// Each run starts from setup. A retry is a new simulation, never a saved win.
export async function recovery(raw){
  check(raw?.template==='program','INVALID_SPEC')
  const game=parseGame(raw)
  check(game?.template==='program','INVALID_SPEC')
  const runs=[]
  for(const name of ['reference','detour','return','extra','retry']){
    const run=await simulate(game.program,name)
    if(name==='retry'&&!run.injected)run.outcome='not_applicable'
    runs.push(run)
  }
  const [reference,detour,back]=runs
  const warnings=runs.filter(r=>!['win','not_applicable'].includes(r.outcome)).map(r=>r.tactic)
  return {status:reference.outcome!=='win'?'blocked':warnings.length?'review':'passed',
    runs,warnings,returnHelps:detour.outcome!=='win'&&back.outcome==='win'}
}
