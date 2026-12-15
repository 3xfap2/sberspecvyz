import assert from 'node:assert/strict';
import {buildMissions} from './public/missions.mjs';

export function driver({evaluate,send,until,pause,screenshot}){
  let touch=false;
  async function size(width,height,mobile=false){
    touch=mobile;
    await send('Emulation.setDeviceMetricsOverride',{width,height,mobile,deviceScaleFactor:1});
    await send('Emulation.setTouchEmulationEnabled',{enabled:mobile,maxTouchPoints:mobile?5:1});
    await pause(120);
  }
  async function press(selector,hold=0,scroll=true){
    const el='document.querySelector('+JSON.stringify(selector)+')';
    await until(el+'?.offsetWidth>0 && !'+el+'.disabled');
    let p;
    for(let i=0;i<15;i++){
      // A pending smooth navigation can move the target off screen after the first scroll.
      if(scroll && !p?.over)await evaluate(el+'.scrollIntoView({block:"center",inline:"center",behavior:"instant"})');
      await pause(i===0?70:90);
      p=await evaluate('(()=>{const b='+el+',r=b.getBoundingClientRect(),x=Math.round(r.x+r.width/2),y=Math.round(r.y+r.height/2),v=document.elementFromPoint(x,y);return {x,y,ok:b.contains(v),over:v?.outerHTML.slice(0,120)}})()');
      if(p.ok){
        // A hover transition or a focus scroll can move the button between down and up.
        if(!touch)await send('Input.dispatchMouseEvent',{type:'mouseMoved',x:p.x,y:p.y});
        await pause(100);
        const still=await evaluate('(()=>{const b='+el+',r=b.getBoundingClientRect();return b.contains(document.elementFromPoint('+p.x+','+p.y+'))&&Math.abs(r.x+r.width/2-'+p.x+')<4&&Math.abs(r.y+r.height/2-'+p.y+')<4})()');
        if(still)break;
        p=null;
      }
    }
    if(!p?.ok){await screenshot('blocked');throw new Error(selector+' covered '+JSON.stringify(p));}
    const {x,y}=p;
    if(touch){
      await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
      if(typeof hold==="string")await until(hold);else if(hold)await pause(hold);
      await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    }else{
      for(const type of ['mousePressed','mouseReleased']){
        if(hold&&type==='mouseReleased'){if(typeof hold==='string')await until(hold);else await pause(hold);}
        await send('Input.dispatchMouseEvent',{type,x,y,button:'left',clickCount:1});
      }
    }
    await pause(50);
  }
  return {size,press};
}

