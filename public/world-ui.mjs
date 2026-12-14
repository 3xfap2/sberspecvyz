import {connectWorld} from './world-session.mjs';

export async function worldUI({game,login,signal,restart,reopen,generate}){
  if(!login||!(game.draftId||/^[a-f0-9-]{36}$/i.test(game.publicationId)))return;
  const program=!!game.gameSpec.program;
  const toolbar=document.querySelector('#questViewControls');
  const stage=document.querySelector('#questCanvas').parentElement;
  function add(parent,tag,text='',cls=''){
    const node=document.createElement(tag);
    node.className=cls;node.textContent=text;parent.append(node);
    return node;
  }
  function button(parent,text,fn,primary=false){
    const b=add(parent,'button',text,'btn btn--sm '+(primary?'btn--accent':'btn--outline'));
    b.type='button';
    b.onclick=async()=>{
      if(b.disabled)return;
      b.disabled=true;
      try{await fn();}catch(e){note.textContent=e.message||'Попробуй ещё раз.';}
      finally{b.disabled=false;}
    };
    return b;
  }
  const bar=add(toolbar,'div','','world-bar');
  toolbar.prepend(bar);
  const panel=add(stage,'section','','mira-panel');
  panel.hidden=true;
  const info=add(panel,'div');
  const note=add(panel,'p');
  note.setAttribute('role','status');
  const close=button(panel,'Закрыть',()=>{panel.hidden=true;open.focus();});
  const open=button(bar,'Мира',show,true);
  open.dataset.mira='';
  const msg=add(bar,'span','Подключаем мир…');
  const reload=button(bar,'Загрузить сохранение',async()=>{
    if(session)await session.reload();
    else await deviceStore.set('igrolab:world:'+login+':'+(game.draftId||'pub-'+game.publicationId.replaceAll('-','').toLowerCase()));
    reopen();
  });
  reload.hidden=true;
  const rewind=button(bar,'↶ Назад на 3 с',async()=>{if(await session.write('rewind'))reopen();},true);
  rewind.hidden=true;
  const next=button(bar,'Новая глава',()=>chapter(),true);
  next.hidden=true;
  let session,warning='',busy=false;
  signal.addEventListener('abort',()=>{window.speechSynthesis?.cancel();bar.remove();panel.remove();},{once:true});
  function update(message){
    warning=message;
    if(!session)return;
    const s=session.state,p=s.programState;
    const loss=p?.ended==='lose';
    const prompt=s.offer?.reason||s.guidance?.text;
    open.textContent=s.offer||s.bond?.status==='offered'?'Мира •':'Мира';
    msg.textContent=message||prompt||(loss?'Попробуй заново':s.won?'Глава пройдена':program?'Глава '+s.chapter+' · Сохранено':'Глава '+s.chapter);
    reload.hidden=!session.stopped||session.pending;
    rewind.hidden=!game.draftId||!loss||p.steps<=90||p.steps>36000||session.stopped;
    next.hidden=!game.draftId||!program||!s.won||session.stopped;
  }
  try{
    session=await connectWorld({game,login,signal,restart,update});
  }catch(err){
    msg.textContent=err.message==='PENDING'?'Есть несохранённые шаги. Проверь связь и открой игру снова.':'Мир недоступен. Игра без автосохранения.';
    open.hidden=true;
    if(err.message==='PENDING'){
      reload.hidden=false;reload.textContent='Отбросить локальные шаги';
    }
    return;
  }
  if(!session||signal.aborted)return;
  if(restart&&session.state.won){
    msg.textContent='Повтор без записи';open.hidden=true;
    return;
  }
  update(warning);
  async function act(...events){
    if(busy)return;
    busy=true;
    try{
      if(await session.event(...events))show();
      else note.textContent=warning;
    }finally{busy=false;}
  }
  function show(){
    if(!session)return;
    panel.hidden=false;info.replaceChildren();note.textContent=warning;
    const s=session.state,n=s.npcs.guide,b=s.bond;
    const mood={happy:'радуется',grateful:'благодарна',curious:'заинтересована',excited:'в восторге',concerned:'переживает'};
    add(info,'strong','Мира '+(mood[n.mood]||'рядом')+' · Доверие '+n.trust);
    const tip=document.getElementById('questStatus')?.textContent;
    if(tip){
      const prompt=s.guidance?.text||tip;
      button(info,'Куда идти?',()=>{
        note.textContent=prompt;
        if(!window.speechSynthesis||!window.SpeechSynthesisUtterance)return;
        const voice=new SpeechSynthesisUtterance(prompt.replace(/\bE\b/g,'действие'));
        voice.lang='ru-RU';voice.rate=.94;
        window.speechSynthesis.cancel();window.speechSynthesis.speak(voice);
      });
    }
    if(s.offer&&!s.won){
      add(info,'p',s.offer.reason+' '+(s.offer.difficulty==='easy'?'Легче':s.offer.difficulty==='hard'?'Сложнее':'Обычная сложность'));
      button(info,'Да',()=>act({op:'decide',accept:true}),true);
      button(info,'Оставить как есть',()=>act({op:'decide',accept:false}));
    }
    if(b){
      add(info,'p',(b.kind==='atlas'?'Атлас · ':'Фонарик · ')+b.text);
      for(const opt of b.options||[])if(!s.programState?.ended)button(info,opt.label,()=>act({op:'bond',choice:opt.id}),opt.id==='join');
      if(b.markers?.length)add(info,'p','Мест на карте — '+b.markers.length);
    }
    if(s.guidance)add(info,'p',s.guidance.text);
    if(s.settings&&program)add(info,'small','Подсказки Миры · через '+s.parameters.hintDelay+' с');
    if(!s.won&&n.state==='waiting'){
      add(info,'p',n.greeting);
      button(info,'Поговорить',()=>act({op:'talk',quest:'guide'}),true);
    }else if(!s.won&&!n.choice&&n.state!=='done'){
      add(info,'p',s.past.length?'Помню наше приключение! Что выберем на этот раз?':'Хочешь помочь мне или вместе поискать тайную тропу?');
      for(const [choice,label] of [['help','Помочь Мире'],['explore','Искать тропу']]){
        button(info,label,()=>act({op:'choose',quest:'guide',choice},{op:'talk',quest:'guide'}),choice==='help');
      }
    }else if(n.choice)add(info,'p',n.choice==='help'?'Спасибо за помощь! В следующей главе возьму фонарик.':'В следующей главе я принесу атлас для наших находок.');
    if(s.achievements.length)add(info,'p',s.achievements.map(a=>a.label).join(' · '));
    if(s.quality)add(info,'small',({passed:'Тестовый маршрут пройден',review:'Маршрут пройден с замечаниями',blocked:'Маршрут не пройден',deferred:'Проверка отложена'})[s.quality.status]);
    close.focus({preventScroll:true});
    panel.scrollTop=0;
  }
  function chapter(){
    panel.hidden=false;info.replaceChildren();note.textContent='';
    add(info,'strong','Глава '+(session.state.chapter+1)+' · Куда дальше?');
    const input=add(info,'textarea','','text-input');
    input.maxLength=300;input.placeholder='Например, доставить заказ и починить маяк';
    input.setAttribute('aria-label','Идея следующей главы');
    button(info,'Продолжить историю',async()=>{
      if(!input.value.trim()){input.focus();return;}
      note.textContent='Проверяем новую главу…';
      await generate(input.value.trim(),session);
    },true);
    input.focus();
  }
  session.paused=()=>!panel.hidden||session.stopped;
  return session;
}

