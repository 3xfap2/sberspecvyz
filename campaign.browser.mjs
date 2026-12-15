import assert from 'node:assert/strict';
import {writeGame} from './forge.mjs';

// Exercise the real provider adapter and generator with an in-memory HTTP response.
export async function generateFixture(args){
  return writeGame({...args,fetcher:async(url,request)=>{
    assert.equal(url,'https://openrouter.ai/api/v1/chat/completions');
    const {messages,response_format}=JSON.parse(request.body);
    const input=JSON.parse(messages[1].content);
    let response={critical:'none',fixes:[],reason:''};
    if(response_format.json_schema.name==='igrolab_code'){
      assert.ok(input.stageTasks.football);
      assert.ok(response_format.json_schema.schema.properties.stages);
      response={
        title:'Кубок вулкана',story:'Забери форму и выйди на поле вместе с тренером.',
        hero:'trex',theme:'forest',world:input.world,robotTeam:!process.argv.includes('--human'),
        code:`let phase=0;
function setup(){
  arena(36);
  spawn("shirt","star",0,5,1.3);
  spawn("coach","buddy",3,1,1.8);
  spawn("gate","ring",0,12,3);
  spawn("ref","robot",7,8,2);
  focus("shirt");hint("Забери форму");
}
function tick(){
  patrol("ref",7,7,7,12,2);
  follow("coach",2,6);
  if(phase==0&&near("shirt",2)&&action){
    hide("shirt");score(10);phase=1;focus("gate");hint("Выйди на поле");
  }
  if(phase==1&&near("gate",2)&&action){score(20);win("Команда готова!");}
}`,
        test:[{to:'shirt',press:true,wait:0},{to:'gate',press:true,wait:0}],
        stages:[{tasks:['football'],time:input.world.time,weather:'clear',story:process.argv.includes('--human')?'Ты за синих. Забей в красные ворота!':'Ты за синих. Забей роботам в красные ворота!'}]
      };
    }
    return Response.json({choices:[{finish_reason:'stop',message:{content:JSON.stringify(response)}}]});
  }});
}

