(() => {
  const $ = sel => document.querySelector(sel);
  const icons = {
    game: '<path d="M7 6h10c3 0 4 5 5 11 0 3-3 3-5 1l-2-2H9l-2 2c-2 2-5 2-5-1C3 11 4 6 7 6Z"/><path d="M6 11h4m-2-2v4m7-1h.1m2.8-2h.1"/>',
    chat: '<path d="M4 16c-6-10 7-17 15-10 6 5 0 16-10 13l-6 2Z"/><path d="M8 11.5h.1m4 0h.1m4 0h.1"/>',
    folder: '<path d="M2 7q0-3 3-3h4l3 3h7q3 0 3 3v7q0 3-3 3H5q-3 0-3-3ZM2 10h20"/>',
    add: '<path d="M6 3h12q3 0 3 3v12q0 3-3 3H6q-3 0-3-3V6q0-3 3-3ZM12 8v8m-4-4h8"/>',
    edit: '<path d="m3 21 5-1L21 7q1-1 0-2l-2-2q-1-1-2 0L4 16ZM14 6l4 4M4 16l4 4"/>',
    idea: '<path d="M9 17c0-3-4-3-4-8a7 7 0 0 1 14 0c0 5-4 5-4 8ZM10 21h4m-2-5v-5l-2-2m2 2 2-2"/>',
    mic: '<rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 11a7 7 0 0 0 14 0m-7 7v4m-3 0h6"/>',
    dice: '<g transform="rotate(-13 12 12)"><rect x="3" y="3" width="18" height="18" rx="4"/><path stroke-width="3" d="M8 8h.1m8 0h.1m-4 4h.1m-8 4h.1m12 0h.1"/></g>',
    wand: '<path d="m3 18 11-11 3 3L6 21q-1 1-3-1-1-1 0-2ZM11 10l3 3M6 3v5M3.5 5.5h5M19 14v6m-3-3h6M19 2v3m-1.5-1.5h3"/>',
    user: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="9" r="3"/><path d="M5 19q7-9 14 0"/>'
  };
  const icon = name => '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">'+icons[name]+'</svg>';
  const decorate = (el, name) => el.insertAdjacentHTML('afterbegin',icon(name));
  decorate($('.project-nav-link'),'game');
  decorate($('.project-nav-link:last-child'),'chat');

  const nav = document.querySelectorAll('.cab-nav-btn');
  nav.forEach((b,i)=>{
    b.innerHTML = icon(['folder','add','edit','idea'][i]) + '<span>'+['Мои игры','Создать игру','Редактор','Помощь с идеей'][i]+'</span>';
  });
  const panel = $('#cab-panel-create');
  panel.querySelector('h1').innerHTML='Создай свою <span>игру<svg viewBox="0 0 150 14" aria-hidden="true"><path d="M4 10Q66 -1 146 7" fill="none" stroke="#ffac39" stroke-width="7" stroke-linecap="round"/></svg></span>';
  panel.querySelector('.studio-sub').textContent='Расскажи, что придумал, или выбери идею внизу.';
  panel.insertAdjacentHTML('afterbegin','<div class="fly" aria-hidden="true"><i></i><b>✦</b><b>✦</b><b>✦</b><svg viewBox="0 0 240 88"><path d="M2 49C45 10 100 74 64 77C27 80 82 8 201 43" stroke="#dfa861" stroke-width="2.7" fill="none" stroke-dasharray="6 7" stroke-linecap="round"/></svg></div>');
  const form=$('#cabCreateForm'), examples=form.querySelector('.chips-list'), prompt=form.querySelector('.prompt-shell');
  const label=form.querySelector('label[for="cabIdeaInput"]');
  label.textContent='Твоя идея';
  label.className='prompt-label';
  prompt.prepend(label);
  $('#cabIdeaInput').placeholder='Например, я хочу гонку на Луне с прыжками через кратеры…';
  const actions=prompt.querySelector('.prompt-actions');
  const submit=$('#cabCreateSubmit');
  submit.innerHTML=icon('wand')+'Создать игру';
  $('.studio-selectors').append(submit);
  decorate(actions.querySelector('.voice-button'),'mic');
  decorate($('#surpriseMeBtn'),'dice');
  actions.insertAdjacentHTML('beforeend','<output id="howLong" for="cabIdeaInput">0 / 300</output>');
  const update=()=>$('#howLong').textContent=$('#cabIdeaInput').value.length+' / 300';
  $('#cabIdeaInput').addEventListener('input',update);
  document.addEventListener('click',()=>queueMicrotask(update));
  update();
  form.prepend(prompt);
  form.prepend($('#youngMode'),$('#youngSteps'));
  prompt.after($('#cabVoiceStatus'),$('#ideaPlan'),$('#cloudChoice'));
  form.append(examples);
  examples.insertAdjacentHTML('beforebegin','<h2 class="ideas-title">Идеи для старта</h2>');
  const art=['fire-fox','cover-survival','cover-snow','cover-race','crab-castle','cover-puzzle','cover-race','cover-islands','cover-snow','cover-islands','cover-snow','cover-puzzle','cover-race','cover-islands'];
  examples.querySelectorAll('button').forEach((el,i)=>{
    el.style.setProperty('--example','url(assets/'+art[i]+'.webp)');
    const icon=document.createElement('i');
    icon.setAttribute('aria-hidden','true');
    const label=document.createElement('span');
    label.textContent=el.textContent;
    el.replaceChildren(icon,label);
  });
  document.querySelectorAll('#createDifficultyGroup button').forEach((el,i)=>{
    el.insertAdjacentHTML('afterbegin','<span aria-hidden="true" class="bars">'+ '<i></i>'.repeat(i+1)+'</span>');
  });
  const edit=$('#cab-panel-edit');
  edit.querySelector('h1').insertAdjacentHTML('afterend','<div class="first-game"><i></i><h2>Пока нет игр для правки</h2><p>Создай первую игру, а потом меняй героев, правила и мир.</p><button class="btn btn--accent" type="button">'+icon('add')+'Создать игру</button></div>');
  edit.querySelector('.first-game button').onclick=()=>nav[1].click();
  const refresh=()=>edit.classList.toggle('no-games',!$('#editGameSelect').value);
  Object.assign(icons,{
    feed:'<path d="M3 4H21V20H3ZM7 9h10M7 13h5M7 16h8"/>',
    clip:'<path d="M21 11 11 21C4 27-3 17 4 11L13 2C18-2 24 5 19 9L10 18C7 20 4 16 7 14L15 6"/>',
    star:'<path fill="#ffd05c" stroke="#d87505" d="M12 2l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1Z"/>'
  });
  document.querySelectorAll('.fb-nav-btn').forEach((btn,i)=>decorate(btn,['feed','user','game','folder','add'][i]));
  decorate($('.fb-side-title'),'star');
  function gamePicker(select,attach){
    const label=$('label[for="'+select.id+'"]');
    const trigger=document.createElement('button');
    trigger.type='button';
    trigger.className='btn game-picker';
    trigger.id=select.id+'Button';
    trigger.setAttribute('aria-haspopup','dialog');
    label.htmlFor=trigger.id;
    if(attach) label.hidden=true;
    select.hidden=true;
    select.before(trigger);
    const sync=()=>{
      trigger.textContent=attach ? (select.value?'Сменить игру':'Прикрепить игру') : select.selectedOptions[0]?.textContent;
      decorate(trigger,attach?'clip':'folder');
      refresh();
    };
    new MutationObserver(sync).observe(select,{childList:true});
    select.addEventListener('change',sync);
    sync();
    trigger.onclick=()=>{
      const dialog=document.createElement('dialog');
      dialog.className='pick-games';
      dialog.setAttribute('aria-label','Выбор игры');
      dialog.innerHTML='<h2>Выбери игру</h2>';
      if(attach && select.length===1){
        dialog.insertAdjacentHTML('beforeend','<p>Пока нет игр. Создай первую игру или опубликуй только текст.</p>');
      }
      for(const opt of select.options){
        if(!opt.value && !select.value) continue;
        const btn=document.createElement('button');
        btn.className='btn btn--outline';
        btn.textContent=opt.textContent;
        btn.onclick=()=>{
          select.value=opt.value;
          select.dispatchEvent(new Event('change'));
          dialog.close();
        };
        dialog.append(btn);
      }
      const close=document.createElement('button');
      close.className='btn btn--accent';
      close.textContent='Закрыть';
      close.onclick=()=>dialog.close();
      dialog.append(close);
      dialog.onclose=()=>dialog.remove();
      document.body.append(dialog);
      dialog.showModal();
    };
  }
  gamePicker($('#editGameSelect'),false);
  gamePicker($('#fbGamePicker'),true);
})();
