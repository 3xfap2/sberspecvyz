import {mkdtemp,rm} from 'node:fs/promises'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {performance,monitorEventLoopDelay} from 'node:perf_hooks'
import {setImmediate as yieldThread} from 'node:timers/promises'
import {fileURLToPath} from 'node:url'
import {sqlite} from './storage.mjs'
import {adapter651} from './adapter.mjs'
import {createWorld} from './index.mjs'
import {kitchenDemo} from '../forge.mjs'

// In-process load on the dispatcher and a real temporary WAL database.
// No HTTP, Go authentication, browser, third-party services or Redis.
const adapter=await adapter651(fileURLToPath(new URL('../',import.meta.url)))
const gameSpec=kitchenDemo('Пиццерия в городе',null,'normal')
const frame={dx:0,dz:0,dt:1/60,action:false,repeat:120}
async function bench(players){
  const dir=await mkdtemp(join(tmpdir(),'world-load-'))
  const store=sqlite(join(dir,'test.sqlite'))
  const call=createWorld({store,policies:adapter.policies,resolveSource:c=>adapter.design(c.gameSpec)})
  const times={},errors={},delay=monitorEventLoopDelay({resolution:10})
  delay.enable()
  await new Promise(r=>setTimeout(r,25))
  const start=performance.now()
  try{
    await Promise.all(Array.from({length:players},async(_,i)=>{
      const user='fixture-'+i
      let revision=0
      async function send(op,extra={}){
        const then=performance.now()
        const res=await call(user,{v:1,op,world:'draft-abcd-1234',...extra,
          ...(op==='read'?{}:{revision,requestId:'req'+revision})})
        ;(times[op]??=[]).push(performance.now()-then)
        if(!res.ok||res.revision!==revision+Number(op!=='read'))throw Error(res.error??'REVISION')
        revision=res.revision
        await yieldThread()
        return res.state
      }
      try{
        await send('open',{gameSpec,draft:'draft-abcd-1234'})
        for(let j=0;j<3;j++)await send('step',{frames:[frame]})
        await send('batch',{events:[{op:'talk',id:'hi',quest:'guide'},
          {op:'sample',segment:'kitchen',seconds:40,errors:1,falls:0,cleared:false,id:'demo'}]})
        const state=await send('read')
        if(state.programState.steps!==360||state.samples.length!==1)throw Error('STATE')
      }catch(e){errors[e.message]=(errors[e.message]??0)+1}
    }))
    const ms=Math.round(performance.now()-start)
    await new Promise(r=>setTimeout(r,20))
    const all=Object.values(times).flat()
    const stats=a=>{
      a.sort((a,b)=>a-b)
      const p=n=>Math.round(a[Math.ceil(n*a.length)-1]*10)/10
      return {p50:p(.5),p95:p(.95),p99:p(.99),max:p(1)}
    }
    console.log(JSON.stringify({players,operations:all.length,errors,ms,opsPerSec:Math.round(all.length*1000/ms),
      latencyMs:stats(all),byOp:Object.fromEntries(Object.entries(times).map(([k,a])=>[k,stats(a)])),
      maxLoopDelayMs:Math.round(delay.max/1e6),rssMiB:Math.round(process.memoryUsage().rss/1048576)}))
    if(Object.keys(errors).length)process.exitCode=1
  }finally{
    delay.disable()
    store.close()
    await rm(dir,{recursive:true,force:true,maxRetries:5})
  }
}
for(const players of [50,100,500])await bench(players)
