import assert from 'node:assert/strict';
import { makeDemoGame } from './game-spec.mjs';
import { playableLevel } from './public/level.mjs';

export async function checkValley({send, evaluate, until, screenshot, pause},publication) {
  const idea = 'Хочу быть лисёнком в ночном лесу. Соберу пять кристаллов, получу ключ и открою замок. Хочу секретный путь через пещеру.';
  const gameSpec = publication?.game || makeDemoGame(idea);
  const level = playableLevel(gameSpec);
  const hero = "BABYLON.EngineStore.LastCreatedScene.getTransformNodeByName('hero').position";
  const open = async () => {
    await evaluate('openGameModal('+JSON.stringify({gameSpec,title:gameSpec.title,badge:'3D · Приключение',publicationId:publication?.id})+'); void 0');
    await until("document.getElementById('questStatus').textContent.includes('/5') || document.getElementById('questStatus').textContent.includes('ворота')");
    await pause(350);
  };
  const close = async () => {
    await evaluate("document.getElementById('modalCloseBtn').click()");
    await until("BABYLON.EngineStore.Instances.length === 0");
  };
  const key = (k,on) => send('Input.dispatchKeyEvent',{type:on?'keyDown':'keyUp',key:k,code:'Key'+k.toUpperCase(),windowsVirtualKeyCode:k.toUpperCase().charCodeAt(0)});
  async function move(axis,to) {
    const pos = hero+'.'+axis;
    // Account for key-up latency when the renderer is under load.
    for(let correction=0;correction<4;correction++){
      const diff = to - await evaluate(pos);
      if(Math.abs(diff)<.52) return;
      const k=axis==='x' ? (diff>0?'a':'d') : (diff>0?'s':'w');
      await key(k,true);
      try { await until(pos + (diff>0?' >= ':' <= ') + (to-Math.sign(diff)*.28)); }
      finally { await key(k,false); }
    }
    assert.ok(Math.abs(to-await evaluate(pos))<.8,'Контрольная точка '+axis+'='+to);
  }
  async function touch(selector,on) {
    const p = await evaluate("(()=>{const r=document.querySelector("+JSON.stringify(selector)+").getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()");
    await send('Input.dispatchTouchEvent',{type:on?'touchStart':'touchEnd',touchPoints:on?[p]:[]});
  }
  await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
  await send('Emulation.setTouchEmulationEnabled',{enabled:true});
  await open();
  assert.equal(await evaluate("BABYLON.EngineStore.LastCreatedScene.animationGroups.length"),3);
  assert.ok(await evaluate("!!BABYLON.EngineStore.LastCreatedScene.getTransformNodeByName('model-castle')"));
  await screenshot('valley-mobile');
  if(await evaluate("!!window.speechSynthesis")){
    await evaluate("speechSynthesis.speak=voice=>{window.readGoal=[voice.lang,voice.text]};void 0");
    await touch('.valley-speak',true); await touch('.valley-speak',false);
    await until("window.readGoal?.[0]==='ru-RU' && readGoal[1].includes(document.getElementById('questStatus').textContent)");
    await evaluate("delete speechSynthesis.speak");
    console.log('Долина: озвучивание получило текущую цель и язык.');
  }
  await touch('[data-direction=up]',true);
  await until(hero+'.z < 24');
  await touch('[data-direction=up]',false);
  await until("document.getElementById('questStatus').textContent.includes('1/5')");
  for (const point of level.items.slice(1,3)) {
    await move('x',point.x);
    await move('z',point.z);
  }
  await screenshot('valley-fork');
  await move('x',-10);
  await move('z',0);
  await until("document.getElementById('questGoal').textContent.includes('с тобой')");
  await screenshot('valley-cave');
  await move('z',-6);
  for (const point of level.items.slice(3)) {
    await move('x',point.x);
    await move('z',point.z);
  }
  await move('x',0);
  await move('z',-19);
  await until("document.querySelector('.valley-action').textContent==='Взять ключ'");
  await screenshot('valley-keeper');
  await touch('.valley-action',true); await touch('.valley-action',false);
  await until("document.getElementById('questStatus').textContent.includes('ворота')");
  await close();
  await open();
  await until("document.getElementById('questStatus').textContent.includes('ворота')");
  await move('z',-26);
  await until("document.querySelector('.valley-action').textContent==='Открыть ворота'");
  await touch('.valley-action',true); await touch('.valley-action',false);
  await until("document.getElementById('questStatus').textContent.includes('Тайный финал')");
  await pause(1200);
  await screenshot('valley-ending');
  await close();
  await send('Emulation.setTouchEmulationEnabled',{enabled:false});
  await send('Emulation.setDeviceMetricsOverride',{width:1280,height:800,deviceScaleFactor:1,mobile:false});
  await open(); await screenshot('valley-desktop'); await close();
  await send('Network.enable');
  await send('Network.setBlockedURLs',{urls:['*fox.glb']});
  try {
    await open();
    assert.equal(await evaluate("BABYLON.EngineStore.LastCreatedScene.animationGroups.length"),0);
    await move('z',23);
    await until("document.getElementById('questStatus').textContent.includes('1/5')");
    await close();
  } finally { await send('Network.setBlockedURLs',{urls:[]}); }
  // Four play sessions above plus six reopens. Each close must release the engine.
  for(let i=0;i<6;i++) {
    await open();
    assert.equal(await evaluate("BABYLON.EngineStore.Instances.length"),1);
    await close();
  }
  console.log('Долина: сенсорный ввод, пещера, ключ, сохранение, ворота, резервная модель и десять запусков проверены.');
}
