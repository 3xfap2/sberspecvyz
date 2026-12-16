// The camera looks along +Z at yaw zero. Rotate the map with it.
function miniMap(canvas,program,ground,world,compact,game){
  const stations=game.program?.code?.startsWith('let roamingV2=1,')?new Set(game.program.test.map(s=>s.to)):null;
  const free=!!stations||program.objects.has('gem7')&&program.objects.has('treasure');
  const ctx=canvas.getContext('2d');
  const radius=program.radius;
  canvas.width=canvas.height=256;
  let next=0;
  return (yaw,target)=>{
    const {x,z,t}=program.state;
    if(t<next)return;
    next=t+(compact?.16:.1);
    const distance=Math.hypot(target.x-x,target.z-z);
    let extent=free?38:14;
    if(stations)for(const id of stations){
      const o=program.objects.get(id);
      if(o?.visible)extent=Math.max(extent,Math.hypot(o.x-x,o.z-z));
    }
    const scale=104/Math.max(extent,distance);
    ctx.setTransform(1,0,0,1,128,128);
    ctx.fillStyle='#414777';ctx.fillRect(-128,-128,256,256);
    ctx.rotate(-yaw);
    const px=u=>(u-x)*scale,py=v=>(z-v)*scale;
    const side=2*radius+4;
    if(ground)ctx.drawImage(ground,px(-side/2),py(side/2),side*scale,side*scale);
    for(const o of program.objects.values()){
      if(program.match&&o.team){
        ctx.fillStyle=o.team===1?"#285bff":"#cd2339";
        const goal=o.model==="goal";
        ctx.fillRect(px(o.x)-(goal?3*scale:7),py(o.z)-5,goal?6*scale:14,10);continue;
      }
      if(stations?.has(o.id)&&o.visible){
        ctx.fillStyle=o.id==='fw_exit'?'#ff5943':'#75faff';
        ctx.beginPath();ctx.arc(px(o.x),py(o.z),9,0,Math.PI*2);ctx.fill();
        ctx.strokeStyle='#37275f';ctx.lineWidth=2;ctx.stroke();continue;
      }
      if(free&&!stations&&o.visible&&/^(gem[0-7]|treasure|spring|friend|ball)$/.test(o.id)){
        ctx.fillStyle=['treasure','spring'].includes(o.id)?'#ff8b38':o.id.startsWith('gem')?'#ffdf36':'#75faff';
        ctx.beginPath();ctx.arc(px(o.x),py(o.z),o.id==='treasure'?11:7,0,Math.PI*2);ctx.fill();
        ctx.strokeStyle='#37275f';ctx.lineWidth=2;ctx.stroke();continue;
      }
      if(!o.visible||o===target||o.size<2.5)continue;
      ctx.fillStyle=o.model.startsWith('building_')?'#625078':'#257866';
      const size=Math.max(6,Math.min(18,o.size*scale*.72));
      ctx.fillRect(px(o.x)-size/2,py(o.z)-size/2,size,size);
    }
    for(const mark of world?.state.bond?.markers||[]){
      ctx.fillStyle='#ffbf27';ctx.strokeStyle='#4b2d62';ctx.lineWidth=3;
      ctx.beginPath();ctx.arc(px(mark.x),py(mark.z),8,0,Math.PI*2);ctx.fill();ctx.stroke();
    }
    const tx=px(target.x),ty=py(target.z);
    ctx.lineWidth=4;ctx.strokeStyle='#fff';ctx.setLineDash([6,5]);
    if(!free){ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(tx,ty);ctx.stroke();}ctx.setLineDash([]);
    ctx.fillStyle=program.match?'#111636':stations&&target.id!=='fw_exit'?'#75faff':'#ff5943';ctx.beginPath();ctx.arc(tx,ty,13,0,Math.PI*2);ctx.fill();ctx.stroke();
    ctx.rotate(yaw);
    if(distance<3.6){ctx.strokeStyle='#ff5943';ctx.beginPath();ctx.arc(0,0,23,0,Math.PI*2);ctx.stroke();ctx.strokeStyle='#fff';}
    ctx.beginPath();ctx.moveTo(0,-18);ctx.lineTo(14,14);ctx.lineTo(0,8);ctx.lineTo(-14,14);ctx.closePath();
    ctx.fillStyle='#4828dd';ctx.fill();ctx.stroke();
  };
}

const dialogue={
  witness:['Смотритель','Картину спрятали перед дождём!','Где её искать?','Поищи золотой ключ. Он откроет сундук за музеем.'],
  patient:['Пушок','Мяу! Я ушиб лапку.','Как тебе помочь?','Зелёный флакон у аптекаря. Потом проводи меня домой.'],
  bot:['Бип','Батарея заряжена! Я снова могу работать.','Как подать обед?','Подойди к отмеченному столику и поставь заказ. Я иду за тобой!'],
  pal:['Тим','Спасибо, что нашёл меня! Мира ещё здесь.','Где Мира?','Ищи её у красной точки на карте. Вместе полетим к звёздам!'],
  mate:['Мира','Все собрались! Летим домой?','Как взлететь?','Дождись нас обоих у ракеты и дай сигнал к старту.'],
  parcel:['Почтальон','Я собрал всё для трёх домов.','Кому нести?','Начни с дома на карте. После каждой доставки отмечу следующий.'],
};

