const names={ring:'кольцо',crystal:'кристалл',pizza:'пиццу',coin:'монетку',star:'звезду',goal:'финиш',tree:'дерево'}

function badge(s,id,label){
  s.achievements??=[]
  if(!s.achievements.some(a=>a.id===id))s.achievements.push({id,label,chapter:s.chapter})
}

export function inherit(s,previous){
  s.achievements=previous?.achievements??[]
  const last=previous?.decisions.at(-1)
  if(!last)return
  if(last.choice==='help'){
    s.bonus={kind:'helper',label:'Поддержка друга',description:'Подсказки появятся раньше.'}
  }else if(last.choice==='explore'){
    s.bonus={kind:'scout',label:'Тайная тропа',description:'Исследуй два разных места за одну попытку.',done:false}
  }
}

export function hint(s,level,segment=null){
  const p=s.programState
  if(s.won||p?.ended)return
  const mode=s.profile.pattern?.style==='practice'?'step-by-step':s.profile.playStyle?.hintMode??'standard'
  const focus=p?.objects.find(o=>o.id===p.focus&&o.visible)
  const target=focus&&Object.hasOwn(names,focus.model)?names[focus.model]:'отметку цели'
  const type=s.design.gameSpec?.template??s.design.genre
  const tips={
    race:['Сбавь скорость перед поворотом.','Сначала выровняй машину, потом ускоряйся.'],
    islands:['Подойди к краю островка.','Повернись к следующей площадке и прыгни с разбега.'],
    survival:['Оставь рядом свободное место.','Посмотри, куда падают препятствия, и отойди в сторону.'],
    puzzle:['Нажатие меняет и соседние клетки.','Попробуй нажать клетку под тёмной клеткой верхнего ряда.'],
    flight:['Найди следующее кольцо.','Выровняй самолёт перед кольцом и плавно поверни.'],
    expedition:['Осмотрись и найди следующий маяк.','Двигайся к маяку небольшими шагами.']
  }
  let choices=Object.hasOwn(tips,type)?tips[type]:['Осмотрись и вспомни задание.','Попробуй другой путь к цели.']
  if(focus){
    const distance=Math.hypot(focus.x-p.player.x,focus.z-p.player.z)
    choices=['Найди '+target+'.',distance>2?'До цели ещё немного. Подойди ближе.':'Ты рядом с целью. Проверь, что нужно сделать по заданию.']
  }
  const text=level===1?choices[0]:mode==='quick'?choices[1]:choices.join(' ')
  s.guidance={level,segment,mode,text:(mode==='companion'||s.bonus?.kind==='helper'?'Давай вместе! ':'')+text}
}

export function afterEvent(s,e){
  if(e.op==='sample'){
    const segment=e.segment??null
    const recent=s.samples.filter(x=>(x.segment??null)===segment&&x.area===s.place).slice(-3)
    const last=recent.at(-1)
    if(last.cleared){s.guidance=null;return}
    const cost=recent.reduce((n,x)=>n+(x.cleared?0:1+x.falls*2+x.errors+Number(x.ratio>1.3)),0)
    if(cost>=3||s.bonus?.kind==='helper')hint(s,cost>=7?2:1,segment)
  }
  if(e.op==='move'){
    s.guidance=null
    if(s.map.areas.some(a=>a.id===s.place&&a.secret))badge(s,'secret','Скрытая тропа')
    scout(s,s.visited.length)
  }
  if(e.op==='finish')s.guidance=null
  if(e.op==='finish'&&s.design.endings.length>1&&s.ending?.id===s.design.endings[0].id)
    badge(s,'ending','Особая концовка')
}

function scout(s,count){
  if(s.bonus?.kind==='scout'&&!s.bonus.done&&count>=2){
    s.bonus.done=true
    badge(s,'scout','Искатель открытий')
  }
}

// Only fresh interpreter steps count. Cold replay never contributes twice.
export function track(s,game,steps){
  if(!s.profile)return
  const a=s.trail??={seen:[],actions:0,moving:0,lastProgress:0,focus:null,score:0}
  const {x,z,action,dx,dz,t}=game.state
  if(action&&!a.pressed)a.actions++
  a.pressed=!!action
  if(dx||dz)a.moving++
  let progress=false
  if(game.focus?.visible){
    const d=Math.hypot(game.focus.x-x,game.focus.z-z)
    if(a.focus!==game.focus.id||a.best===undefined||d<a.best-.75){
      a.best=d
      progress=true
    }
  }
  if(steps%4===0||game.ended){
    for(const o of game.objects.values()){
      if(!o.visible||Math.hypot(x-o.x,z-o.z)>1.2||a.seen.includes(o.id))continue
      a.seen.push(o.id)
      if(s.bond?.kind==='atlas'&&['offered','active'].includes(s.bond.status)){
        a.markers??=[]
        if(a.markers.length<12)a.markers.push({x:+o.x.toFixed(2),z:+o.z.toFixed(2),label:'Находка '+(a.markers.length+1)})
      }
      progress=true
    }
  }
  if(progress||game.score!==a.score||(game.focus?.id??null)!==a.focus){
    a.lastProgress=t
    a.focus=game.focus?.id??null
    a.score=game.score
    s.guidance=null
  }
}

export function afterPlay(s){
  if(!s.profile)return
  const a=s.trail,p=s.programState
  if(!a)return
  scout(s,a.seen.length)
  const delay=Math.max(2,(s.profile.pattern?.style==='practice'?0.75:1)*(s.parameters?.hintDelay??8)*(s.bonus?.kind==='helper' ? 0.6 : 1)*(s.bond?.status==='active'&&s.bond.kind==='lantern' ? 0.7 : 1))
  const idle=p.player.t-a.lastProgress
  if(p.ended)s.guidance=null
  else if(idle>=delay)hint(s,idle>=delay*2?2:1)
  const summary={chapter:s.chapter,objects:a.seen.length,actions:a.actions,
    activePercent:Math.round(100*a.moving/p.steps),seconds:Math.round(p.player.t),outcome:p.ended||'playing'}
  s.profile.activity=summary
  const recent=s.profile.recentAttempts??[]
  const attempts=[...recent,summary].slice(-8)
  const wins=attempts.filter(x=>x.outcome==='win').length
  const losses=attempts.filter(x=>x.outcome==='lose').length
  s.profile.pattern={wins,losses,style:losses>=2&&losses>wins?'practice':
    a.seen.length>=3?'discover':summary.activePercent>=75?'moving':'mixed'}
  if(!p.ended)return
  s.profile.recentAttempts=[...(s.profile.recentAttempts??[]),summary].slice(-8)
  if(!s.won)return
  if(s.remixed)badge(s,'remix','Новая версия пройдена')
  const route=new Set(s.design.gameSpec.program.test.map(x=>x.to))
  if(a.seen.some(id=>!route.has(id)))badge(s,'detour','За пределами маршрута')
}
