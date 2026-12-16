import assert from 'node:assert/strict';
import { makeDemoGame } from './game-spec.mjs';

export async function checkExpedition({send,evaluate,until,screenshot,pause}) {
  const scene='BABYLON.EngineStore.LastCreatedScene';
  for(const [name,template,width] of [['Экспедиция','expedition',390],['Авиаслалом','flight',1280]]) {
    await send('Emulation.setDeviceMetricsOverride',{width,height:width===390?844:800,deviceScaleFactor:1,mobile:width===390});
    await send('Emulation.setTouchEmulationEnabled',{enabled:width===390});
    const prompt=await evaluate("[...document.querySelectorAll('[data-example]')].find(el=>el.textContent==='"+name+"').dataset.example");
    const gameSpec=makeDemoGame(prompt);
    assert.equal(gameSpec.template,template);
    gameSpec.world.route='straight';
    await evaluate('openGameModal('+JSON.stringify({gameSpec,title:gameSpec.title,badge:'3D'})+'); void 0');
    await until("/(Маяк|Кольцо) 1 из/.test(document.querySelector('#questStatus').textContent)");
    const count="document.querySelector('#questStatus').textContent";
    const tiles=scene+".meshes.filter(m=>m.name==='country').length";
    assert.ok([9,25].includes(await evaluate(tiles)));
    if(width===390) {
      const touch=async (selector,type)=>{
        const point=await evaluate("(()=>{const r=document.querySelector('"+selector+"').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()");
        await send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchStart'?[point]:[]});
      };
      const ground=await evaluate(scene+".getTransformNodeByName('hero').position.y");
      await touch('.jump-expedition','touchStart');
      await touch('.jump-expedition','touchEnd');
      await until(scene+".getTransformNodeByName('hero').position.y>"+(ground+.18));
      await touch('[data-direction=up]','touchStart');
      await until(count+".includes('2 из')");
      await touch('[data-direction=up]','touchEnd');
    } else {
      await send('Input.dispatchKeyEvent',{type:'keyDown',key:'w',code:'KeyW',windowsVirtualKeyCode:87});
      await until(count+".includes('2 из')");
      await send('Input.dispatchKeyEvent',{type:'keyUp',key:'w',code:'KeyW',windowsVirtualKeyCode:87});
    }
    await pause(250);
    // The next ring can be 80 m ahead. The decorative cliffs must sit beyond it.
    assert.ok(await evaluate(`(() => {
      const points=${scene}.getMeshByName('painted-horizon').getVerticesData('position');
      for(let i=0;i<points.length;i+=3)if(Math.hypot(points[i],points[i+2])<100)return false;
      return true;
    })()`));
    if(template==='flight')assert.ok(await evaluate(scene+".getTransformNodeByName('beacon-1').isEnabled()"));
    await screenshot('check-'+template);
    assert.ok([9,25].includes(await evaluate(tiles)));
    await evaluate("document.getElementById('modalCloseBtn').click()");
    await until("!document.querySelector('.expedition-arrow,.jump-expedition')");
    await until("BABYLON.EngineStore.Instances.length===0");
  }
  await send('Emulation.setTouchEmulationEnabled',{enabled:false});
  await send('Emulation.setDeviceMetricsOverride',{width:1440,height:980,deviceScaleFactor:1,mobile:false});
  console.log('Edge: экспедиция, прыжок, движение касанием, самолёт, кольцо, выгрузка сцен.');
}
