import {check} from './core/common.mjs'

const lessons={
  explore:['Осмотрись вокруг и найди предметы из задания.','Если путь закрыт, вернись к последнему знакомому месту.'],
  race:['Следуй по трассе от отметки к отметке.','Перед поворотом сбавь скорость, а после него снова разгоняйся.'],
  islands:['Перепрыгивай с площадки на площадку.','Сначала повернись к следующей площадке. Подойди к краю и прыгни.'],
  survival:['Уклоняйся от препятствий до конца таймера.','Оставь место для отхода и двигайся туда, где свободно.'],
  puzzle:['Зажги все клетки. При нажатии меняются и соседние.','Посмотри на верхний ряд. Нажми под тёмной клеткой и проверь результат.'],
  flight:['Проведи самолёт через кольца по порядку.','Сначала выровняй самолёт, затем направь его в середину кольца.'],
  expedition:['Ищи маяки и зажигай их по пути.','Приблизься к следующему маяку и проверь, загорелся ли он.']
}

const models=new Map(Object.entries({ring:'кольцо',crystal:'кристалл',coin:'монету',star:'звезду',pizza:'пиццу',tree:'дерево',goal:'финиш'}))
function focusTip(p){
  const obj=p?.objects.find(o=>o.visible&&o.id===p.focus)
  if(!obj)return null
  const label=models.get(obj.model)??'отметку цели'
  const distance=Math.hypot(obj.x-p.player.x,obj.z-p.player.z)
  return distance>1.5?'Найди '+label+' и подойди ближе.':'Ты уже рядом с целью. Посмотри, что нужно сделать дальше.'
}

// Derived from chapter history, including v4 saves. No physical changes to the game.
function camp(s){
  const places=new Map()
  for(const old of s.past){
    if(old.bond?.status==='complete'){
      const id='friends-'+old.bond.kind
      if(!places.has(id))places.set(id,{id,title:old.bond.kind==='lantern'?'Фонарик друзей':'Карта друзей',chapter:old.chapter})
    }
    for(const action of old.decisions??[]){
      if(action.choice==='help'&&!places.has('beacon'))places.set('beacon',{id:'beacon',title:'Маяк друзей',chapter:old.chapter})
      if(action.choice==='explore'&&!places.has('atlas'))places.set('atlas',{id:'atlas',title:'Карта открытий',chapter:old.chapter})
    }
  }
  const landmarks=[...places.values()]
  const first=places.has('beacon'),second=places.has('atlas')
  return {landmarks,light:first?'warm':'day',guideRole:second?'scout':first?'helper':'host',
    greeting:first&&second?'Маяк горит, а на карте осталось место для новых открытий!':
      first?'Наш маяк светит благодаря твоей помощи!':second?'Карта готова. Что исследуем сегодня?':'Начнём приключение вместе?'}
}

