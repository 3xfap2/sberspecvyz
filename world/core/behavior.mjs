import {has,open} from './common.mjs'
export function coordinate(s){
  s.messages??=[]
  for(const q of s.map.quests){
    const n=s.npcs[q.id]
    n.inbox??=[]
    if(n.state!=='done')continue
    for(const follower of s.map.quests){
      if(!follower.needs.includes(q.id))continue
      const other=s.npcs[follower.id]
      other.inbox??=[]
      if(other.inbox.includes(q.id))continue
      other.inbox.push(q.id)
      s.messages.push({from:q.id,to:follower.id,time:s.clock,text:n.name+' сообщает: задание выполнено. '+other.name+', твоя очередь!'})
      if(other.state==='waiting')other.state='active'
    }
  }
  for(const q of s.map.quests){
    const n=s.npcs[q.id],missing=q.needs.filter(k=>!has(s,k))
    const target=s.map.items.find(i=>missing.includes(i.id))
    n.goal=n.state==='done'?{type:'rest',area:q.area}:n.state==='ready'||!missing.length?{type:'meet',area:q.area}:
      n.state==='active'&&target?{type:'guide',area:target.area,item:target.id}:{type:'patrol',area:n.schedule[1]}
  }
}
// Find the next open edge, including routes longer than a single schedule hop.
export function stepToward(s,origin,goal){
  const queue=[origin],first=new Map([[origin,origin]])
  for(const at of queue){
    if(at===goal)return first.get(at)
    for(const e of s.map.edges){
      const other=e.a===at?e.b:e.b===at?e.a:null
      if(!other||first.has(other)||!open(s,e))continue
      queue.push(other);first.set(other,at===origin?other:first.get(at))
    }
  }
  return origin
}