export function missionGuide({program,game,controls,goal,signal,world,compact},ground,button){
  const stage=controls.parentElement;
  function element(tag,name,parent=stage){
    const node=document.createElement(tag);
    node.className=name;parent.append(node);return node;
  }
  const map=element('div','mission-map');
  const radar=element('canvas','mission-radar',map);
  radar.setAttribute('aria-label',game.program?.code?.startsWith('let roamingV2=1,')?'Мини-карта. Бирюзовые точки — занятия, красная — выход.':program.match?'Мяч чёрный, ты в центре. Бей в красные ворота.':'Мини-карта. Ты в центре, цель отмечена красным.');
  const distance=element('span','mission-distance',map);
  const draw=miniMap(radar,program,ground,world,compact,game);
  const tip=element('div','mission-tip');
  const chat=element('div','mission-chat');
  for(const panel of [tip,chat]){panel.hidden=true;panel.setAttribute('role','status');}
  const actions=new Set(game.program.test.filter(step=>step.press&&!/_step\d+$/.test(step.to)).map(step=>step.to));
  let shown=false,tipUntil=0,chatUntil=0;
  let touch;
  function input(isTouch){
    if(touch===isTouch)return;
    touch=isTouch;
    tip.textContent=touch?'Нажми «Действие»':'Нажми клавишу E';
    goal.textContent=game.story+' · '+(touch?'Свайп для обзора':'WASD — движение · E — действие');
    controls.hidden=!touch;
    button.textContent=program.match?(touch?'Удар':'E · Удар'):(touch?'Действие':'E · Действие');
    if(program.match)tip.textContent=touch?'Нажми «Удар»':'Нажми E для удара';
  }
  const coarse=matchMedia('(pointer:coarse)');
  const detect=()=>input(coarse.matches || navigator.maxTouchPoints>0);
  detect();
  coarse.addEventListener('change',detect,{signal});
  stage.addEventListener('pointerdown',e=>{if(e.pointerType==='touch')input(true);},{signal,capture:true});
  window.addEventListener('keydown',e=>{if(/^(Key[WASDE]|Arrow|Space)/.test(e.code))input(false);},{signal});
  signal.addEventListener('abort',()=>{
    for(const node of [map,tip,chat])node.remove();
    controls.hidden=false;
  },{once:true});
  const conversations=new Set();
  function talk([name,line,question,answer]){
    if(conversations.has(name))line='Снова привет! '+answer;
    conversations.add(name);
    chat.replaceChildren();
    element('b','speaker',chat).textContent=name;
    const text=element('span','speech',chat);
    text.textContent=line;
    const ask=element('button','question',chat);
    ask.type='button';ask.textContent=question;
    ask.onclick=()=>{text.textContent=answer;ask.remove();chatUntil=program.state.t+6;};
    chat.hidden=false;chatUntil=program.state.t+9;
  }
  return (yaw,previous,acted)=>{
    const {state,focus,ended}=program;
    map.hidden=program.waiting||!focus?.visible||!!ended;
    if(!map.hidden){
      draw(yaw,focus);
      const metres=Math.round(Math.hypot(focus.x-state.x,focus.z-state.z));
      const label=metres && program.inReach!==focus?metres+' м':'Рядом';
      if(distance.textContent!==label)distance.textContent=label;
    }
    const ready=!program.waiting&&!!focus&&!ended&&program.inReach===focus&&actions.has(focus.id);
    button.classList.toggle('is-ready',ready);
    if(!shown&&ready){
      shown=true;tip.hidden=false;tipUntil=state.t+4;
    }
    if(!ready||state.t>=tipUntil)tip.hidden=true;
    if(acted&&previous&&(previous!==focus||previous===program.inReach&&game.program?.code.startsWith('let roamingV2=1,'))&&!program.waiting){
      const lines=game.director?.cast.find(c=>c.id===previous.id)?.lines??(previous.id==='lens'&&program.objects.has('harbor')?
        ['Капитан','Я вижу берег! Нужен ещё один сигнал.','Как его подать?','Принеси линзу к башне и включи свет.']:
        previous.id==='m0_light'?
        ['Мира',program.helped?'Я помню, как ты помог друзьям. Мы принесли батарею!':'Осталось зажечь огни!','Куда идти?','Найди меня на площади у красной точки и передай батарею.']:
        game.dialogue?.[previous.id]??dialogue[previous.id.replace(/^m\d_/,'')]);
      if(Array.isArray(lines))talk(lines);
      else chat.hidden=true;
    }
    if(ended||program.waiting||state.t>=chatUntil)chat.hidden=true;
  };
}