export async function checkCampaign({evaluate,send,until,pause,screenshot}){
  const {driver}=await import('./tour.browser.mjs');
  const {press:click,size}=driver({evaluate,send,until,pause,screenshot});
  const allChips=async(type,field)=>{
    const ideas=await evaluate("Array.from(document.querySelectorAll('[data-"+type+"]'),b=>b.dataset."+type+")");
    assert.ok(ideas.length>0);
    for(const text of ideas){
      await click('[data-'+type+'='+JSON.stringify(text)+']');
      assert.equal(await evaluate('document.getElementById("'+field+'").value'),text);
    }
    console.log('Идеи',field,ideas.length);
  };
  const screen=id=>until("currentScreen==="+JSON.stringify(id)+" && document.querySelector('.screen-view.is-active').id==='screen-"+id+"'");
  const checked=sel=>until('document.querySelector('+JSON.stringify(sel)+').getAttribute("aria-checked")==="true"');
  const key=(name,down)=>send('Input.dispatchKeyEvent',{type:down?'keyDown':'keyUp',key:name,code:'Key'+name.toUpperCase()});
  const press=async()=>{await key('e',true);await key('e',false);};
  await click('#myGamesContainer .empty-state button');
  await screen('auth');
  await click('#screen-auth [data-go-screen=landing]');
  await screen('landing');
  await click('footer [data-scroll-section=arcade]');
  await until("Math.abs(document.querySelector('#arcade').getBoundingClientRect().top)<200");
  await click('footer [data-logo-home]');
  await until("scrollY<100");
  await click('[data-scroll-section=arcade]');
  await until("document.querySelector('#arcade').getBoundingClientRect().top<200");
  await click('[data-scroll-studio]');
  await until("document.activeElement===ideaInput");
  await allChips('prompt','ideaInput');
  const initial=await evaluate('featured');
  await click('[data-slide="1"]');
  await until('featured==='+((initial+1)%3));
  await click('[data-slide="-1"]');
  await until('featured==='+initial);
  await click('[data-go-screen=pricing]');
  await screen('pricing');
  await click('#screen-pricing [data-go-screen=landing]');
  await screen('landing');
  await click('footer [data-go-screen=pricing]');
  await screen('pricing');
  await click('.plan-card:first-child');
  await checked('[data-plan=free]');
  await click('.plan-card:last-child');
  await checked('[data-plan=family]');
  await click('#pricingToRegisterBtn');
  await click('[data-auth-mode=login]');
  await until("authMode==='login'");
  await click('[data-auth-mode=register]');
  await until("authMode==='register'");
  await click('#togglePassBtn');
  assert.equal(await evaluate('authPassword.type'),'text');
  await click('#togglePassBtn');
  await evaluate("authLogin.value='Игротест';authPassword.value='testing-local-123456';void 0");
  await click('#authSubmitBtn');
  await until("loadUser()?.login==='Игротест'");
  await click('.site-header [data-logo-home]');
  await click('#myGamesContainer .empty-state button');
  await screen('cabinet');
  await until("document.getElementById('cab-panel-create').classList.contains('is-active')");
  await click('[data-cab-tab=my-games]');
  await click('#cab-panel-my-games [data-start-game]');
  await until("document.getElementById('cab-panel-create').classList.contains('is-active')");
  await click('.site-header [data-logo-home]');
  await click('.hero-actions [data-start-game]');
  await click('[data-voice-for=cabIdeaInput]');
  await evaluate("window.testSpeech.result('Лунная станция');window.testSpeech.onend();void 0");
  await until("cabIdeaInput.value.includes('Лунная станция')");
  await allChips('example','cabIdeaInput');
  await click('[data-workspace=cabinet]');
  await click('[data-cab-tab=create]');
  await click('[data-cab-tab=edit]');
  await click('.first-game button');
  await until("document.getElementById('cab-panel-create').classList.contains('is-active')");
  await click('[data-cab-tab=idea-help]');
  await evaluate("gameReference.value='Питомцы';void 0");
  await click('#inspirationLookup button');
  await until("!inspirationAnswers.hidden && inspirationTitle.textContent==='Питомцы'");
  await evaluate("gameReference.value='https://www.roblox.com/games/920587237/Adopt-Me';void 0");
  await click('#inspirationLookup button');
  await until("inspirationDescription.textContent.includes('питомцев')");
  await evaluate("inspirationLiked.value='Забота';inspirationBorrow.value='Выгулять щенка';void 0");
  await click('#inspirationAnswers button');
  await until("cabIdeaInput.value.includes('Выгулять щенка') && document.getElementById('cab-panel-create').classList.contains('is-active')");
  for(const mode of ['hard','easy','normal']){
    await click('[data-create-difficulty='+mode+']');
    assert.equal(await evaluate("document.querySelector('[data-create-difficulty][aria-pressed=true]').dataset.createDifficulty"),mode);
  }
  await click('[data-workspace=messenger]');
  await screen('messenger');
  await click('#fbGamePickerButton');
  await until("document.querySelector('.pick-games[open]')?.textContent.includes('Пока нет игр')");
  await click('.pick-games .btn--accent');
  await until("!document.querySelector('.pick-games[open]')");
  await click('#fbProfileBtn');
  await click('#fbToggleEditProfile');
  for(const name of ['cat','robot','crab','fox']){
    await click('[data-avatar-choice='+name+']');
    assert.equal(await evaluate("document.querySelector('[data-avatar-choice][aria-pressed=true]').dataset.avatarChoice"),name);
  }
  await click('#fbCancelProfileEdit');
  await click('.fb-drafts-empty button');
  await screen('cabinet');
  await until("document.getElementById('cab-panel-create').classList.contains('is-active')");
  await click('[data-cab-tab=create]');
  const human=process.argv.includes('--human');
  const prompt=human?'Мальчик играет в футбол у вулкана':'Я динозавр, играю в футбол против роботов у вулкана';
  await evaluate("document.getElementById('cabIdeaInput').value="+JSON.stringify(prompt)+";void 0");
  await evaluate(`{
    const original=window.fetch;
    window.orders=0;
    window.fetch=async (url,options)=>{
      if(url==='/api/v1/game-specs'){
        window.orders++;
        await new Promise(resolve=>window.finishOrder=()=>{window.fetch=original;resolve();});
      }
      return original(url,options);
    };
    document.getElementById('cloudChoice').hidden=false;
    document.getElementById('useCloud').checked=true;
  }`);
  await click('#cabCreateSubmit');
  await until("labWait.open && window.orders===1");
  for(const [w,h,mobile] of [[1280,800,false],[390,844,true],[844,390,true]]){
    await size(w,h,mobile);
    assert.ok(await evaluate("labWait.offsetWidth>=innerWidth*.9 && labWait.offsetHeight>=innerHeight*.9 && labWait.scrollHeight<=labWait.clientHeight+1"));
    await screenshot('stars-'+w);
    await click('#catchStar');
    await click('#waitClose');
    await until("!labWait.open && !waitResume.hidden");
    await click('#waitResume');
    await until('labWait.open');
  }
  assert.equal(await evaluate('starScore.textContent'),'Звёзд собрано 3');
  await size(1280,800);
  await evaluate('window.finishOrder()');
  await until("activeGame?.gameSpec?.season==='campaign'&&questStatus.textContent.includes('форму')&&!!connectedWorld");
  assert.ok(await evaluate('!labWait.open && waitResume.hidden && window.orders===1'));
  assert.equal(await evaluate('activeGame.gameSpec.hero'),human?'footballer':'trex');
  assert.equal(await evaluate('activeGame.gameSpec.world.biome'),'volcano');
  await screenshot('api-drill');
  for(const z of [4,11]){
    await key('w',true);
    await until("BABYLON.EngineStore.LastCreatedScene.getTransformNodeByName('hero').position.z>"+z);
    await key('w',false);
    await press();
  }
  await until("questStatus.textContent.includes('Этап пройден')");
  await size(390,844,true);
  await click('.jump-expedition');
  await until("questStatus.textContent.includes('тайм') && connectedWorld.state.programState.steps>0");

  await pause(450);
  assert.equal(await evaluate("BABYLON.EngineStore.LastCreatedScene.transformNodes.filter(o=>['striker','red','defender'].includes(o.name)).length"),3);
  await until("document.querySelector('.jump-expedition').textContent==='Удар' && !document.getElementById('questControls').hidden");
  assert.equal(await evaluate("BABYLON.EngineStore.LastCreatedScene.transformNodes.filter(o=>o.name==='model-hero_footballer').length"),human?6:2);
  await size(844,390,true);
  await until("questCanvas.width>questCanvas.height*1.5 && questCanvas.getBoundingClientRect().bottom<=innerHeight");
  await pause(250);
  await screenshot(human?'api-footballer':'api-match');
  await click('#gameMenu',0,false);
  await until("gameMenu.textContent.includes('К игре') && gameSound.getBoundingClientRect().bottom<=innerHeight");
  await click('#gameMenu',0,false);
  await until("questCanvas.getBoundingClientRect().top>=50");
  await size(390,844,true);
  await click('#modalCloseBtn');
  await click('[data-cab-tab=my-games]');
  await screenshot('api-drafts');
  await click('#cab-panel-my-games [data-cab-play]');
  await until("questStatus.textContent.includes('тайм') && connectedWorld?.state.programState.steps>0");
  await click('#gameSound');
  await click('#gameSound');
  await click('#reviseQuest');
  await click('#programCancel');
  await click('#reviseQuest');
  await click('[data-voice-for=programChange]');
  await evaluate("window.testSpeech.result('Сделай ночью');window.testSpeech.onend();void 0");
  await until("programChange.value.includes('Сделай ночью')");
  await click('#programEdit [type=submit]');
  await until("activeGame.version===2 && activeGame.gameSpec.world.time==='night' && questStatus.textContent.includes('форму')");
  assert.equal(await evaluate('activeGame.gameSpec.stages[0].time'),'night');
  await click('#modalCloseBtn');
  await size(1440,960);
  await click('[data-cab-tab=my-games]');
  await click('#cabNewQuestBtn');
  await until("document.getElementById('cab-panel-create').classList.contains('is-active')");
  await click('[data-cab-tab=my-games]');
  await click('[data-cab-edit]');
  await click('#editGameSelectButton');
  await click('.pick-games .btn--outline');
  await until("!document.querySelector('.pick-games[open]') && !!editGameSelect.value");
  await click('[data-voice-for=editGameIdea]');
  await evaluate("window.testSpeech.result('Стадион');window.testSpeech.onend();void 0");
  await until("editGameIdea.value.includes('Стадион')");
  await click('#previewEditedGameBtn');
  await until("questStatus.textContent.includes('форму') && !!connectedWorld");
  await click('#restartQuest');
  await until("questStatus.textContent.includes('форму') && !!connectedWorld");
  await click('#modalCloseBtn');
  await click('[data-workspace=messenger]');
  await click('#fbAuthorsList .fb-side-item');
  await until("document.getElementById('fbResetFilterBtn').getBoundingClientRect().width>0");
  await click('#fbResetFilterBtn');
  await click('#fbMiniProfileBtn');
  await until("!document.getElementById('fbProfilePanel').hidden");
  await click('[data-fb-nav=feed]');
  await click('#fbFeedList .fb-author-trigger');
  await click('#fbResetFilterBtn');
  await click('#fbFeedList [data-like-post]');
  await until("document.querySelector('#fbFeedList [data-like-post]').getAttribute('aria-pressed')==='true'");
  await click('#fbFeedList [data-like-post]');
  await until("document.querySelector('#fbFeedList [data-like-post]').getAttribute('aria-pressed')==='false'");
  await click('#fbFeedList [data-focus-comment]');
  await until("document.activeElement.classList.contains('fb-comment-input')");
  await evaluate("document.activeElement.value='Отличная игра!';void 0");
  await click('#fbFeedList .fb-comment-submit');
  await until("document.getElementById('fbFeedList').textContent.includes('Отличная игра!')");
  await click('[data-popular-post]');
  await until("!document.getElementById('gameModal').hidden && !remixQuest.hidden");
  await click('#remixQuest');
  await until("activeGame?.draftId && !!activeGame.remixOf");
  await click('#modalCloseBtn');
  await click('#fbGoCreateGameBtn');
  await until("document.getElementById('cab-panel-create').classList.contains('is-active')");
  await click('[data-workspace=messenger]');
  await click('#fbGoMyGamesBtn');
  await until("document.getElementById('cab-panel-my-games').classList.contains('is-active')");
  await click('[data-cab-share]');
  await until("!document.getElementById('fbAttachedCard').hidden");
  await click('#fbDetachGameBtn');
  await click('.site-header [data-logo-home]');
  await click('.draft-card [data-open]');
  await until("!!activeGame?.draftId");
  await click('#modalCloseBtn');
  await click('.draft-card [data-del]');
  await click('#deleteDraft .btn--outline');
  await click('.draft-card [data-edit]');
  await until("document.getElementById('cab-panel-edit').classList.contains('is-active')");
  await click('.site-header [data-logo-home]');
  await click('.draft-card [data-share-feed]');
  await until("!document.getElementById('fbAttachedCard').hidden");
  await click('#fbDetachGameBtn');
  await click('#fbProfileBtn');
  await click('#fbProfileDrafts .btn--outline');
  await until("activeGame?.draftId && !document.getElementById('gameModal').hidden && !!connectedWorld");
  await click('#modalCloseBtn');
  await click('[data-profile-share-draft]');
  await until("!document.getElementById('fbAttachedCard').hidden");
  await click('#fbDetachGameBtn');
  await click('.site-header [data-logo-home]');
  await click('#footerCabinetBtn');
  await until("document.getElementById('cab-panel-my-games').classList.contains('is-active')");
  await evaluate("localStorage.setItem(DRAFTS_KEY,JSON.stringify(['draft-oldA','draft-oldB'].map(id=>({...loadDrafts()[0],id,owner:null}))));renderCabinetGames();renderMyGames();void 0");
  await click('[data-cab-claim]:not([hidden])');
  await until("loadAllDrafts().filter(d=>!d.owner).length===1");
  await click('.site-header [data-logo-home]');
  await click('[data-claim-draft]:not([hidden])');
  await until("loadAllDrafts().filter(d=>!d.owner).length===0");
  await click('.draft-card [data-del]');
  const before=await evaluate('loadDrafts().length');
  await click('[data-confirm-delete]');
  await until("!document.querySelector('#deleteDraft').open && document.querySelectorAll('#myGamesContainer .draft-card').length===loadDrafts().length && loadDrafts().length==="+(before-1));
  await size(360,780,true);
  await click('[data-workspace=cabinet]');
  await screen('cabinet');
  const saved=await evaluate('loadDrafts().length');
  await click('[data-cab-delete]');
  await until("document.getElementById('deleteDraft').open");
  await click('#deleteDraft .btn--outline');
  assert.equal(await evaluate('loadDrafts().length'),saved);
  await click('[data-cab-delete]');
  await click('[data-confirm-delete]');
  await until("!document.getElementById('deleteDraft').open && loadDrafts().length==="+(saved-1));
  await click('[data-workspace=messenger]');
  await screen('messenger');
  for(const name of ['games','feed','profile']){
    await click('[data-fb-nav='+name+']');
    await until("document.querySelector('[data-fb-nav="+name+"]').getAttribute('aria-current')==='page'");
    assert.ok(await evaluate("document.documentElement.scrollWidth<=innerWidth"),name);
  }
  await click('#fbLogoutBtn');
  await until("!loadUser()?.login");
  await click('#navAuthBtn');
  await screen('auth');
  await click('[data-auth-mode=login]');
  await evaluate("authLogin.value='Игротест';authPassword.value='123';void 0");
  await click('#authSubmitBtn');
  await until("authFeedback.textContent.includes('8')");
  await evaluate("authPassword.value='testing-local-123456';void 0");
  await click('#authSubmitBtn');
  await until("loadUser()?.login==='Игротест'");
  await screen('cabinet');
  assert.equal(await evaluate('loadDrafts().length'),saved-1);
  console.log('Edge: смартфон 360 px, удаление и отмена, 3 вкладки, выход, короткий пароль, повторный вход.');
  console.log('Edge: тренировочная сцена API, матч с роботами, загрузка, ночная правка.');
}
