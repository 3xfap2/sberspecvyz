import {stepToward} from './behavior.mjs'
import {check,open,id} from './common.mjs'
export function initActors(s){
  s.clock??=0
  s.decisions??=[]
  for(const q of s.map.quests){
    const n=s.npcs[q.id]
    if(n.position)continue
    const neighbors=s.map.edges.filter(e=>[e.a,e.b].includes(q.area)).map(e=>e.a===q.area?e.b:e.a)
    const stop=neighbors.length?neighbors[(s.map.seed+q.id.length)%neighbors.length]:q.area
    Object.assign(n,{position:q.area,mood:'calm',schedule:[q.area,stop,q.area],choice:null})
  }
}
export function tick(s,seconds){
  check(Number.isInteger(seconds)&&seconds>0&&seconds<=120)
  const end=s.clock+seconds
  for(let t=Math.floor(s.clock/10)+1;t<=Math.floor(end/10);t++){
    for(const q of s.map.quests){
      const n=s.npcs[q.id]
      const target=n.state==='ready'||n.state==='done'?q.area:n.goal?.type==='guide'?n.goal.area:n.schedule[t%3]
      if(target!==n.position)n.position=stepToward(s,n.position,target)
    }
  }
  s.clock=end
}
export function express(s){
  for(const n of Object.values(s.npcs)){
    n.mood=n.state==='done'?'happy':n.state==='ready'?'excited':s.offer?.area===s.place?'concerned':n.choice==='explore'?'curious':n.choice==='help'?'grateful':'calm'
    n.options=!(s.campaign&&s.chapter===3)&&n.state!=='waiting'&&n.state!=='done'&&!n.choice&&n.position===s.place?
      [{id:'help',label:'Помогу тебе с переправой'},{id:'explore',label:'Поищем тайную тропу'}]:[]
  }
}
export function choose(s,c){
  check(id(c.quest)&&['help','explore'].includes(c.choice))
  const n=s.npcs[c.quest]
  check(n&&n.position===s.place,'OUT_OF_RANGE')
  check(!(s.campaign&&s.chapter===3)&&n.state!=='waiting'&&n.state!=='done'&&!n.choice,'CHOICE_CLOSED')
  n.choice=c.choice
  s.decisions.push({chapter:s.chapter,quest:c.quest,choice:c.choice,name:n.name})
  if(s.campaign){
    if(c.choice==='help')n.trust++
    s.line=n.name+(c.choice==='help'?': В следующей главе построим мост!':': В следующей главе поищем жемчужину в пещере!')
    return
  }
  if(c.choice==='help'){
    n.trust++
    s.line=n.name+': Спасибо! В следующем путешествии мы вместе построим мост.'
  }else s.line=n.name+': Тогда в следующий раз заглянем за водопад!'
}
export function branch(s,map,quest){
  const decision=s.decisions.filter(d=>d.chapter===s.chapter).at(-1)
  if(!decision)return null
  const help=decision.choice==='help',stop=help?'bridge':'cave'
  map.areas.push({id:stop,seconds:25})
  map.edges[0].b=stop
  map.edges.push({a:stop,b:'trail',needs:[]})
  if(help){
    map.edges.push({a:'trail',b:'gate',needs:[quest.id]})
    map.story+=' '+decision.name+': Вот и наш мост!'
  }else{
    map.items.push({id:'pearl'+(s.chapter+1),area:stop})
    quest.needs.push(map.items.at(-1).id)
    map.story+=' За водопадом есть пещера. Найди там жемчужину.'
  }
  return decision
}