export function mentor(s,topic='next'){
  check(['next','rules','explain','camp','nearby','memory'].includes(topic),'INVALID_EVENT')
  const template=s.design.gameSpec?.template??'explore'
  const p=s.programState
  const play=Object.hasOwn(lessons,template)?lessons[template]:lessons.explore
  const focus=focusTip(p)
  const action=s.design.gameSpec?.program?.test?.some(x=>x.press)&&!s.quality?.issues?.includes('PRESS_OPTIONAL')
  const tutorial=action?'В этой игре есть кнопка действия. Используй её у нужной цели.':
    'Попробуй двигаться к цели и следи за подсказками игры.'
  const base=s.camp??camp(s)
  let text
  if(topic==='memory'){
    const past=s.past.findLast(h=>h.bond?.status==='complete')
    if(s.bond?.status==='active'||s.bond?.status==='complete')text=s.bond.text
    else if(past)text=past.bond.kind==='lantern'?'Помнишь наш фонарик? Он до сих пор освещает лагерь.':
      'Вот наша карта из прошлого путешествия. Отметок на карте: '+(past.bond.markers?.length??0)+'.'
    else text=s.bond?.text??base.greeting
  }
  else if(topic==='camp')text=base.greeting
  else if(topic==='nearby'){
    if(!base.landmarks.some(x=>x.id==='atlas'))text='Выбери поиск тайной тропы у друга. В следующей главе появится карта.'
    else{
      const nearest=p?.objects.filter(o=>o.visible&&!s.trail?.seen.includes(o.id)&&models.has(o.model))
        .map(o=>({name:models.get(o.model),distance:Math.hypot(o.x-p.player.x,o.z-p.player.z)}))
        .sort((a,b)=>a.distance-b.distance)[0]
      text=nearest?'Посмотри на '+nearest.name+'. '+(nearest.distance<4?'Совсем рядом!':'Это ориентир для прогулки.'):
        'На карте пока нет новых знакомых ориентиров.'
    }
  }
  else if(topic==='rules')text=p?tutorial:play[0]
  else if(topic==='explain'){
    if(p)text=action?'На пробном маршруте мы нажимали кнопку. Попробуй пройти тот же путь без неё и сравни.':
      'Движение меняет положение героя. Сравни, что происходит, когда подходишь к разным предметам.'
    else text=play[1]
  }else if(s.won)text='Получилось! Можешь придумать, что произойдёт дальше.'
  else if(p?.ended==='lose')text='Попробуй ещё раз. Начни с одного маленького шага.'
  else if(s.guidance?.text)text=s.guidance.text
  else if(base.guideRole==='scout'&&p?.objects.some(o=>o.visible&&!s.trail?.seen.includes(o.id)&&o.id!==p.focus)&&s.bonus?.kind==='scout'&&!s.bonus.done)
    text='Если хочешь исследовать мир, поищи ещё один предмет. Это необязательно.'
  else text=focus??(p?tutorial:play[1])
  return {topic,text,role:base.guideRole}
}

export function direct(s,op){
  if(!s.camp||['chapter','continue','migrate','open'].includes(op))s.camp=camp(s)
  const d=s.director??={phase:null,seq:0,log:[]}
  const p=s.programState
  if(op==='restart'){
    d.phase=null
  }
  const recent=s.samples.filter(x=>x.area===s.place&&x.segment===s.samples.at(-1)?.segment).slice(-2)
  const struggling=recent.length===2&&recent.every(x=>!x.cleared)
  const strong=recent.length===2&&recent.every(x=>x.cleared&&!x.errors&&!x.falls)
  const elapsed=p?.player.t??0
  const recovering=s.profile.pattern?.style==='practice'&&elapsed<5
  const phase=s.won?'celebrate':p?.ended==='lose'?'retry':
    s.guidance||struggling||recovering?'support':
    s.bonus?.kind==='scout'&&!s.bonus.done?'explore':
    strong||s.bonus?.done?'challenge':
    p?elapsed<3?'welcome':'play':s.events.length?'play':'welcome'
  if(phase===d.phase){
    if(phase==='support')d.current={...d.current,text:mentor(s,'next').text}
    return
  }
  const events={
    welcome:['greet','normal',s.camp.greeting],
    play:['continue','normal','Продолжай в своём темпе.'],
    explore:['discover','normal','Хочешь найти два разных места? Это задание по желанию.'],
    support:['coach','gentle',mentor(s,'next').text],
    challenge:['offer','brisk','Хочешь попробовать другой способ прохождения?'],
    retry:['restart','gentle','Попробуем ещё раз? Я помогу.'],
    celebrate:['complete','rest','Готово! Можно отдохнуть или выбрать новое приключение.']
  }
  const [event,pace,text]=events[phase]
  d.phase=phase
  d.pace=pace
  d.current={id:++d.seq,chapter:s.chapter,event,text}
  d.log=[...d.log,d.current].slice(-8)
}
