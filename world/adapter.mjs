import {hash} from './contract.mjs'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'

// Only stable server-owned identifiers. A world key never grants access.
export function worldKey(kind,raw){
  if(typeof raw!=='string')throw Error('BAD_ID')
  if(kind==='publication'&&/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(raw))return 'pub-'+raw.toLowerCase().replaceAll('-','')
  if(kind==='draft'&&/^draft-[0-9a-f]{1,8}-[0-9a-f]{1,8}$/.test(raw))return raw
  throw Error('BAD_ID')
}
export async function adapter651(trustedRoot){
  const load=n=>import(pathToFileURL(resolve(trustedRoot,n)))
  const {parseGame}=await load('game-spec.mjs')
  const {planRegion,validRoute}=await load('public/expedition.mjs')
  const {makeCourse}=await load('public/course.mjs')
  const genres={program:'program',explore:'explore',race:'race',islands:'parkour',survival:'survival',puzzle:'custom',flight:'flight',expedition:'expedition'}
  const policies={
    program:level=>({hintDelay:{easy:4,normal:8,hard:10}[level]}),
    flight:level=>({ringRadius:{easy:1.15,normal:1,hard:.9}[level]}),
    expedition:level=>({beaconHintRange:{easy:1.3,normal:1,hard:.8}[level]})
  }
  // Cache only successful validation of identical JSON. Never share mutable game data.
  const validated=new Map()
  function spec(raw){
    const key=hash(JSON.stringify(raw))
    if(validated.has(key))return structuredClone(validated.get(key))
    const game=parseGame(raw)
    if(!game||!Object.hasOwn(genres,game.template??'explore'))throw Error('INVALID_SPEC')
    if(raw.template&&game.template!==raw.template)throw Error('TEMPLATE_CHANGED')
    if(['flight','expedition'].includes(game.template)&&!validRoute(planRegion(game)))throw Error('INVALID_ROUTE')
    validated.set(key,structuredClone(game))
    if(validated.size>64)validated.delete(validated.keys().next().value)
    return game
  }
  // Existing rules stay authoritative. No synthetic copy of items or of the keeper.
  function design(raw){
    const gameSpec=spec(raw)
    const map={seed:gameSpec.world?.seed??0,story:gameSpec.story,start:'stage',goal:'stage',
      difficulty:gameSpec.difficulty,areas:[{id:'stage',label:'Игровая площадка',seconds:60}],edges:[],items:[],quests:[{id:'guide',npcId:'guide',speaker:'Мира',label:'Познакомиться с Мирой',area:'stage',needs:[],optional:true}]}
    return {map,genre:genres[gameSpec.template??'explore'],gameSpec,win:{custom:'cleared'},
      endings:gameSpec.adventure?[{id:'hidden',label:'Тайна пещеры',when:{custom:'secret'}},
        {id:'valley',label:'Ворота открыты',when:{custom:'cleared'}}]:[]}
  }
  // The host must verify the run and original state BEFORE calling this function.
  // Never expose raw snapshots from an untrusted browser as evidence.
  function completed(raw,state,runId,sector=1){
    const g=spec(raw)
    if(typeof runId!=='string'||!/^[a-zA-Z0-9_-]{1,60}$/.test(runId))throw Error('BAD_RUN')
    if(!state||typeof state!=='object')throw Error('BAD_STATE')
    let won=false
    switch(g.template??'explore'){
      case 'program':throw Error('USE_STEP')
      case 'flight':case 'expedition':won=state.next===planRegion(g).stops.length;break
      case 'race':case 'islands':{
        if(![1,2].includes(sector))throw Error('BAD_SECTOR')
        const course=makeCourse({...g,sector})
        won=state.won===true&&state.next===course.points.length&&state.lap===course.laps
        break
      }
      case 'survival':won=state.time===0&&Number.isInteger(state.lives)&&state.lives>0&&state.lives<=3;break
      case 'puzzle':won=Array.isArray(state.board)&&state.board.length===9&&Array.from(state.board).every(x=>x===true);break
      case 'explore':won=state.won===true&&(!g.adventure||state.key===true)&&(!g.escort||state.companion===true)
    }
    const events=[]
    const flag=name=>events.push({op:'flag',id:runId+'-'+name,name})
    if(g.adventure&&state.secret===true)flag('secret')
    if(won){flag('cleared');events.push({op:'finish',id:runId+'-finish'})}
    return events
  }
  return {design,completed,policies}
}