export async function tour(ctx){
  const {evaluate,send,until,pause,screenshot,url}=ctx;
  const {size,press}=driver(ctx);
  await size(390,844,true);
  await send('Page.navigate',{url:url+'offline.html'});
  await until('document.querySelectorAll("#options button").length===20');
  await evaluate("localStorage.setItem('igrolab-local-recent-v1','{');location.reload();void 0");
  await until('document.querySelector("#feedback")?.textContent.includes("историю") && document.querySelectorAll("#options button").length===20');
  assert.equal(await evaluate('document.querySelectorAll("#recent button").length'),0);
  const field='document.querySelector("textarea")';
  const reset=()=>evaluate(field+'.value="";'+field+'.dispatchEvent(new Event("input"));void 0');
  const labels=await evaluate('Array.from(document.querySelectorAll("#options button"),b=>b.textContent)');
  const old=await evaluate('gameSound.textContent');
  await press('#gameSound');
  assert.notEqual(await evaluate('gameSound.textContent'),old);
  await press('#gameSound');
  assert.equal(await evaluate('gameSound.textContent'),old);
  await press('#start');
  assert.ok(await evaluate(field+'.validity.valueMissing'));
  for(let n=1;n<=4;n++)await press('#options button:nth-child('+n+')');
  assert.equal(await evaluate(field+'.value'),labels.slice(0,3).join(' · '));
  assert.match(await evaluate('feedback.textContent'),/три задания/);
  await reset();
  await press('#offlineTasks summary');
  assert.equal(await evaluate('document.querySelectorAll(".task-list button").length'),86);
  await evaluate('const searchBox=document.querySelector(".task-filters input");searchBox.value="боулинг";searchBox.dispatchEvent(new Event("input"));void 0');
  await press('.task-list button:not([hidden])');
  assert.equal(await evaluate(field+'.value'),'Боулинг');
  await press('.task-list button:not([hidden])');
  assert.equal(await evaluate(field+'.value'),'');
  await press('#offlineTasks summary');
  const scene='BABYLON.EngineStore.LastCreatedScene';
  const hero=scene+'.getTransformNodeByName("hero")';
  const ready='document.querySelector(".jump-expedition") && questStatus.textContent.length>2 && !questStatus.textContent.includes("Готовим")';
  const shots={1:'delivery',2:'kitchen',3:'bridge',4:'maze',5:'farm',7:'cafe',9:'parking',11:'town',12:'melody',13:'lava',14:'rocket',15:'aquarium',16:'trade',18:'solar'};
  for(const [i,label] of labels.entries()){
    if(i===1)await evaluate(`
      window.webRotation=[];
      screen.orientation.lock=async mode=>{webRotation.push(mode);throw new Error('Unsupported')};
      screen.orientation.unlock=()=>webRotation.push('unlock');
      void 0`);
    if(i===2||i===4)await size(1120,700);
    if(i===3){
      await size(390,844,true);
      await evaluate('window.rotation=[];window.IgrolabOrientation={game:v=>rotation.push(v)};void 0');
    }
    const sel='#options button:nth-child('+(i+1)+')';
    await press(sel);
    assert.equal(await evaluate(field+'.value'),label);
    await press(sel);
    assert.equal(await evaluate(field+'.value'),'');
    await press(sel);
    const text=label+({1:' в снежном городе',2:' в городе на закате',3:' в пустыне',5:' на ферме',7:' в городе',11:' в городе',13:' у вулкана',14:' на Луне',15:' под водой',18:' в пустыне'}[i]||'');
    await evaluate(field+'.value='+JSON.stringify(text));
    const game=buildMissions(text);
    await press('#start');
    await until(ready);
    assert.equal(await evaluate('document.querySelector("#game").hidden'),false);
    await until(scene+'.getTransformNodeByName("model-hero_'+game.hero+'")?.isEnabled()');
    await pause(260);
    console.log('Сцена',label,game.hero,await evaluate('questStatus.textContent'));
    if(shots[i])await screenshot('genre-'+shots[i]);
    if(i===0){
      for(const [dir,axis,sign] of [['up','z',1],['down','z',-1],['left','x',-1],['right','x',1]]){
        const pos=hero+'.position.'+axis;
        const start=await evaluate(pos);
        await press('[data-direction='+dir+']',370);
        assert.ok(((await evaluate(pos))-start)*sign>.1,dir);
      }
      await press('#restart');
      await until(ready);
      await until('Math.abs('+hero+'.position.z+1.8)<.001');
    }
    if(i===1){
      await until('document.querySelector(".rotate-hint").offsetWidth>0');
      assert.deepEqual(await evaluate('webRotation'),['landscape']);
      await press('[data-direction=right]',hero+'.position.x>1.3');
      await press('[data-direction=up]','document.querySelector(".jump-expedition").classList.contains("is-ready")');
      await press('.jump-expedition');
      await until('questStatus.textContent.includes("Доставь")');
      await pause(300);
      await until("Math.abs(BABYLON.EngineStore.LastCreatedScene.getTransformNodeByName('model-crate_A_big').position.z-BABYLON.EngineStore.LastCreatedScene.getTransformNodeByName('hero').position.z)<.1");
      await screenshot('genre-carry');
    }
    if(i===3){
      assert.deepEqual(await evaluate('rotation'),[true]);
      await size(844,390,true);
      await until('questCanvas.clientWidth>questCanvas.clientHeight*1.5 && questCanvas.width>questCanvas.height*1.5');
      const up='[data-direction=up]';
      const action='.jump-expedition';
      await press(up,hero+'.position.z>9');
      assert.ok(await evaluate(hero+'.position.z<=9.56'));
      for(let j=0;j<3;j++){
        if(j)await press(up,hero+'.position.z>'+(8+j*4));
        await until('document.querySelector(".jump-expedition").classList.contains("is-ready")');
        await press(action);
        await until(scene+'.getTransformNodeByName("m0_beam'+j+'").isEnabled()');
      }
      assert.ok(await evaluate(hero+'.position.y>.35'));
      await screenshot('bridge-touch');
      await press(up,'questStatus.textContent.includes("Этап пройден")');
    }
    if(i===9){
      await send('Input.dispatchKeyEvent',{type:'keyDown',key:'d',code:'KeyD'});
      await until(hero+'.position.x>2');
      await send('Input.dispatchKeyEvent',{type:'keyUp',key:'d',code:'KeyD'});
      await send('Input.dispatchKeyEvent',{type:'keyDown',key:'w',code:'KeyW'});
      await until('document.querySelector(".jump-expedition").classList.contains("is-ready")');
      await send('Input.dispatchKeyEvent',{type:'keyUp',key:'w',code:'KeyW'});
      await send('Input.dispatchKeyEvent',{type:'keyDown',key:'e',code:'KeyE'});
      await send('Input.dispatchKeyEvent',{type:'keyUp',key:'e',code:'KeyE'});
      await until('!'+hero+'.isEnabled()');
      await send('Input.dispatchKeyEvent',{type:'keyDown',key:'a',code:'KeyA'});
      await until(scene+'.getTransformNodeByName("model-city_car_taxi").position.x<0');
      await send('Input.dispatchKeyEvent',{type:'keyUp',key:'a',code:'KeyA'});
      await screenshot('genre-taxi');
    }
    await press('#back');
    if(i===1){
      assert.deepEqual(await evaluate('webRotation'),['landscape','unlock']);
      await evaluate('delete screen.orientation.lock;delete screen.orientation.unlock');
    }
    if(i===3){
      assert.deepEqual(await evaluate('rotation'),[true,false]);
      await evaluate('delete window.IgrolabOrientation');
    }
    await until('document.querySelector("#game").hidden && !document.querySelector("main").hidden');
    assert.equal(await evaluate('document.querySelector("#recent button").textContent'),text);
    await reset();
  }
  assert.equal(await evaluate('document.querySelectorAll("#recent span").length'),8);
  await press('#recent button');
  await until(ready);
  await press('#back');
  await press('#recent [aria-label]');
  await press('#removeGame button[autofocus]');
  await until('!removeGame.open && document.querySelectorAll("#recent span").length===8');
  await press('#recent [aria-label]');
  await press('#removeGame button[value=remove]');
  await until('!removeGame.open && document.querySelectorAll("#recent span").length===7');
  await press('footer a');
  await until('location.pathname.endsWith("credits.html") && document.body.innerText.length>100');
  await send('Page.navigate',{url:url+'offline.html'});
  await until('document.querySelectorAll("#recent span").length===7');
  await press('#connect');
  await until('!!document.querySelector("#arcadeGrid .game-card")');
  console.log('Пройдены 20 заданий, касания, стрелки, сброс, история, удаление, авторы, переход в студию.');
}
