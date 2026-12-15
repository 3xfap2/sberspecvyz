import {readFileSync} from 'node:fs'
import {track,afterPlay} from './companion.mjs'
import {createHash} from 'node:crypto'
import {setImmediate as yieldThread} from 'node:timers/promises'
import {createRun} from '../public/season.mjs'
import {suitableText} from '../game-spec.mjs'
import {check} from './core/common.mjs'
import {finishRun} from './core/profile.mjs'
import {allowed,hash} from './contract.mjs'

// Ignore checkout line endings. A different interpreter must never silently
// replay hidden variables under new rules. Explicit restart remains available.
export const runtimeId=hash(readFileSync(new URL('../public/game-program.mjs',import.meta.url),'utf8').replaceAll('\r\n','\n'))
// 0.5 saves never call the four new commands. Rebuild them from inputs and compare state.
export const compatibleRuntime=id=>id===runtimeId||id==='e2d36cda5052df3ee27d6d73e553e98f57d6e0147d999212711508f06ab30c0a'||id==='42d920ee5880cb09ccf82cc1b4015625688552c17581a77cb71f5044ff943cde'
const visibleState=g=>[g.state,[...g.objects.values()],g.score,g.hint,g.focus?.id??null]
const savedState=p=>[p.player,p.objects,p.score,p.hint,p.focus]

// A live interpreter is borrowed exclusively. A failed CAS must discard it.
// The durable fallback is always the journal, including after process restart.
export function runtime(limit=128){
  const pool=new Map()
  return {
    take(key){
      const game=pool.get(key)
      pool.delete(key)
      return game
    },
    put(key,game){
      pool.set(key,game)
      if(pool.size>limit)pool.delete(pool.keys().next().value)
    }
  }
}

function validated(frames){
  check(Array.isArray(frames)&&frames.length>0&&frames.length<=1200,'INVALID_PROGRESS')
  let count=0
  return frames.map(f=>{
    allowed(f,['dx','dz','dt','action','repeat','jump'])
    const {dx,dz,dt,action,jump=false,repeat=1}=f
    check([dx,dz,dt].every(Number.isFinite)&&Math.hypot(dx,dz)<=Math.SQRT2+1e-8&&
      dt>0&&dt<=.05&&typeof action==='boolean'&&typeof jump==='boolean'&&(!jump||repeat===1)&&Number.isSafeInteger(repeat)&&repeat>0,'INVALID_PROGRESS')
    count+=repeat
    check(count<=1200,'TOO_LARGE')
    return [dx,dz,action,dt,repeat,jump]
  })
}

export async function play(s,frames=null,pool,scope,codec){
  const spec=s.design.gameSpec
  check(spec?.template==='program','INVALID_PROGRESS')
  const prior=frames===null?null:s.programState
  check(!prior?.runtimeId||compatibleRuntime(prior.runtimeId),'MIGRATION_REQUIRED')
  check(!prior?.ended,'FINISHED')
  if(!prior){s.trail=null;s.guidance=null;if(s.profile)delete s.profile.activity}
  const fresh=frames===null?[]:validated(frames)
  const journal=prior?.inputs??[]
  const code=spec.program.code
  const tag=()=>createHash('sha256').update(JSON.stringify([scope,s.chapter,runtimeId,spec.season,spec.stages,spec.director,spec.blockChapter,spec.robotTeam,spec.world.seed,spec.difficulty,code,journal])).digest('hex')
  // Backfill only when importing a v3 attempt without observation data.
  // Normal cold replays already have a trail and must never count twice.
  const backfill=prior?.steps>0&&!s.trail&&!!s.profile
  let game=prior?.runtimeId===runtimeId&&!backfill&&pool?.take(tag())
  let steps=prior?.steps??0
  try{
    if(!spec.season&&!game&&!backfill&&prior?.runtimeId===runtimeId&&prior.snapshot&&codec&&codec.version===prior.snapshot.version){
      try{
        const restored=codec.restore(code,structuredClone(prior.snapshot.data),suitableText)
        const visible=visibleState(restored)
        if(!restored.ended&&typeof restored.step==='function'&&
          hash(visible)===hash(savedState(prior)))game=restored
      }catch{game=null}
    }
    if(!game){
      game=createRun(spec,suitableText)
      let replayed=0
      for(const [x,z,action,dt,n,jump] of journal){
        for(let i=0;i<n;i++){
          game.step(x,z,action,dt,jump)
          if(backfill)track(s,game,replayed+1)
          if(++replayed%256===0)await yieldThread()
        }
      }
      check(replayed===steps&&!game.ended,'INVALID_PROGRESS')
      if(prior)check(hash(visibleState(game))===hash(savedState(prior)),'MIGRATION_REQUIRED')
    }
    for(const [x,z,action,dt,n,jump] of fresh){
      let used=0
      while(used<n&&!game.ended){
        game.step(x,z,action,dt,jump)
        track(s,game,steps+1)
        used++
        if(++steps%256===0)await yieldThread()
      }
      const last=journal.at(-1)
      if(!jump&&last&&!last[5]&&last[0]===x&&last[1]===z&&last[2]===action&&last[3]===dt)last[4]+=used
      else journal.push(jump?[x,z,action,dt,used,true]:[x,z,action,dt,used])
      if(game.ended)break
    }
    const {score,hint,ended,focus,state,objects}=game
    s.programState={runtimeId,steps,inputs:journal,player:{...state},score,hint,ended,focus:focus?.id??null,
      objects:structuredClone([...objects.values()])}
    // Only the trusted host may provide a versioned, JSON-compatible codec.
    if(!spec.season&&codec&&!ended){
      try{
        const data=JSON.stringify(codec.capture(game))
        if(data&&Buffer.byteLength(data)<=65536)
          s.programState.snapshot={version:codec.version,data:JSON.parse(data)}
      }catch{ /* The journal remains authoritative. */ }
    }
    s.line=hint
    s.won=ended==='win'
    s.ending=ended?{id:ended,label:hint}:null
    afterPlay(s)
    if(s.won)finishRun(s)
    if(!ended&&pool){
      const key=tag()
      return ()=>pool.put(key,game)
    }
  }catch(err){if(err?.code==='MIGRATION_REQUIRED')throw err;check(false,'INVALID_PROGRESS')}
}
