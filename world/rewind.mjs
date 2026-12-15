import {check} from './core/common.mjs'
import {play,compatibleRuntime,runtime} from './program.mjs'

// A practice retry in a private draft. Keep account history, including the loss.
// Never accept a position, score, checkpoint or journal from the caller.
export async function rewind(s){
  const p=s.programState
  check(!s.won&&p?.ended==='lose','NOT_READY')
  check(compatibleRuntime(p.runtimeId),'MIGRATION_REQUIRED')
  check(p.steps<=36000,'TOO_LARGE')
  const prefix=structuredClone(p.inputs)
  let removed=0
  while(prefix.length&&removed<3-1e-8){
    const row=prefix.at(-1)
    removed+=row[3]
    if(--row[4]===0)prefix.pop()
  }
  check(prefix.length,'NOT_READY')
  // A local interpreter cache is discarded on any error or failed commit.
  const pool=runtime(1)
  const initialize=await play(s,null,pool,'practice')
  initialize?.()
  let frames=[],size=0
  async function flush(){
    const publish=await play(s,frames,pool,'practice')
    check(!s.programState.ended,'INVALID_PROGRESS')
    publish?.()
    frames=[]
    size=0
  }
  for(const [dx,dz,action,dt,n,jump] of prefix){
    let left=n
    while(left>0){
      const repeat=Math.min(left,1200-size)
      frames.push({dx,dz,action,dt,repeat,...jump&&{jump}})
      left-=repeat
      size+=repeat
      if(size===1200)await flush()
    }
  }
  if(size)await flush()
}
