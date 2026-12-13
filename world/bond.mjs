import {check} from './core/common.mjs'

// Only the guide created by the GameSpec adapter receives a shared journey.
export function invite(s){
  if(s.design.gameSpec?.template!=='program'||!s.npcs.guide||s.bond||s.won)return
  const prior=s.past?.at(-1)
  const choice=prior?.decisions?.find(d=>d.quest==='guide')?.choice
  if(!['help','explore'].includes(choice))return
  const kind=choice==='help'?'lantern':'atlas'
  const repeat=prior.bond?.status==='complete'
  s.bond={kind,status:'offered',from:prior.chapter,
    text:(repeat?'В прошлый раз мы справились вместе! ':'')+(kind==='lantern'?
      'Спасибо за помощь! Давай зажжём фонарик у финиша. Если остановишься, я подскажу дорогу.':
      'Помню нашу тайную тропу! Давай отметим находки по пути и сохраним карту на финише.'),
    options:[{id:'join',label:'Давай вместе'},{id:'solo',label:'Попробую без помощи'}]}
}

export function answer(s,e){
  check(!s.won&&s.programState&&!s.programState.ended,'NOT_READY')
  check(s.bond?.status==='offered','CHOICE_CLOSED')
  check(['join','solo'].includes(e.choice),'INVALID_EVENT')
  const b=s.bond
  b.status=e.choice==='join'?'active':'declined'
  b.options=[]
  b.text=b.status==='declined'?'Хорошо! Буду ждать тебя у финиша.':
    b.kind==='lantern'?'Я рядом. Если запутаешься, остановись на минутку.':'Я отмечу места, рядом с которыми мы пройдём.'
  s.line=b.text
}

export function updateBond(s,op){
  const b=s.bond,p=s.programState
  if(!b||!p)return
  if(s.won&&b.status==='offered'){
    b.status='expired'
    b.options=[]
    b.text='Отлично получилось! В другой раз можем пойти вместе.'
  }
  if(b.status!=='active')return
  if(op==='migrate')b.text='Правила изменились. Попробуем пройти вместе!'
  if(b.kind==='atlas'){
    b.discoveries=s.trail?.seen?.length??0
    b.markers=s.trail?.markers??[]
  }
  if(s.won&&p.ended==='win'&&op==='step'){
    b.status='complete'
    s.npcs.guide.trust++
    s.npcs.guide.mood='happy'
    b.text=b.kind==='lantern'?'Мы дошли! Теперь в лагере светит наш фонарик.':
      'Мы дошли! Я сохраню нашу карту в лагере.'
    const id='friends-'+b.kind
    if(!s.achievements.some(a=>a.id===id))s.achievements.push({id,chapter:s.chapter,
      label:b.kind==='lantern'?'Фонарик друзей':'Карта друзей'})
  }else if(p.ended==='lose'){
    b.text='Я рядом. Давай попробуем ещё раз, когда захочешь.'
  }else if(op==='rewind'||op==='restart'){
    b.text='Попробуем другой путь? Я с тобой.'
  }else if(op==='step'&&b.kind==='atlas'){
    b.text=b.discoveries?'На карте уже есть отметки. Продолжай путь!':'Ищи ориентиры по пути к цели.'
  }else if(op==='step'&&b.kind==='lantern'){
    b.text=s.guidance?.text??'Идём вместе. Я слежу за дорогой.'
  }
}