// Small hovering guide built from shared primitives, with a single optional light.
export function mira({B,scene,ball,box,hero,world,compact,reduced}){
  const root=new B.TransformNode('mira',scene);
  ball(.58,0,0,0,'#8053de',root);
  ball(.49,0,.03,-.08,'#fff0c5',root);
  const eyes=[-1,1].map(side=>{
    ball(.17,.28*side,.17,0,'#ffa331',root);
    return ball(.092,side*.09,.05,-.31,'#28205b',root);
  });
  const lamp=box(.18,.24,.18,.33,-.18,-.07,'#ffb328',root,true);
  const light=compact?null:new B.PointLight('mira-lamp',new B.Vector3(),scene);
  if(light){light.diffuse=new B.Color3(1,.63,.24);light.range=5;light.intensity=2.2;}
  return (time,low,yaw=0)=>{
    const s=world.state,b=s.bond;
    const lit=b?.kind==='lantern'&&['active','complete'].includes(b.status);
    root.setEnabled(b?.status!=='declined');
    root.position.copyFrom(hero.position);
    root.position.x-=1.12*Math.cos(yaw);
    root.position.z+=1.12*Math.sin(yaw);
    root.position.y+=1.38+(reduced?0:.09*Math.sin(time*3));
    root.rotation.y=yaw;root.rotation.x=.52;
    const happy=['happy','excited','grateful'].includes(s.npcs.guide.mood);
    root.rotation.z=happy ? .18 : 0;
    for(const eye of eyes)eye.scaling.y=happy ? .68 : 1.45;
    lamp.setEnabled(lit);
    if(light){light.setEnabled(lit&&!low);light.position.copyFrom(root.position);}
  };
}
