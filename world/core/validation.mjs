import {id,text,levels} from './common.mjs'
const bounded=a=>Array.isArray(a)&&a.length<=64
export function validate(m){
  const issues=[]
  const issue=(code,target,fix)=>issues.push({code,target,fix})
  const result=()=>({status:issues.length?'blocked':'passed',issues})
  if(!m||!text(m.story)||!levels.includes(m.difficulty)||!bounded(m.areas)||!bounded(m.edges)||!bounded(m.quests)||!bounded(m.items)||
    !Number.isInteger(m.seed)||m.seed<0||m.seed>4294967295){
    issue('FORMAT','map','Проверь поля карты, seed и размеры списков.')
    return result()
  }
  const names=new Set()
  for(const entry of [...m.areas,...m.items,...m.quests]){
    if(!id(entry?.id)||names.has(entry.id))issue('ID','map','Задай разные корректные идентификаторы.')
    else names.add(entry.id)
  }
  if(issues.length)return result()
  const areas=new Set(m.areas.map(a=>a.id))
  const keys=new Set([...m.items,...m.quests].map(a=>a.id))
  const deps=(a,target)=>{
    if(!bounded(a)||new Set(a).size!==a.length||a.some(k=>!keys.has(k)))
      issue('DEPENDENCY',target,'Удали повтор или укажи существующий предмет либо задание.')
  }
  for(const a of m.areas)if(!Number.isInteger(a.seconds)||a.seconds<1||a.seconds>3600)
    issue('TIME',a.id,'Укажи ожидаемое время участка в секундах.')
  for(const p of [m.start,m.goal])if(!areas.has(p))issue('POINT','map','Проверь старт и финиш.')
  for(const o of [...m.items,...m.quests])if(!areas.has(o.area))issue('PLACEMENT',o.id,'Перенеси объект в существующую зону.')
  for(const [i,e] of m.edges.entries()){
    if(!areas.has(e?.a)||!areas.has(e?.b)||e.a===e.b)issue('EDGE',i,'Укажи две разные зоны.')
    else deps(e.needs,i)
  }
  for(const q of m.quests)deps(q.needs,q.id)
  if(issues.length)return result()
  const pending=new Map(m.quests.map(q=>[q.id,q]))
  const stack=new Set(),done=new Set()
  function visit(k){
    if(stack.has(k)){issue('CYCLE',k,'Разорви циклическую зависимость заданий.');return}
    if(done.has(k)||!pending.has(k))return
    stack.add(k)
    for(const n of pending.get(k).needs)visit(n)
    stack.delete(k);done.add(k)
  }
  for(const k of pending.keys())visit(k)
  // Reversible travel and permanent keys make this fixed point exact.
  const seen=new Set([m.start]),obtained=new Set(),order=[]
  let before
  do{
    before=seen.size+obtained.size
    for(const e of m.edges)if(e.needs.every(k=>obtained.has(k))&&(seen.has(e.a)||seen.has(e.b))){
      seen.add(e.a);seen.add(e.b)
    }
    for(const i of m.items)if(seen.has(i.area))obtained.add(i.id)
    for(const q of m.quests)if(!obtained.has(q.id)&&seen.has(q.area)&&q.needs.every(k=>obtained.has(k))){
      obtained.add(q.id);order.push(q.id)
    }
  }while(before!==seen.size+obtained.size)
  for(const a of areas)if(!seen.has(a))issue(a===m.goal?'GOAL':'AREA',a,'Добавь доступный переход или перенеси ключ перед воротами.')
  for(const i of m.items)if(!obtained.has(i.id))issue('ITEM',i.id,'Перемести предмет в доступную зону.')
  for(const q of m.quests)if(!obtained.has(q.id))issue('QUEST',q.id,'Проверь доступ к персонажу и условия сдачи.')
  for(const e of m.edges)if(seen.has(e.a)!==seen.has(e.b))issue('LOCK',[e.a,e.b],'Открой проход раньше. Не хватает '+e.needs.filter(k=>!obtained.has(k)).join(', '))
  return {...result(),order,reachable:[...seen]}
}
