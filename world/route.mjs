import {guardDraft} from '../drafts.mjs'
import {qualityQueue} from './checks.mjs'
import {sessionQueue} from './session-queue.mjs'
import {dirname,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {hash} from './contract.mjs'
import {check} from './core/common.mjs'
import {adapter651,worldKey} from './adapter.mjs'
import {createWorld} from './index.mjs'

const root=fileURLToPath(new URL('../',import.meta.url))
const status={CONFLICT:409,TOKEN_REUSED:409,MIGRATION_REQUIRED:409,NOT_FOUND:404,FORBIDDEN:403,
  TOO_LARGE:413,GENERATOR_INVALID:502,GENERATOR_UNAVAILABLE:503,SERVICE_UNAVAILABLE:503}
const own=new Set(['remove','quality','recovery','rewind','assess','mentor','repair','open','refresh','read','save','validate','step','restart','chapter','migrate'])
function personal(c){
  if(own.has(c.op))return true
  return c.op==='batch'&&Array.isArray(c.events)&&c.events.every(e=>['sample','decide','talk','choose','tick','bond'].includes(e?.op))
}

// One instance per app. Do not initialize SQLite or connect to Redis until first use.
export function createWorldRoute({catalogPath,findCatalogGame,messenger,redisUrl,respond,readJson,worldOptions={},shelf}){
  const sessions=sessionQueue()
  const diagnose=qualityQueue()
  async function principalFor(login){
    return worldOptions.resolvePrincipal?worldOptions.resolvePrincipal(login):hash(['igrolab-login',login])
  }
  async function memory(login,id){
    if(typeof id!=='string'||!/^draft-[0-9a-f]{1,8}-[0-9a-f]{1,8}$/.test(id))return null
    pending??=init().catch(err=>{pending=undefined;throw err})
    const dispatch=await pending
    const result=await dispatch(await principalFor(login),{op:'read',v:1,world:id})
    if(!result.ok)return null
    const s=result.state
    // Whitelist facts only. Never forward the account, input log or user-supplied chat.
    return {chapter:s.chapter,won:s.won,difficulty:s.difficulty,hero:s.design.gameSpec.hero,
      trust:s.npcs.guide?.trust,choice:s.npcs.guide?.choice??s.relationships.guide?.choice,
      companion:s.bond?.kind,style:s.profile.pattern?.style,
      accomplishments:s.achievements.slice(-6).map(a=>a.id)}
  }
  let pending,store,client,closed=false
  async function init(){
    const [{sqlite},adapter]=await Promise.all([import('./storage.mjs'),adapter651(root)])
    if(closed)throw Error('Closed')
    function resolveSource(c){
      const pub=c.publication!==undefined
      check(pub?c.draft===undefined&&c.gameSpec===undefined:!!c.gameSpec,'INVALID_SOURCE')
      let key
      try{key=worldKey(pub?'publication':'draft',pub?c.publication:c.draft)}catch{check(false,'INVALID_SOURCE')}
      check(key===c.world,'INVALID_SOURCE')
      let spec=c.gameSpec
      if(pub){
        const id=c.publication.toLowerCase()
        const game=findCatalogGame(id)??messenger.getFeed().posts.find(p=>p.id===id&&p.game)
        check(game,'NOT_FOUND')
        spec=game.game
      }
      try{return adapter.design(spec)}catch{check(false,'INVALID_SPEC')}
    }
    const cache={get:key=>client?.isReady?client.get(key):undefined,
      set:(key,value,opts)=>client?.isReady?client.set(key,value,opts):undefined}
    store=sqlite(resolve(dirname(catalogPath),'world-v4.sqlite'),{cache:redisUrl?cache:undefined})
    if(redisUrl){
      // A missing library, an unavailable instance or a broken URL must not block saves.
      import('redis').then(({createClient})=>{
        if(closed)return
        client=createClient({url:redisUrl,disableOfflineQueue:true,socket:{
          connectTimeout:1200,reconnectStrategy:n=>Math.min(5000,200+300*n)}})
        client.on('error',()=>{})
        return client.connect()
      }).catch(()=>{})
    }
    return createWorld({store,resolveSource,policies:{...adapter.policies,...worldOptions.policies},
      diagnose,autoQuality:worldOptions.autoQuality??true,autoRepair:worldOptions.autoRepair,snapshots:worldOptions.snapshots,generator:worldOptions.generator,timeoutMs:worldOptions.timeoutMs})
  }
  async function handle(request,response,requireUser){
    response.setHeader('cache-control','no-store')
    const fail=(code,error)=>respond(response,code,{v:1,ok:false,error})
    if(request.method!=='POST'){
      response.setHeader('Allow','POST')
      return fail(405,'METHOD')
    }
    let login
    try{login=await sessions.verify(requireUser,request)}
    catch{
      if(response.headersSent||response.destroyed)return
      response.setHeader('Retry-After','1')
      return fail(503,'SERVICE_UNAVAILABLE')
    }
    if(!login)return // Existing server already wrote the authentication error.
    if(!/^application\/json(?:;|$)/i.test(request.headers['content-type']||''))return fail(415,'CONTENT_TYPE')
    if(Number(request.headers['content-length'])>131072)return fail(413,'TOO_LARGE')
    let c
    try{c=await readJson(request,131072)}catch{return fail(400,'INVALID')}
    if(!c||typeof c!=='object'||Array.isArray(c))return fail(400,'INVALID')
    if(['user','userId','login','author','owner'].some(k=>Object.hasOwn(c,k)))return fail(422,'INVALID')
    if(!personal(c)){
      // Only a trusted server integration may approve generated designs, results or rewards.
      try{
        if(await worldOptions.authorize?.(login,structuredClone(c))!==true)return fail(403,'FORBIDDEN')
      }catch{return fail(403,'FORBIDDEN')}
    }
    try{
      const principal=await principalFor(login)
      if(typeof principal!=='string'||!principal.trim())return fail(403,'FORBIDDEN')
      pending??=init().catch(err=>{pending=undefined;throw err})
      const dispatch=await pending
      let guard
      if(shelf&&c.world?.startsWith?.('draft-')){
        if(c.op==='remove'){
          shelf.read(login)
          guard=db=>{
            const row=db.prepare('SELECT data FROM shelves WHERE owner=?').get(login)
            check(!row||!JSON.parse(row.data).some(d=>d.id===c.world),'CONFLICT')
          }
        }
        if(['open','chapter','refresh','migrate'].includes(c.op)){
          shelf.read(login)
          const {draftVersion,chapterCard}=c
          delete c.draftVersion
          delete c.chapterCard
          guard=guardDraft(login,c,draftVersion,chapterCard)
        }
      }
      const result=await dispatch(principal,c,guard)
      // Skip the growing input journal on routine mobile saves.
      if(result.ok&&c.op==='step'&&request.headers.prefer==='return=play'&&!result.replayed){
        const {revision,state:s}=result
        const {ended,steps}=s.programState
        return respond(response,200,{ok:true,revision,delta:{ended,steps,won:s.won,bond:s.bond,
          achievements:s.achievements,guidance:s.guidance,npcs:s.npcs}})
      }
      // Optional acknowledgement for clients already running the simulation.
      if(result.ok&&c.op==='step'&&request.headers.prefer==='return=minimal'){
        const {state,...receipt}=result
        const p=state.programState
        response.setHeader('Preference-Applied','return=minimal')
        return respond(response,200,{...receipt,chapter:state.chapter,won:state.won,
          ...(p?{steps:p.steps,ended:p.ended,score:p.score}:{}),requiresRead:!!result.replayed&&result.revision!==result.appliedRevision})
      }
      return respond(response,result.ok?200:(status[result.error]??422),result)
    }catch{return fail(503,'SERVICE_UNAVAILABLE')}
  }
  return {handle,memory,diagnose,principalFor,close(){
    closed=true
    sessions.close()
    if(client?.isOpen)client.destroy()
    store?.close()
  }}
}
