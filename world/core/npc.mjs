import {check,ready} from './common.mjs'
const roles=[
  ['Мира','следопыт','любопытная','Смотри, здесь следы!'],
  ['Тим','мастер','заботливый','Давай разберёмся вместе.'],
  ['Луна','хранительница','смелая','Я подожду у ворот.']
]
export function cast(map){
  const story=[...map.story].reduce((n,c)=>n+c.codePointAt(0),map.seed)
  return Object.fromEntries(map.quests.map((q,i)=>{
    const [name,role,trait,greeting]=roles[(story+i)%roles.length]
    return [q.id,{name,role,trait,greeting,state:'waiting',trust:0,reward:'badge-'+q.id}]
  }))
}
export function generateQuest(area,item,previous=[]){
  return {id:'help-'+item.slice(0,30),area,needs:[item,...previous]}
}
export function react(s){
  for(const q of s.map.quests){
    const npc=s.npcs[q.id]
    if(npc.state==='active'&&ready(s,q)){
      npc.state='ready';s.line=npc.name+' ждёт тебя. Место встречи: '+(s.map.areas.find(a=>a.id===npc.position)?.label??'отметка на карте')+'.'
    }
    if(npc.state==='active'&&s.offer?.area===s.place)s.line=npc.name+' предлагает остановиться и посмотреть подсказку.'
  }
}
function names(s,keys){
  if(!s.campaign)return keys.map(k=>s.map.items.find(i=>i.id===k)?.label??s.map.quests.find(q=>q.id===k)?.label??(s.npcs[k]?'помощь друга':'предмет на карте')).join(', ')
  const labels={lens:'линза',sand:'песок',chart:'карта',gear:'шестерёнка',ray:'луч',gem:'кристалл'}
  return keys.map(k=>labels[k]??(k.startsWith('pearl')?'жемчужина':'помощь Миры')).join(', ')
}
export function talk(s,key){
  const q=s.map.quests.find(x=>x.id===key)
  check(q&&s.npcs[key].position===s.place,'OUT_OF_RANGE')
  const n=s.npcs[key]
  if(n.state==='done'){s.line=n.name+' помнит твою помощь. Спасибо!';return}
  if(n.state==='waiting'){
    n.state='active'
    s.line=n.greeting+' '+s.map.story+' '+(ready(s,q)?'Всё готово! Поговори со мной ещё раз.':'Нужно найти: '+names(s,q.needs))
  }else if(n.state==='ready'){
    n.state='done';n.trust++;s.completed.push(key);s.inventory.push(n.reward)
    s.line=n.name+' вручает тебе значок за помощь!'
  }else s.line='Ещё нужно: '+names(s,q.needs.filter(k=>!s.found.includes(k)&&!s.completed.includes(k)))
}
