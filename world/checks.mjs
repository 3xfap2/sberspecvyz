import {quality} from './quality.mjs'
import {hash} from './contract.mjs'

// Per-server queue. Only compact diagnostics are retained, never a player's history.
export function qualityQueue(probe=quality){
  const jobs=new Map(), ready=new Map(), waiting=[]
  let running=0
  function drain(){
    while(running<3&&waiting.length){
      running++
      const {key,game,before,done}=waiting.shift()
      Promise.resolve().then(()=>probe(game,before)).then(({status,issues,metrics,comparison})=>{
        const result={status,issues,metrics,comparison}
        ready.set(key,result)
        if(ready.size>64)ready.delete(ready.keys().next().value)
        done(result)
      }).catch(()=>done({status:'deferred',reason:'CHECK_FAILED'})).finally(()=>{
        running--
        jobs.delete(key)
        drain()
      })
    }
  }
  return async(game,before)=>{
    const key=hash([game,before])
    if(ready.has(key))return structuredClone(ready.get(key))
    if(!jobs.has(key)){
      if(waiting.length>=128)return {status:'deferred',reason:'BUSY'}
      jobs.set(key,new Promise(done=>waiting.push({key,game,before,done})))
      drain()
    }
    return structuredClone(await jobs.get(key))
  }
}
