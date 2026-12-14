import assert from 'node:assert/strict';
import {driver} from './tour.browser.mjs';

export async function checkCreative({send,evaluate,until,pause,screenshot}){
  assert.ok(process.argv.includes('--program'),'Run with --program --creative');
  await evaluate("gameApi('session',{action:'register',login:'СтудияТест',password:'Игролаб1'}).then(async data=>{await enterAccount(data);syncUserHeader();openWorkspace('cabinet','create','Робот на Луне')})");
  await until("document.getElementById('ideaPlan').textContent.length>0");
  const {press,size}=driver({evaluate,pause,until,screenshot,send});
  await size(390,830,true);
  await pause(950); await press('#drawHero summary');await until("document.getElementById('drawHero').open");
  for(const key of ['hero','enemy','item','decor']){
    await press('#drawHero [data-type="'+key+'"]');
    await press('#artExample');
  }
  await evaluate("document.querySelector('.art-types').scrollIntoView({block:'center',behavior:'instant'})");await pause(200);await screenshot('art4');
  await press('#openBlocks');await until("document.querySelector('.block-dialog [data-add]')?.disabled===false");await pause(300);

  await screenshot('blocks1');
  await press('.block-dialog [data-add]');await pause(400);await screenshot('blocks2');
  async function pick(text,option){
    const point=await evaluate(`(()=>{const r=[...document.querySelectorAll('.blocklyText')].find(x=>x.textContent.includes('${text}')).getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`);
    await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});await pause(120);
    await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await pause(320);
    await press('.blocklyDropDownDiv .blocklyMenuItem:nth-child('+option+')');await pause(240);
  }
  await pick('звёзды',2);
  await press('.block-dialog [data-remove]');
  await press('.block-dialog [data-run]');

  await until("activeGame?.gameSpec?.blocks?.length===1");
  assert.equal(await evaluate("activeGame.gameSpec.blocks[0][0]"),'key');await size(850,420,true);await pause(1500);await screenshot('blockGame');
  await evaluate("document.getElementById('reviseQuest').click()");
  await size(390,820,true);
  await press('.block-dialog [data-add]');await pause(350);
  await pick('друга',5);await screenshot('blockBoss');
  await press('.block-dialog [data-run]');
  await until("activeGame?.gameSpec?.blocks?.length===2");
  assert.equal(await evaluate("activeGame.gameSpec.blocks[1][2]"),'frost');
  await evaluate("document.getElementById('modalCloseBtn').click();openDraftEditor(loadDrafts()[0].id)");
  await press('#editArt');await press('dialog .art-types [data-type=decor]');await press('dialog [data-art=clear]');
  await press('dialog .creative-actions button');
  await until("activeGame && !activeGame.sprites?.decor && !!activeGame.sprites?.enemy");
  await evaluate("document.getElementById('modalCloseBtn').click();openWorkspace('cabinet','create');document.getElementById('cabIdeaInput').value='Ледяной страж';document.getElementById('cabIdeaInput').dispatchEvent(new Event('input'))");
  for(const k of ['enemy','item','decor'])await evaluate(`document.querySelector('#drawHero [data-type=${k}]').click();document.getElementById('artExample').click()`);
  await pause(900); await press('#cabCreateSubmit');await until("activeGame?.gameSpec?.title==='Ледяной страж'");
  await size(870,450,true);await until("activeGame?.gameSpec?.title==='Ледяной страж' && !!window.BABYLON?.EngineStore.LastCreatedScene?.getTransformNodeByName('pixel-enemy')");
  await pause(1300);await screenshot('bossArt');

  await send('Page.reload',{ignoreCache:true});
  await until("typeof loadDrafts==='function' && loadDrafts().length===2");
  assert.deepEqual(await evaluate('loadDrafts().map(d=>[d.version,!!d.art,!!d.sprites?.decor,!!d.sprites?.enemy,d.gameSpec.blocks?.length||0])'),
    [[1,false,true,true,0],[2,true,false,true,2]]);
  console.log('Blockly, редактирование, четыре рисунка и сохранение после перезагрузки пройдены.');
}
