export function check(value,code='INVALID'){
  if(!value)throw Object.assign(new Error(code),{code})
}
export const id=x=>typeof x==='string'&&/^[a-z][a-z0-9_-]{0,39}$/.test(x)&&!Object.hasOwn(Object.prototype,x)
export const text=x=>typeof x==='string'&&x.trim().length>0&&x.length<=300&&!/[<>\x00-\x1f]/.test(x)
export const levels=['easy','normal','hard']
export const has=(s,key)=>s.found.includes(key)||s.completed.includes(key)
export const open=(s,edge)=>edge.needs.every(k=>has(s,k))
export const at=(s,place)=>s.map.areas.find(a=>a.id===place)
export const ready=(s,q)=>q.needs.every(k=>has(s,k))
