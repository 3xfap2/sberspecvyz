import {createHash} from 'node:crypto'
import {check,id,text} from './core/common.mjs'
import {validate} from './core/validation.mjs'
export const object=x=>!!x&&typeof x==='object'&&!Array.isArray(x)
export const token=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,96}$/.test(x)
export const allowed=(x,fields)=>check(object(x)&&Object.keys(x).every(k=>fields.includes(k)))
export const hash=value=>createHash('sha256').update(JSON.stringify(value,(_,v)=>
  object(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v)).digest('hex')
export const genres={
  explore:['hintRange',[1.3,1,.8]],race:['opponentSpeed',[.85,1,1.12]],
  parkour:['platformGap',[.82,1,1.1]],survival:['spawnRate',[.75,1,1.2]],
  simulator:['productionRate',[1.2,1,.9]],competition:['opponentSkill',[.8,1,1.1]],
  sandbox:['resourceRate',[1.25,1,.95]],custom:['hintRange',[1.25,1,.9]]
}
export function tune(s,policies){
  const level=s.offer?.difficulty??s.difficulty
  const i=['easy','normal','hard'].indexOf(level)
  const g=s.design.genre
  const [key,values]=genres[g]??genres.custom
  const result=Object.hasOwn(policies,g)?policies[g](level,structuredClone(s.profile)):{[key]:values[i]}
  check(object(result)&&Object.keys(result).length>0&&Object.entries(result).every(([k,v])=>/^[a-z][a-zA-Z0-9]{0,40}$/.test(k)&&Number.isFinite(v)&&v>0&&v<=10),'INVALID_POLICY')
  return result
}
function condition(c,map,depth=0){
  check(depth<=4&&object(c),'INVALID_RULE')
  const bad='INVALID_RULE'
  if(c.all||c.any){
    const group=c.all??c.any
    check(Object.keys(c).length===1&&Array.isArray(group)&&group.length>=1&&group.length<=12,bad)
    for(const child of group)condition(child,map,depth+1)
  }else if(c.metric){
    allowed(c,['metric','cmp','value'])
    check(id(c.metric)&&['gte','lte','eq'].includes(c.cmp)&&Number.isFinite(c.value),bad)
  }else{
    const [k]=Object.keys(c)
    check(Object.keys(c).length===1,bad)
    const category={item:'items',quest:'quests',at:'areas',visited:'areas'}
    if(k==='custom')check(id(c.custom),bad)
    else check(Object.hasOwn(category,k)&&map[category[k]].some(o=>o.id===c[k]),bad)
  }
}
// Check conjunctions without expanding a potentially exponential all/any tree.
function consistent(rule){
  const bounds=new Map(),places=new Set()
  function visit(c){
    if(c.all){c.all.forEach(visit);return}
    if(c.any){check(c.any.some(r=>{try{consistent(r);return true}catch{return false}}),'INVALID_RULE');return}
    if(c.at){places.add(c.at);check(places.size<=1,'INVALID_RULE')}
    if(!c.metric)return
    let [lo,hi]=bounds.get(c.metric)??[-Infinity,Infinity]
    if(c.cmp!=='lte')lo=Math.max(lo,c.value)
    if(c.cmp!=='gte')hi=Math.min(hi,c.value)
    check(lo<=hi,'INVALID_RULE')
    bounds.set(c.metric,[lo,hi])
  }
  visit(rule)
}
export function matches(s,c){
  if(c.any)return c.any.some(r=>matches(s,r))
  if(c.all)return c.all.every(r=>matches(s,r))
  if(c.metric){
    const v=s.metrics[c.metric]
    return Number.isFinite(v)&&(c.cmp==='gte'?v>=c.value:c.cmp==='lte'?v<=c.value:v===c.value)
  }
  if(c.custom)return s.flags.includes(c.custom)
  if(c.item)return s.found.includes(c.item)
  if(c.quest)return s.completed.includes(c.quest)
  if(c.visited)return s.visited.includes(c.visited)
  return s.place===c.at
}
export function normalize(raw,policies={}){
  allowed(raw,['genre','map','win','endings','gameSpec','artifactId','appearance'])
  const d=structuredClone(raw)
  d.genre??='explore'
  check(id(d.genre)&&(Object.hasOwn(genres,d.genre)||Object.hasOwn(policies,d.genre)),'INVALID_GENRE')
  if(d.gameSpec!==undefined)check(object(d.gameSpec),'INVALID_SPEC')
  if(d.artifactId!==undefined)check(token(d.artifactId),'INVALID_SPEC')
  if(d.appearance!==undefined)check(object(d.appearance),'INVALID_SPEC')
  const m=d.map
  check(object(m),'INVALID_MAP')
  if(!Object.hasOwn(m,'goal')&&(d.genre==='sandbox'||d.win))m.goal=m.start
  check(validate(m).status==='passed','INVALID_MAP')
  const members=[...m.items,...m.quests,...m.areas]
  for(const entry of members){
    for(const field of ['optional','secret'])if(field in entry)check(typeof entry[field]==='boolean','INVALID_MAP')
    for(const field of ['label','speaker'])if(field in entry)
      check(text(entry[field])&&entry[field].length<=64&&entry[field]!==entry.id&&!/[_{}]/.test(entry[field]),'INVALID_LABEL')
    if('npcId' in entry)check(id(entry.npcId),'INVALID_MAP')
  }
  const actors=m.quests.map(q=>q.npcId??q.id)
  check(new Set(actors).size===actors.length,'INVALID_MAP')
  // An optional object must never be the only way through a mandatory route.
  const optional=new Set(members.filter(o=>o.optional||o.secret).map(o=>o.id))
  const reduced={...m,areas:m.areas.filter(a=>!optional.has(a.id)),items:m.items.filter(a=>!optional.has(a.id)),
    quests:m.quests.filter(a=>!optional.has(a.id)),edges:m.edges.filter(e=>![e.a,e.b,...e.needs].some(k=>optional.has(k)))}
  check(validate(reduced).status==='passed','OPTIONAL_REQUIRED')
  if(!['explore','sandbox'].includes(d.genre))check(Object.hasOwn(d,'win'),'INVALID_RULE')
  if(!Object.hasOwn(d,'win'))d.win=d.genre==='sandbox'?null:{at:m.goal}
  if(d.win===null)check(d.genre==='sandbox','INVALID_RULE')
  else {condition(d.win,reduced);consistent(d.win)}
  d.endings??=[]
  check(Array.isArray(d.endings)&&(d.win!==null||!d.endings.length)&&d.endings.length<=12&&new Set(d.endings.map(e=>e?.id)).size===d.endings.length,'INVALID_RULE')
  for(const e of d.endings){
    check(id(e?.id)&&text(e.label)&&e.label!==e.id,'INVALID_RULE')
    condition(e.when,m);consistent({all:[d.win??{at:m.start},e.when]})
  }
  return d
}
export function challengeKey(d){
  const {appearance,gameSpec,artifactId,...logic}=structuredClone(d)
  delete logic.map.story
  for(const x of [...logic.map.items,...logic.map.quests,...logic.map.areas,...logic.endings]){
    delete x.label;delete x.speaker
  }
  return hash(logic)
}
