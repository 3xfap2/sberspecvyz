import {answer,invite} from './bond.mjs'
import {repairGraph} from './repair.mjs'
import {parse} from '../public/vendor/acorn.mjs'
import {inherit,afterEvent} from './companion.mjs'
import {check,id,text} from './core/common.mjs'
import {express} from './core/actors.mjs'
import {start,apply} from './core/memory.mjs'
import {finishRun} from './core/profile.mjs'
import {challengeKey,normalize,matches,tune,allowed,hash,token} from './contract.mjs'

export function chapter(raw,policies,previous=null,source='host'){
  const design=normalize(raw,policies)
  const s=start(design.map)
  Object.assign(s,{design,source,metrics:{},flags:[],visited:[s.place],ending:null,rewards:[],relationships:{}})
  if(previous){
    const summary=summarize(previous)
    Object.assign(s,{chapter:previous.chapter+1,migrations:previous.migrations??[],past:[...previous.past,summary],profile:previous.profile,
      difficulty:previous.difficulty,inventory:previous.inventory,relationships:summary.relationships,rewards:previous.rewards})
  }
  for(const q of s.map.quests){
    const n=s.npcs[q.id],contact=s.relationships[q.npcId??q.id]
    if(contact){n.name=contact.name;n.trust=contact.trust}
    if(q.speaker)n.name=q.speaker
  }
  inherit(s,previous)
  invite(s)
  if(previous)delete s.profile.activity
  s.parameters=tune(s,policies)
  return s
}
export function summarize(s){
  const relationships=structuredClone(s.relationships)
  for(const q of s.map.quests){
    const {name,trust}=s.npcs[q.id]
    const key=q.npcId??q.id
    relationships[key]={name,trust,lastChapter:s.chapter,
      choice:s.npcs[q.id].choice??relationships[key]?.choice??null,
      helped:s.completed.includes(q.id)||relationships[key]?.helped||false}
  }
  return {chapter:s.chapter,artifactId:s.design.artifactId??null,story:s.map.story,genre:s.design.genre,won:s.won,ending:s.ending,
    ...(s.bond?{bond:{kind:s.bond.kind,status:s.bond.status,discoveries:s.bond.discoveries??0,markers:s.bond.markers??[]}}:{}),
    bonus:s.bonus??null,achievements:(s.achievements??[]).filter(a=>a.chapter===s.chapter),
    decisions:s.decisions,completed:s.completed,found:s.found,visited:s.visited,relationships,
    labels:Object.fromEntries([...s.map.areas,...s.map.items,...s.map.quests].filter(x=>x.label).map(x=>[x.id,x.label])),
    metrics:s.metrics,flags:s.flags,...(s.programState?{score:s.programState.score,outcome:s.programState.ended}:{})}
}
function local(s,prompt){
  const landscape=/космо|звезд|звёзд/i.test(prompt)?'лунной станции':/вод|мор/i.test(prompt)?'морском острове':'площади воздушных шаров'
  return {genre:'explore',map:{seed:(s.map.seed+1)>>>0,difficulty:s.difficulty,
    story:'Новое приключение на '+landscape+'. Найди фонарик и вернись к другу.',
    start:'camp',goal:'camp',areas:[{id:'camp',label:'Лагерь',seconds:25},{id:'path',label:'Тропа',seconds:30}],
    items:[{id:'light',label:'фонарик',area:'path'}],
    quests:[{id:'beacon',label:'вернуть свет',area:'camp',npcId:s.map.quests[0]?.npcId??s.map.quests[0]?.id??'guide',needs:['light']}],
    edges:[{a:'camp',b:'path',needs:[]}]}}
}
export async function continueWorld(s,c,options,key){
  check(!s||s.won||s.design.win===null,'NOT_READY')
  check(text(c.prompt))
  const {generator,timeoutMs=15000,policies}=options
  if(!generator){
    check(options.demo===true,'GENERATOR_UNAVAILABLE')
    return chapter(local(s??{map:{seed:0,quests:[]},difficulty:'normal'},c.prompt),policies,s,'demo')
  }
  const controller=new AbortController()
  let timer,result
  try{
    const context=structuredClone({prompt:c.prompt,history:s?[...s.past,summarize(s)]:[],inventory:s?.inventory??[],
      camp:s?.camp,difficulty:s?.difficulty??'normal',style:s?.profile.playStyle,activity:s?.profile.recentAttempts??[],previousArtifact:s?.design.artifactId})
    result=await Promise.race([Promise.resolve().then(()=>generator(context,{signal:controller.signal,idempotencyKey:key})),
      new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(Error())},timeoutMs)})])
  }catch{check(false,'GENERATOR_UNAVAILABLE')}finally{clearTimeout(timer)}
  try{
    check(token(result?.artifactId)&&result.artifactId!==s?.design.artifactId&&!s?.past.some(h=>h.artifactId===result.artifactId))
    check(Buffer.byteLength(JSON.stringify(result))<=131072)
    if(options.autoRepair===true&&!result.gameSpec){
      const report=repairGraph(result,policies)
      check(report.status!=='blocked','GENERATOR_INVALID')
      const next=chapter(report.design,policies,s,'generator')
      next.repair={status:report.status,changes:report.changes}
      return next
    }
    return chapter(result,policies,s,'generator')
  }catch{check(false,'GENERATOR_INVALID')}
}
export function edit(s,raw,policies){
  const next=normalize(raw,policies)
  check(challengeKey(s.design)===challengeKey(next),'MIGRATION_REQUIRED')
  // Only allow declared cosmetic changes within opaque GameSpec by default.
  const strip=spec=>{
    if(!spec)return null
    const copy=structuredClone(spec)
    delete copy.coverId;delete copy.appearance;delete copy.hero;delete copy.title;delete copy.story
    if(copy.world&&typeof copy.world==='object'){delete copy.world.time;delete copy.world.lighting}
    return copy
  }
  check(hash(strip(s.design.gameSpec))===hash(strip(next.gameSpec)),'MIGRATION_REQUIRED')
  s.design=next;s.map=structuredClone(next.map)
  for(const q of next.map.quests)if(q.speaker)s.npcs[q.id].name=q.speaker
  s.line=''
}
const fields={bond:['choice'],talk:['quest'],choose:['quest','choice'],tick:['seconds'],collect:['item'],move:['to'],
  sample:['segment','seconds','errors','falls','cleared'],decide:['accept'],metric:['name','value'],flag:['name'],finish:[]}
