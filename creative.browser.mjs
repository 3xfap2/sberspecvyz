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
  await press('.block-dialog [data-loop]');await pause(350);
  await until("[...document.querySelectorAll('.blocklyBlockCanvas .blocklyText')].some(el=>el.textContent.includes('иначе'))");
  await pick('рядом',2);
  await screenshot('blockDrone');
  await press('.block-dialog [data-run]');
  await until("activeGame?.gameSpec?.blocks?.length===2");
  assert.equal(await evaluate("activeGame.gameSpec.blocks[1][2]"),'frost');
  assert.deepEqual(await evaluate("activeGame.gameSpec.blocks[1].slice(3)"),[2,'moving','bounce','spin']);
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
  const {buildMissions}=await import('./public/missions.mjs');
  const game={...buildMissions('Почини маяк у океана'),season:'campaign',
    program:{v:1,code:'let n=0;function setup(){arena(30);spawn("guide","buddy",-1,1,1.8);spawn("lamp","lamp",1,1,1.5);focus("guide");hint("Спроси капитана");}function tick(){if(n==0&&near("guide",2)&&action){n=1;focus("lamp");hint("Зажги маяк");}else if(n==1&&near("lamp",2)&&action){win("Свет!");}}',
      test:['guide','lamp'].map(to=>({to,press:true,wait:0}))},
    director:{cast:[{id:'guide',role:'npc',lines:['Капитан','Корабль ждёт!','Что делать?','Подними фонарь.']}],
      question:'Куда отправишься?',paths:[{label:'К рыбакам',task:'trade',story:'Найди ракушки.',ending:'Гавань открылась!'},
        {label:'В лес',task:'garden',story:'Посади тыкву.',ending:'Пора собирать урожай!'}]}};
  await size(390,830,true);
  await evaluate("upsertDraft('Гавань',{game:"+JSON.stringify(game)+",source:'ai'}).then(d=>openDraftEditor(d.id));void 0");
  await until("!document.getElementById('editBlocks').hidden");
  await press('#editBlocks');await until("document.querySelector('.block-dialog [data-run]')?.disabled===false");
  await press('.block-dialog [data-run]');
  await until("activeGame?.gameSpec?.blockChapter?.length===1");
  await size(870,450,true);
  await until("questStatus.textContent.includes('Спроси капитана')");
  await press('.jump-expedition');
  await until("document.querySelector('.mission-chat .question')");
  await press('.mission-chat .question');
  await until("document.querySelector('.mission-chat .speech').textContent==='Подними фонарь.'");
  await screenshot('directorTalk');
  await press('.jump-expedition');
  await until("document.querySelector('.story-choice')?.textContent==='К рыбакам'");
  await screenshot('directorChoice');
  await press('.story-choice');
  await until("document.querySelector('#questGoal').textContent.includes('Найди ракушки')");
  assert.equal(await evaluate('loadDrafts()[0].gameSpec.program.code'),game.program.code);
  console.log('ИИ-черновик сохранён с этапом Blockly. Диалог и переход по первому выбору работают.');
  await size(390,830,true);
  await evaluate(`{
    document.getElementById('cloudProgram').hidden=false;
    const original=window.fetch;
    window.orders=[];
    window.fetch=(url,options)=>{
      if(url!=='/api/v1/game-specs')return original(url,options);
      orders.push(JSON.parse(options.body).useCloud===true);
      return Promise.resolve(Response.json({error:{message:'Пробная правка'}},{status:422}));
    };
  }`);
  await press('#reviseQuest');
  await press('#programCloud');
  await press('#programCancel');
  await press('#reviseQuest');
  assert.equal(await evaluate("document.getElementById('programCloud').checked"),false);
  await evaluate("programChange.value='Добавь фонарь'");
  await press('#programCloud');
  for(let i=1;i<=2;i++){
    await press('#programEdit [type=submit]');
    await until("orders.length==="+i+" && !programSubmit.disabled");
  }
  assert.deepEqual(await evaluate('orders'),[true,false]);
  console.log('Правка с ИИ требует отдельного согласия после отмены и при повторной попытке.');
}
