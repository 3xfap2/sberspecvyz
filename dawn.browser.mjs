import assert from 'node:assert/strict';

// node browser-check.mjs --program --dawn. Uses the stored game, no AI calls.
export async function checkDawn({evaluate,send,until,pause,screenshot,url}){
  const {default:game}=await import('./public/dawn.mjs');
  const {createProgram}=await import('./public/game-program.mjs');
  const sim=createProgram(game.program.code);
  await evaluate("location.hash='dawn'");
  const pos="BABYLON.EngineStore.LastCreatedScene?.getTransformNodeByName('hero')?.position";
  await until("typeof BABYLON!=='undefined'&&!!"+pos);
  const key=(name,down)=>send('Input.dispatchKeyEvent',{type:down?'keyDown':'keyUp',key:name,code:'Key'+name.toUpperCase()});
  const {driver}=await import('./tour.browser.mjs');
  const {press:click,size}=driver({evaluate,send,until,pause,screenshot});
  await pause(900);
  await screenshot('dawn-start');
  for(const step of game.program.test){
    const goal=sim.objects.get(step.to);
    const held=new Set();
    const start=Date.now();
    let shot=false;
    for(;;){
      const [x,z]=await evaluate('['+pos+'.x,'+pos+'.z]');
      const dx=goal.x-x,dz=goal.z-z;
      const wanted=new Set();
      if(Math.abs(dx)>(game.dialogue[step.to]?1.7:.84))wanted.add(dx>0?'d':'a');
      if(Math.abs(dz)>(game.dialogue[step.to]?1.7:.84))wanted.add(dz>0?'w':'s');
      for(const k of held)if(!wanted.has(k)){await key(k,false);held.delete(k);}
      for(const k of wanted)if(!held.has(k)){await key(k,true);held.add(k);}
      if(!wanted.size)break;
      if(!shot&&Math.hypot(dx,dz)<10&&['mira','asya','west','pend','clock'].includes(step.to)){shot=true;await screenshot('dawn-near-'+step.to);}
      if(Date.now()-start>42000)throw Error('timeout '+step.to+' '+x+','+z);
      await pause(65);
    }
    await pause(120);
    if(step.press){await key('e',true);await pause(70);await key('e',false);}
    await pause(300);
    console.log(step.to,await evaluate("questStatus.textContent"));
    if(game.dialogue[step.to]){
      await until("!!document.querySelector('.mission-chat:not([hidden]) .question')");
      await screenshot('dawn-'+step.to);
      await click('.mission-chat .question',0,false);
      assert.equal(await evaluate("document.querySelector('.mission-chat .speech').textContent"),game.dialogue[step.to][3]);
      if(step.to==='mira')await screenshot('dawn-answer');
    }
    if(['lev','book','south','heart'].includes(step.to))await screenshot('dawn-next-'+step.to);
    if(step.to==='clock'){await pause(2200);await screenshot('dawn-rise');}
    await pause(step.wait*1000);
  }
  await until("questStatus.dataset.won==='true'");
  await screenshot('dawn-end');
  await size(844,390,true);
  await click('#gameMenu',0,false);await pause(550);
  await click('#restartQuest');
  if(await evaluate("document.querySelector('.modal-dialog').scrollTop>5"))await click('#gameMenu',0,false);
  await until("questStatus.textContent.includes('Часовщица')");
  await pause(800);
  await screenshot('dawn-mobile');
  await click('#modalCloseBtn',0,false);
  await send('Page.navigate',{url:url+'offline.html'});
  await until("document.querySelectorAll('#options button').length>=10");
  await evaluate("document.querySelector('textarea').value='Футбол. Убей всех';void 0");
  await click('#start');
  await until("document.querySelector('#feedback').textContent.includes('грубых')");
  assert.equal(await evaluate("document.querySelector('#game').hidden"),true);
  await evaluate("document.querySelector('textarea').value='Футбол';void 0");
  await click('#start');
  await until("document.querySelector('#questStatus').textContent.includes('тайм')");
  console.log('Offline filter OK');

}
