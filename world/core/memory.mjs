import {coordinate} from './behavior.mjs'
import {observe} from './style.mjs'
import {initialize,learn} from './profile.mjs'
import {initActors,tick,express,choose} from './actors.mjs'
import {check,id,open} from './common.mjs'
import {cast,react,talk} from './npc.mjs'
import {decide,record} from './difficulty.mjs'
import {validate} from './validation.mjs'
export function start(map){
  const report=validate(map)
  check(report.status==='passed','INVALID_MAP')
  const s={chapter:1,checkpoint:null,map:structuredClone(map),difficulty:map.difficulty,place:map.start,
    npcs:cast(map),completed:[],inventory:[],found:[],past:[],events:[],won:false,
    samples:[],settings:null,hotspot:null,offer:null,line:''}
  initialize(s);initActors(s);coordinate(s);express(s);observe(s,{});return s
}
export async function apply(s,c){
  check(c&&typeof c==='object')
  check(!s.won||c.op==='decide','FINISHED')
  initialize(s);initActors(s)
  s.line=''
  switch(c.op){
    case 'move':
      check(s.map.edges.some(e=>open(s,e)&&((e.a===s.place&&e.b===c.to)||(e.b===s.place&&e.a===c.to))),'LOCKED')
      s.place=c.to;break
    case 'collect':
      check(s.map.items.some(i=>i.id===c.item&&i.area===s.place)&&!s.found.includes(c.item),'UNAVAILABLE')
      s.found.push(c.item);break
    case 'talk':check(id(c.quest));talk(s,c.quest);break
    case 'tick':tick(s,c.seconds);break
    case 'choose':choose(s,c);break
    case 'sample':record(s,c);learn(s);break
    case 'decide':decide(s,c.accept);break
    default:check(false,'UNKNOWN_OP')
  }
  coordinate(s);react(s);coordinate(s);express(s);observe(s,c)
  s.events.push({op:c.op,place:s.place,ref:c.op==='collect'?c.item:c.op==='talk'?c.quest:null})
  s.events=s.events.slice(-64)
  return s
}