export async function event(s,e,policies){
  check(!s.won,'FINISHED')
  if(s.programState)check(['sample','decide','talk','choose','tick','bond'].includes(e.op),'FORBIDDEN')
  check(typeof e.op==='string'&&Object.hasOwn(fields,e.op),'INVALID_EVENT')
  allowed(e,['id','op',...fields[e.op]])
  if(e.op==='bond')return answer(s,e)
  if(e.op==='metric'||e.op==='flag'){
    check(id(e.name),'INVALID_EVENT')
    if(e.op==='flag'){
      check(s.flags.length<128)
      if(!s.flags.includes(e.name))s.flags.push(e.name)
    }else{
      check(Number.isFinite(e.value)&&Math.abs(e.value)<=1e12&&(Object.hasOwn(s.metrics,e.name)||Object.keys(s.metrics).length<128),'INVALID_EVENT')
      s.metrics[e.name]=e.value
    }
  }else if(e.op==='finish'){
    const d=s.design
    check(d.win!==null,'OPEN_WORLD')
    const required=x=>!x.optional&&!x.secret
    check(d.map.items.filter(required).every(x=>s.found.includes(x.id))&&
      d.map.quests.filter(required).every(x=>s.completed.includes(x.id))&&matches(s,d.win),'NOT_READY')
    const ending=d.endings.find(x=>matches(s,x.when))
    s.ending=ending?{id:ending.id,label:ending.label}:{id:'default',label:'Победа!'}
    s.won=true;s.line=s.ending.label;finishRun(s)
  }else{
    const old=s.completed.length
    const greeting=e.op==='talk'&&s.npcs[e.quest]?.state==='waiting'
    await apply(s,e)
    if(greeting){
      const quest=s.map.quests.find(q=>q.id===e.quest)
      const memory=s.relationships[quest.npcId??quest.id]
      if(memory?.trust||memory?.choice||memory?.helped){
        const recall=memory.choice==='explore'?'Помнишь, как ты предложил поискать тайную тропу?':
          memory.choice==='help'||memory.helped?'Спасибо, что помог мне в прошлый раз!':'Рада снова тебя видеть!'
        s.line=s.npcs[e.quest].name+': '+recall+' '+s.line
      }
    }
    if(greeting&&s.camp?.landmarks?.length)s.line=s.camp.greeting+' '+s.line
    if(e.op==='choose')s.line=e.choice==='help'?'Спасибо за помощь! Я запомню твой выбор.':'Давай искать тайные тропы вместе!'
    if(s.completed.length>old){
      const quest=s.completed.at(-1),key=s.chapter+':'+quest
      check(!s.rewards.some(x=>x.key===key),'DUPLICATE_REWARD')
      s.rewards.push({key,quest,chapter:s.chapter,reward:s.npcs[quest].reward})
    }
    if(!s.visited.includes(s.place))s.visited.push(s.place)
    if(e.op==='sample'&&s.offer)s.offer.parameters=tune(s,policies)
    if(e.op==='decide'&&e.accept){
      if(s.settings.segment){
        s.segmentSettings??={}
        s.segmentSettings[s.settings.segment]=s.settings
      }else s.parameters=s.settings.parameters
    }
  }
  afterEvent(s,e)
}

// Explicit draft migration. Keep the chapter and reward keys, discard incompatible physics.
export function migrate(old,design,policies){
  check(old.design.gameSpec&&design.gameSpec&&old.npcs.guide,'INVALID_SOURCE')
  check(hash(old.design.gameSpec)!==hash(design.gameSpec),'INVALID_SOURCE')
  const s=chapter(design,policies)
  const summary=summarize(old)
  for(const field of ['chapter','past','profile','difficulty','inventory','decisions','rewards','completed'])
    s[field]=old[field]
  s.achievements=old.achievements??[]
  if(old.bonus)s.bonus=old.bonus
  if(old.bond&&design.gameSpec.template==='program')s.bond=structuredClone(old.bond)
  const before=old.design.gameSpec.program?.code,after=design.gameSpec.program?.code
  const syntax=code=>JSON.stringify(parse(code,{ecmaVersion:2020}),
    (key,value)=>['start','end','raw'].includes(key)?undefined:value)
  s.remixed=!!(before&&after&&syntax(before)!==syntax(after))
  delete s.profile.activity
  s.relationships=summary.relationships
  for(const field of ['trust','choice','state'])s.npcs.guide[field]=old.npcs.guide[field]
  express(s)
  s.migrations=[...(old.migrations??[]),{chapter:old.chapter,from:hash(old.design.gameSpec),
    to:hash(design.gameSpec),won:old.won,ending:old.ending,score:old.programState?.score??null}].slice(-32)
  s.parameters=tune(s,policies)
  return s
}
