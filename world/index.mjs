import {qualityQueue} from './checks.mjs'
import {invite,updateBond} from './bond.mjs'
import {quality} from './quality.mjs'
import {direct,mentor} from './director.mjs'
import {recovery} from './recovery.mjs'
import {rewind} from './rewind.mjs'
import {assess} from './assessment.mjs'
import {repairGraph,repairProgram} from './repair.mjs'
import {setImmediate as yieldThread} from 'node:timers/promises'
import {play,runtime} from './program.mjs'
import {saveProgress} from './progress.mjs'
import {check,id} from './core/common.mjs'
import {hash,token,allowed,normalize} from './contract.mjs'
import {migrate,chapter,continueWorld,edit,event} from './world.mjs'
const fields={remove:[],quality:['gameSpec','previous'],rewind:[],recovery:['gameSpec'],assess:['gameSpec'],mentor:['topic'],repair:['design','gameSpec'],migrate:['draft','gameSpec','resetAttempt'],chapter:['draft','gameSpec','autoRepair'],step:['frames'],restart:[],open:['draft','publication','gameSpec','autoRepair'],refresh:['draft','publication','gameSpec'],save:['progress'],generate:['prompt'],create:['design'],edit:['design'],read:[],batch:['events'],continue:['prompt'],validate:['design']}
const known=new Set(('INVALID_PROGRESS INVALID_SOURCE INVALID INVALID_SPEC INVALID_LABEL INVALID_POLICY INVALID_GENRE INVALID_MAP INVALID_RULE OPTIONAL_REQUIRED NOT_READY OPEN_WORLD INVALID_EVENT NOT_FOUND FORBIDDEN CONFLICT TOKEN_REUSED GENERATOR_UNAVAILABLE GENERATOR_INVALID MIGRATION_REQUIRED FINISHED DUPLICATE_REWARD TOO_LARGE UNAUTHORIZED OUT_OF_RANGE CHOICE_CLOSED LOCKED UNAVAILABLE NO_OFFER').split(' '))
export function createWorld({store,policies={},...options}){
  check(store)
  const pending=new Map(),pool=runtime()
  const diagnose=options.diagnose??qualityQueue()
  let assessing=0
  // Share a short CPU budget across bursts of simultaneous requests.
  let gate=Promise.resolve(),nextYield=0
  function schedule(){
    gate=gate.then(async()=>{
      if(performance.now()>=nextYield){
        await yieldThread()
        nextYield=performance.now()+10
      }
    })
    return gate
  }
  // Only call with a verified server principal and approved game events.
  return async function dispatch(user,c,guard){
    try{
      check(typeof user==='string'&&user.trim()&&user.length<=128,'UNAUTHORIZED')
      check(typeof c?.op==='string'&&c?.v===1&&id(c.world)&&Object.hasOwn(fields,c.op))
      check(Buffer.byteLength(JSON.stringify(c))<=131072,'TOO_LARGE')
      const mode=['read','validate','repair','assess','recovery','quality','mentor'].includes(c.op)
      allowed(c,['op','world','v',...fields[c.op],...(mode?[]:['requestId','revision'])])
      c=structuredClone(c)
      if(['assess','recovery','quality'].includes(c.op)){
        check(assessing<3,'SERVICE_UNAVAILABLE')
        assessing++
        try{
          const report=c.op==='quality'?await quality(c.gameSpec,c.previous):
            await (c.op==='assess'?assess:recovery)(c.gameSpec)
          return {ok:true,v:1,report}
        }
        finally{assessing--}
      }
      if(c.op==='repair'){
        check((c.design!==undefined)!==(c.gameSpec!==undefined))
        const report=c.design!==undefined?repairGraph(c.design,policies):await repairProgram(c.gameSpec)
        return {ok:true,v:1,report}
      }
      if(c.op==='validate'){normalize(c.design,policies);return {ok:true,v:1,valid:true}}
      const k=hash(['world4',user,c.world])
      if(c.op==='mentor'||c.op==='read'){
        const data=await store.read(k);check(data,'NOT_FOUND')
        invite(data.state)
        if(c.op==='mentor')return {ok:true,v:1,revision:data.revision,answer:mentor(data.state,c.topic)}
        data.state.achievements??=[]
        if(!data.state.director)direct(data.state,'read')
        return {ok:true,v:1,...data}
      }
      check(Number.isSafeInteger(c.revision)&&c.revision>=0&&token(c.requestId))
      if(c.op==='remove'){
        check(/^draft-[0-9a-f]{1,8}-[0-9a-f]{1,8}$/.test(c.world),'FORBIDDEN')
        await store.remove(k,c.revision,guard)
        return {ok:true,v:1}
      }
      const digest=hash(c),tokens=[['request',c.requestId,digest]]
      async function replay(){
        const r=await store.lookup(k,'request',c.requestId)
        if(!r)return null
        check(r.digest===digest,'TOKEN_REUSED')
        const current=await store.read(k)
        invite(current.state)
        return {ok:true,v:1,replayed:true,appliedRevision:r.rev,...current}
      }
      const cached=await replay()
      if(cached)return cached
      const prev=await store.read(k)
      if((prev?.revision??0)!==c.revision)return await replay()??{ok:false,v:1,error:'CONFLICT'}
      check(['generate','create','open'].includes(c.op)?!prev:!!prev,prev?'CONFLICT':'NOT_FOUND')
      await schedule()
      let state=prev?.state,publish
      if(state){state.achievements??=[];invite(state)}
      const run=frames=>play(state,frames,pool,k,options.snapshots)
      if(['open','refresh','chapter','migrate'].includes(c.op)){
        check(options.resolveSource,'INVALID_SOURCE')
        let repair
        if(c.autoRepair!==undefined)check(typeof c.autoRepair==='boolean')
        if(c.autoRepair){
          check(c.draft===c.world&&c.publication===undefined,'INVALID_SOURCE')
          const report=await repairProgram(c.gameSpec)
          check(report.status!=='blocked','INVALID_SPEC')
          c.gameSpec=report.gameSpec
          repair={status:report.status,changes:report.changes,attempts:report.attempts}
        }
        const before=state?.design?.gameSpec
        const design=await options.resolveSource(c)
        if(c.op==='open')state=chapter(design,policies)
        else if(c.op==='chapter'){
          check(state.won,'NOT_READY')
          state=chapter(design,policies,state)
        }else if(c.op==='migrate'){
          check(c.resetAttempt===true,'MIGRATION_REQUIRED')
          state=migrate(state,design,policies)
        }else edit(state,design,policies)
        if(repair)state.repair=repair
        // Diagnostics never modify game rules or grant progress. Avoid storing
        // full probe output in every save, and never block play on a busy worker.
        if(options.autoQuality===true&&c.op!=='refresh'&&design.gameSpec?.template==='program'){
          state.quality=await diagnose(design.gameSpec,before?.template==='program'?before:undefined)
        }
      }
      if(c.op==='create')state=chapter(c.design,policies)
      if(c.op==='save')saveProgress(state,c.progress)
      if(c.op==='edit')edit(state,c.design,policies)
      if(c.op==='continue'||c.op==='generate'){
        const job=hash([k,c.requestId,digest])
        if(!pending.has(job))pending.set(job,continueWorld(state,c,{...options,policies},job).finally(()=>pending.delete(job)))
        state=await pending.get(job)
      }
      if(state.design.gameSpec?.template==='program'&&!state.programState)publish=await run(null)
      if(c.op==='step'){
        check(Array.isArray(c.frames),'INVALID_PROGRESS')
        publish=await run(c.frames)
      }
      if(c.op==='rewind'){
        check(c.world.startsWith('draft-'),'FORBIDDEN')
        await rewind(state)
      }
      if(c.op==='restart'){
        check(!state.won,'FINISHED')
        if(state.design.gameSpec?.template==='program')publish=await run(null)
        else delete state.resume
      }
      if(c.op==='batch'){
        check(Array.isArray(c.events)&&c.events.length>0&&c.events.length<=64)
        const seen=new Map()
        for(const e of c.events){
          check(token(e?.id),'INVALID_EVENT')
          const d=hash(e)
          const old=seen.get(e.id)??(await store.lookup(k,'event',e.id))?.digest
          if(old){check(old===d,'TOKEN_REUSED');continue}
          seen.set(e.id,d);tokens.push(['event',e.id,d])
          await event(state,e,policies)
        }
      }
      if(state.won)state.resume=null
      updateBond(state,c.op)
      direct(state,c.op)
      try{
        const revision=await store.commit(k,c.revision,state,tokens,guard)
        publish?.()
        return {ok:true,v:1,revision,state}
      }catch(err){
        if(err?.code==='CONFLICT'){const result=await replay();if(result)return result}
        throw err
      }
    }catch(err){return {ok:false,v:1,error:known.has(err?.code)?err.code:'SERVICE_UNAVAILABLE'}}
  }
}
