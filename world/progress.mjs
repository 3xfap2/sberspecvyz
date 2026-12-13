import {check} from './core/common.mjs'
import {allowed,object} from './contract.mjs'
import {playableLevel} from '../public/level.mjs'
import {makeCourse} from '../public/course.mjs'
import {planRegion} from '../public/expedition.mjs'
import {meteorGame} from '../public/challenge.mjs'
// Private resumable hints only. These values never certify a win or issue a reward.
export function saveProgress(state,p){
  const game=state.design.gameSpec
  const valid=x=>check(x,'INVALID_PROGRESS')
  valid(game&&object(p)&&!state.won)
  const number=(x,max)=>Number.isInteger(x)&&x>=0&&x<=max
  const prev=state.resume
  switch(game.template??'explore'){
    case 'explore':{
      allowed(p,['found','key','secret','companion','elapsed'])
      const ids=playableLevel(game).items.map(x=>x.id)
      valid(Array.isArray(p.found)&&new Set(p.found).size===p.found.length&&p.found.every(i=>ids.includes(i)))
      for(const field of ['key','secret','companion'])valid(p[field]===undefined||typeof p[field]==='boolean')
      valid(!p.key||(game.adventure&&p.found.length===ids.length))
      valid(!p.secret||game.adventure)
      valid(!p.companion||(game.escort&&p.found.length===ids.length))
      valid(p.elapsed===undefined||number(p.elapsed,86400))
      if(prev)valid(prev.found.every(i=>p.found.includes(i))&&['key','secret','companion'].every(k=>!prev[k]||p[k]))
      break
    }
    case 'race':case 'islands':{
      allowed(p,['sector','lap','next'])
      valid(p.sector===1||(game.template==='race'&&p.sector===2))
      const course=makeCourse({...game,sector:p.sector})
      valid(number(p.lap,course.laps)&&p.lap>=1&&number(p.next,course.points.length-1)&&p.next>=1)
      break
    }
    case 'flight':case 'expedition':
      allowed(p,['next']);valid(number(p.next,planRegion(game).stops.length-1));break
    case 'survival':
      allowed(p,['time','lives'])
      valid(Number.isFinite(p.time)&&p.time>0&&p.time<=meteorGame(game).time&&number(p.lives,3)&&p.lives>0);break
    case 'puzzle':
      allowed(p,['board','moves'])
      valid(Array.isArray(p.board)&&p.board.length===9&&p.board.every(b=>typeof b==='boolean')&&number(p.moves,1000000));break
    default:valid(false)
  }
  state.resume=structuredClone(p)
}
