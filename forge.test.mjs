import { estimateOutput } from './payments.mjs';
import dawn from './public/dawn.mjs';
import { buildMissions } from './public/missions.mjs';
import { districtAnimal } from './public/districts.mjs';
import { heroNames } from './public/heroes.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { kitchenDemo, writeGame } from './forge.mjs';
import { createProgram, verifyProgram, isCarried, walkTo } from './public/game-program.mjs';
import { makeDemoGame, parseGame } from './game-spec.mjs';
import {createRun,routeFor} from './public/season.mjs';
import {simulate,assess} from './world/assessment.mjs';
import {comparePlan,plan} from './public/plan.mjs';

test('Игровая площадка, движение объектов, их размер и касание ограничены интерпретатором',()=>{
  const code='function setup(){arena(60);spawn("a","ball",59,0,1);spawn("b","pad",60,0,1);resize("a",2);hint("Доедь до края");}function tick(){seek("a",70,0,10);if(touch("a","b",0.2))win("Готово!");}';
  const g=createProgram(code);
  assert.equal(g.radius,60);
  assert.equal(g.objects.get('a').scale,2);
  g.step(0,0,false,.05);
  assert.equal(g.objects.get('a').x,59.5);
  assert.equal(g.ended,'');
  g.step(0,0,false,.05);
  assert.equal(g.ended,'win');
  assert.throws(()=>createProgram(code.replace('arena(60)','arena(61)')));
  assert.throws(()=>createProgram(code.replace('70,0,10','70,0,21')).step(0,0,false,.05));
  assert.throws(()=>createProgram(code.replace('resize("a",2)','resize("a",4)')));
  const objects=Array.from({length:81},(_,i)=>'spawn("o'+i+'","ball",0,0,1);').join('');
  assert.throws(()=>createProgram('function setup(){'+objects+'hint("Проверка");}function tick(){}'),/80/);
});

test('Праздник друзей связывает матч, приглашения и гостей в кафе',()=>{
  const game=buildMissions('Футбол · Курьер · Кафе',null,'hard');
  assert.match(game.story,/гола.*приглашения.*обед/);
  const p=createProgram(game.program.code);
  assert.equal(districtAnimal('space',p),null);
  assert.equal(districtAnimal('forest',p),'hero_bunny');
  const guests=[1,2,3].map(i=>p.objects.get('m2_guest'+i));
  assert.ok(guests.every(g=>!g.visible));
  function act(){
    const {x,z}=p.focus;
    Object.assign(p.state,{x,z});
    p.step(0,0,false,.05);
    assert.equal(p.inReach,p.focus);
    p.step(0,0,true,.05);
  }
  for(let tries=0;tries<3&&p.focus.id==='m0_ball';tries++){
    act();
    for(let i=0;i<31;i++)p.step(0,0,false,.05);
  }
  assert.match(p.hint,/болельщиков/);
  act();
  for(let i=1;i<=3;i++){
    assert.ok(guests.every(g=>!g.visible));
    assert.ok(p.hint.includes('приглашение №'+i));
    act();
  }
  p.step(0,0,false,.05);
  assert.ok(guests.every(g=>g.visible));
  assert.match(p.hint,/Три гостя/);
  act();act();act();
  assert.equal(p.ended,'win');
  assert.match(p.hint,/Праздник/);
});

const demo=kitchenDemo('Пиццерия в городе',null,'normal');
const director={
  question:'Как вернём свет в гавань?',
  paths:[
    {label:'Позвать рыбаков',task:'trade',story:'Обменяй ракушки на лампу.',ending:'Рыбаки подали сигнал. Все лодки дома!'},
    {label:'Проложить путь',task:'lantern',story:'Зажги огни вдоль тропы.',ending:'Капитан нашёл путь по твоим огням!'}
  ],
  boss:{name:'Облачный великан',kind:'storm',story:'Помоги вернуть ветер в паруса.',first:'hold',second:'circle',third:'dash'},
  cast:[{role:'npc',id:'beacon',lines:['Искра','Я потеряла фонарь.','Чем помочь?','Вернись к кораблю и выбери путь.']},
    {role:'item',id:'ship'},{role:'decor',id:'arch'}]
};
const request='Хочу диалог, развилку и босса';
test('ИИ: выбор меняет задание и финал. Обе ветки проходят через Blockly и три фазы босса',async()=>{
  const scene={...example,director,code:example.code.replace('setup(){','setup(){spawn("arch","tree",-5,4,3);').replace('"beacon","crystal"','"beacon","buddy"')};
  const source=mock([scene,{critical:'none',fixes:[],reason:'Проверено'}]);
  const drawings=['hero','enemy','item','decor'];
  const game=await writeGame({...source,prompt:request,drawings});
  assert.ok(game);
  assert.deepEqual(source.messages[0].drawings,drawings);
  assert.deepEqual(source.messages[1].campaign.choices,['trade','lantern']);
  assert.ok(comparePlan(plan(request,null,'normal'),game).filter(f=>f.label==='Сюжет').every(f=>f.verified));
  const withRules={...game,blockChapter:[['shell',2,'pup',2,'close','grow','wave']]};
  assert.deepEqual(parseGame(withRules),withRules);
  assert.deepEqual(routeFor(withRules),[null,['lantern'],'blocks',['storm']]);
  assert.equal((await assess(withRules)).alternate.outcome,'win');
  for(const [i,p] of director.paths.entries()){
    const run=createRun(withRules),journal=[];
    function tick(...args){journal.push(args);run.step(...args);}
    for(let n=0;n<4;n++){
      assert.equal(run.index,n);
      if(n===1)assert.equal(run.stage.story,p.story);
      if(n===3)assert.match(run.stage.program.code,/sin\(t\*3\)/);
      await simulate(run.stage.program,'reference',({dx,dz,action,dt})=>tick(dx,dz,action,dt));
      if(!n)assert.deepEqual(run.fork,director.paths.map(p=>p.label));
      if(n<3){assert.equal(run.waiting,true);tick(i?0:-1,0,true,.05);}
    }
    const replay=createRun(parseGame(JSON.parse(JSON.stringify(withRules))));
    for(const args of journal)replay.step(...args);
    assert.equal(replay.ended,'win');assert.equal(replay.hint,p.ending);assert.equal(run.hint,p.ending);
  }
});
test('ИИ: непроходимый диалог, чужой id, небезопасные строки и пропущенные требования отклоняются до рецензии',async()=>{
  for(const value of [undefined,{...director,paths:director.paths.slice(1)},{...director,paths:[director.paths[0],director.paths[0]]},
    {...director,question:'https://test.com'}, {...director,boss:{...director.boss,first:'run()'}},
    {...director,cast:[{...director.cast[0],id:'unknown'}]},{...director,cast:[director.cast[0]]}]){
    const scene={...example,director:value,code:example.code.replace('focus("ship");}', 'focus("beacon");}')};
    const source=mock([scene,{critical:'none',fixes:[],reason:''}]);
    assert.equal(await writeGame({...source,prompt:request}),null);
    assert.equal(source.messages.length,1);
  }
});
const example={
  title:'Космическая стройка',theme:'space',hero:'robot',story:'Построй маяк и вернись к кораблю.',
  code:`let fuel=0;
function setup(){
  spawn("ship","ring",0,3,2);
  spawn("beacon","crystal",5,7,3);hide("beacon");
  hint("Подойди к кольцу за энергией");focus("ship");
}
function tick(){
 if(near("ship",1) && fuel==0){fuel=1;show("beacon");focus("beacon");}
 if(fuel==1 && action && near("beacon",1)){fuel=2;lift("beacon",2);score(10);focus("ship");}
 if(fuel==2 && near("ship",1))win("Готово!");
}`,
  test:['ship','beacon','ship'].map(to=>({to,press:to==='beacon',wait:0})),
};
test('Хранитель в одной ветке без общего босса и лишнего футбольного матча',async()=>{
  const paths=[{...director.paths[0],task:'storm'},director.paths[1]];
  const scene={...example,director:{question:director.question,paths,boss:null,cast:[]},
    stages:[{tasks:['football'],time:'day',weather:'clear',story:'Матч'}]};
  const game=await writeGame({...mock([scene,{critical:'none',fixes:[],reason:''}]),prompt:'Помоги хранителю или зажги огни'});
  assert.equal(game.director.paths[0].task,'storm');
  assert.equal(game.stages,undefined);
  assert.equal((await assess(game)).alternate.outcome,'win');
});
function mock(responses){
  const messages=[];
  return {messages, key:'test',model:'fake',prompt:'Построй маяк в космосе',difficulty:'normal',router:{timeout:2000,retries:0},
    async fetcher(url,options){
      assert.equal(url,'https://openrouter.ai/api/v1/chat/completions');
      const body=JSON.parse(options.body);
      messages.push(JSON.parse(body.messages[1].content));
      return Response.json({choices:[{finish_reason:'stop',message:{content:JSON.stringify(responses.shift())}}]});
    }};
}
test('Локальное исправление разделителей и анимации сохраняет строки, маршрут и результат игры',async()=>{
  const ok={critical:'none',fixes:[],reason:'да'};
  const broken=example.code.replace('fuel=2;lift("beacon",2);score(10);','fuel=2 lift("beacon",12+t) resize("beacon",4) hint("a=1 focus(x)") score(10);');
  assert.notEqual(broken,example.code);
  const config=mock([{...example,code:broken},ok]);
  const game=await writeGame(config);
  assert.equal(config.messages.length,2);
  assert.deepEqual(parseGame(game),game);
  assert.match(game.program.code,/max\(-1,min\(12,12\+t\)\)/);
  assert.ok(game.program.code.includes('hint("a=1 focus(x)")'));
  assert.equal(game.program.code,config.messages[1].game.program.code);
  assert.deepEqual(game.program.test,example.test);
  const other=await writeGame(mock([example,ok]));
  assert.notEqual(game.world.seed,other.world.seed);
  const edit=mock([{...example,code:example.code.replace('score(10)','score(20)')},ok]);
  const updated=await writeGame({...edit,prompt:'Дай 20 очков',current:game});
  assert.equal(updated.world.seed,game.world.seed);
  assert.match(updated.program.code,/score\(20\)/);
  assert.match(game.program.code,/score\(10\)/);
  assert.equal(await writeGame(mock([null,null])),null);
});
test('Часовщица. Локально восстанавливаются команды и два выхода за предел высоты',async()=>{
  const code=dawn.program.code.replace('1+u*8.6','1+u*12').replace('3+u*7.7','3+u*13').replaceAll(';focus(', ' focus(');
  assert.throws(()=>verifyProgram({...dawn.program,code}),SyntaxError);
  const cfg=mock([{...example,code,test:dawn.program.test},{critical:'none',fixes:[],reason:''}]);
  const game=await writeGame({...cfg,longPlay:true});
  assert.equal(cfg.messages.length,2);
  assert.equal(verifyProgram(game.program).steps,17);
  assert.equal(game.program.code.split('max(-1,min(12,').length-1,2);
  assert.deepEqual(game.program.test,dawn.program.test);
});

test('Отказ рецензента и ошибки не вызывают второй заказ игры',async()=>{
  for(const first of [null,{...example,code:'bad()'},{...example,code:example.code.replace('function setup(){','function setup(){arena(61);')},{...example,code:example.code.replace('score(10)','fetch("test")')}]){
    const cfg=mock([first,example,{critical:'none',fixes:[],reason:''}]);
    assert.equal(await writeGame(cfg),null);
    assert.equal(cfg.messages.length,1);
  }
  const rejected=mock([example,{critical:'unsafe',fixes:[],reason:'Небезопасно'},example,{critical:'none',fixes:[],reason:''}]);
  assert.equal(await writeGame(rejected),null);
  assert.equal(rejected.messages.length,2);
  let calls=0;
  const cfg=mock([]);
  cfg.router.retries=2;
  cfg.fetcher=async()=>{calls++;return new Response('',{status:504});};
  await assert.rejects(writeGame(cfg),/Сервис генерации недоступен/);
  assert.equal(calls,1);
});

test('Изоляция. Чужие вызовы, команды вне API, циклы, превышения лимита и невозможный маршрут',()=>{
  for(const expr of ['document.title;', 'fetch("x");', 'while(1){}','tick();','this;', 'x=0;', 'let x=2;', 'hint("test"+"test");','score(1/0);','hint("test");'.repeat(500)]){
    const code=example.code.replace('hint("Подойди к кольцу за энергией");',expr);
    assert.throws(()=>createProgram(code),expr);
    assert.equal(parseGame({...demo,program:{...demo.program,code}}),null);
  }
  assert.throws(()=>verifyProgram({v:1,code:example.code,test:example.test.slice(0,2)}));
  assert.equal(parseGame({...demo,program:undefined}),null);
  assert.equal(parseGame({...demo,program:{...demo.program,v:2}}),null);
});
test('Локальные заказы. Столкновения, 1..6 заказов и правки',()=>{
  for(let n=1;n<=6;n++){
    const game=kitchenDemo('Пиццерия '+n+' заказов',null,'easy');
    assert.equal(verifyProgram(game.program).steps,n*3);
    const session=createProgram(game.program.code);
    for(let i=0;i<60;i++)session.step(0,1,false,.05);
    assert.ok(session.state.z<9);
    const next=kitchenDemo('Сделай ночь и героя роботом',game,'easy');
    assert.equal(next.world.time,'night');
    assert.equal(next.hero,'robot');
    assert.equal(next.program.test.length,n*3);
  }
});
test('Все герои выбираются по имени и переживают загрузку и правку мира',()=>{
  assert.equal(Object.keys(heroNames).length,100);
  for(const [id,name] of Object.entries(heroNames)){
    const game=makeDemoGame(name+' ищет четыре ключа в лесу');
    assert.equal(game?.hero,id,name);
    assert.deepEqual(parseGame(JSON.parse(JSON.stringify(game))),game);
    assert.equal(makeDemoGame('Сделай ночь и снег',game).hero,id,name);
  }
  assert.equal(parseGame({...demo,hero:'randomModel'}),null);
});
test('Главный герой, второстепенные персонажи и роли из контекста',()=>{
  for (const [phrase,id] of [
    ['Спаси волка, играю за панду','panda'],['Хочу быть динозавром','trex'],
    ['Волк гонится за кроликом','wolf'],['Замени лису на панду','panda'],
    ['Водолаз ищет акулу','diver'],['Пенёк в лесу, я буду волком','wolf'],
    ['Космонавт помогает роботу','astronaut'],['Хочу гонку по городу','racer'],
    ['Собираю урожай на ферме','farmer'],['Хочу играть в футбол','footballer'],
    ['Прыжки по льдинам за пингвина','penguin'],['Я управляю щенком','shibainu'],
  ]) assert.equal(makeDemoGame(phrase).hero,id,phrase);
  assert.equal(demo.hero,'chef');
  assert.equal(kitchenDemo('Панда открывает пиццерию',null,'easy').hero,'panda');
  assert.equal(kitchenDemo('Замени повара на дракона',demo,'easy').hero,'dragon');
  assert.equal(makeDemoGame('Добавь друга робота',makeDemoGame('Волк в лесу')).hero,'wolf');
  assert.notEqual(makeDemoGame('Спаси лису в лесу').hero,'fox');
  assert.notEqual(makeDemoGame('Спаси волка в лесу').hero,'wolf');
});
test('Игрок явно выбрал дракона, даже если модель предложила другого героя',async()=>{
  const config=mock([example,{critical:'none',fixes:[],reason:'да'}]);
  const game=await writeGame({...config,prompt:'Играю за дракона в космосе'});
  assert.equal(config.messages[0].heroes.dragon,'Дракон');
  assert.equal(game.hero,'dragon');
  assert.equal(config.messages[1].game.hero,'dragon');
});

test('Короткая проходимая сцена получает продолжение без повторной генерации',async()=>{
  const game=buildMissions('Пройди лабиринт, зажги фонари и сыграй мелодию');
  const longer={...example,code:game.program.code,test:game.program.test,stages:[
    {tasks:['trade','bridge','lighthouse'],story:'Проведи корабль к маяку.',time:'night',weather:'fog'},
    {tasks:['solar','town','lantern'],story:'Верни свет на набережную.',time:'day',weather:'clear'}
  ]};
  const short=mock([example,{critical:'none',fixes:[],reason:''}]);
  const extended=await writeGame({...short,longPlay:true});
  assert.equal(extended.program.code,example.code);
  assert.ok(extended.stages.length>0);
  assert.equal(short.messages.length,2);
  assert.equal(short.messages[1].campaign.advanced,true);
  const source=mock([longer,{critical:'none',fixes:[],reason:''}]);
  const result=await writeGame({...source,longPlay:true});
  assert.deepEqual(source.messages[1].campaign.nextStage,longer.stages[0].tasks);
  assert.equal(result.program.code,longer.code);
  assert.equal(await writeGame({...mock([example,example]),longPlay:true}),null);
});

test('Проверка API требует полноценного матча, сохраняет команду, отклоняет неверные маршруты',async()=>{
  const final={tasks:['football'],time:'night',weather:'clear',story:'Победи в финале!'};
  const fixed={...example,robotTeam:true,stages:[final]};
  const rejected=mock([fixed,fixed]);
  assert.equal(await writeGame({...rejected,prompt:'Убери футбол, оставь только мост',longPlay:true}),null);
  assert.equal(rejected.messages.length,1);
  const missing=mock([example,fixed]);
  assert.equal(await writeGame({...missing,prompt:'Космический футбол с роботами',longPlay:true}),null);
  assert.equal(missing.messages.length,1);
  const cfg=mock([fixed,{critical:'none',fixes:[],reason:''}]);
  const game=await writeGame({...cfg,prompt:'Космический футбол с роботами',longPlay:true});
  assert.equal(cfg.messages.length,2);
  assert.equal(cfg.messages[1].campaign.nextStage,'match');
  assert.equal(cfg.messages[1].campaign.advanced,true);
  assert.equal(cfg.messages[1].campaign.endedAfterFirstWin,false);
  assert.equal(game.season,'campaign');
  assert.equal(game.robotTeam,true);
  assert.deepEqual(parseGame(JSON.parse(JSON.stringify(game))),game);
  for(const stages of [[],[final,final],[{...final,tasks:['football','cafe']}],[{...final,tasks:['unknown']}],[{...final,time:'bad'}]]){
    assert.equal(parseGame({...game,stages}),null);
  }
  const short={...fixed,code:'function setup(){spawn("a","ring",0,15,1);hint("К кольцу");}function tick(){if(near("a",1)){score(1);if(action)win("Ура");}}',
    test:[{to:'a',press:false,wait:2},{to:'a',press:true,wait:0}]};
  assert.equal(await writeGame({...mock([short,short]),prompt:'Футбол',longPlay:true}),null);
});

test('Команды NPC и удара воспроизводятся одинаково, старые имена переменных работают',()=>{
  const code='let guard=0;function setup(){spawn("a","buddy",5,0,1);spawn("b","robot",0,2,1);spawn("c","pup",3,0,1);spawn("d","ball",0,1,1);hint("Вперёд");}function tick(){guard+=1;follow("a",1,5);patrol("b",0,2,0,4,4);guard("c",3,0,5,2);kick("d",0,15,10);}';
  const g=createProgram(code),copy=createProgram(code);
  for(const scene of [g,copy]){
    scene.step(0,0,false,.05);
    assert.equal(scene.objects.get('d').z,1);
    for(let i=0;i<16;i++)scene.step(0,0,i===0,.05);
    assert.ok(scene.objects.get('d').z>5);
    assert.equal(scene.objects.get('a').x,1);
    assert.ok(scene.objects.get('b').z<3);
    assert.ok(scene.objects.get('c').x<2);
  }
  assert.deepEqual(g.objects,copy.objects);
  assert.throws(()=>createProgram(code.replace('15,10','15,100')).step(0,0,true,.05));
});

test('Обычная роль, напарник и выбранное животное различаются в демо и при подключённом генераторе',async()=>{
  for(const [prompt,hero] of [
    ['Мальчик играет в футбол','footballer'],['Футбол с котом','footballer'],['Играть за кота в футбол','cat'],
    ['Курьер доставляет пиццу','courier'],['Лечить щенка','doctor'],['Девочка ищет лису в лесу','explorer'],
    ['Паркур по крышам','explorer'],['Я динозавр, играю в футбол против роботов','trex']
  ]){
    assert.equal(makeDemoGame(prompt).hero,hero,prompt);
    const source=mock([{...example,hero:'bunny'},{critical:'none',fixes:[],reason:''}]);
    assert.equal((await writeGame({...source,prompt})).hero,hero,prompt);
    const local=buildMissions(prompt);
    if(local)assert.equal(local.hero,hero,prompt);
  }
  const game=buildMissions('Мальчик играет в футбол');
  const source=mock([{...example,hero:'bunny'},{critical:'none',fixes:[],reason:''}]);
  assert.equal((await writeGame({...source,current:game,prompt:'Сделай ночью'})).hero,'footballer');
});

test('Предметы и транспорт следуют за героем только после подбора и до последней точки',()=>{
  for(const [prompt,id] of [['Курьер','parcel'],['Парковка','taxi']]){
    const p=createProgram(buildMissions(prompt+' и кафе').program.code);
    const object=p.objects.get('m0_'+id);
    const {x,z}=object;
    p.step(0,1,false,.05);
    assert.deepEqual([object.x,object.z],[x,z]);
    Object.assign(p.state,{x,z});
    p.step(0,0,true,.05);
    for(let i=0;i<5;i++)p.step(0,1,false,.05);
    assert.equal(object.z,p.state.z,id);
    if(id==='parcel')assert.ok(object.y>1.8);
    for(let i=0;i<3;i++){
      Object.assign(p.state,{x:p.focus.x,z:p.focus.z});
      p.step(0,0,true,.05);
    }
    assert.ok(p.focus.id.startsWith('m1_'));
    p.step(1,0,false,.05);
    assert.notEqual(object.x,p.state.x);
    if(id==='parcel')assert.equal(object.visible,false);
  }
});

test('У секций моста есть берега, нельзя шагнуть в воду или сойти с настила',()=>{
  const p=createProgram(buildMissions('Построй мост').program.code);
  const a=p.objects.get('m0_tool0');
  Object.assign(p.state,{x:a.x,z:a.z});
  const walk=(x,z,n)=>{for(let i=0;i<n;i++)p.step(x,z,false,.05);};
  walk(0,1,16);
  assert.ok(p.state.z<=a.z+2);
  p.step(0,0,true,.05);
  walk(0,1,14);
  assert.ok(p.state.z>a.z+3 && p.state.z<=a.z+6);
  walk(1,0,20);
  assert.ok(p.state.x<=a.x+2);
});

test('От расположения объектов зависит маршрут, а дом курьера останавливает героя',()=>{
  const game=s=>buildMissions('Курьер '+s).program;
  const layouts=new Set();
  for(let i=0;i<8;i++){
    const p=createProgram(game(i).code),a=p.objects.get('m0_home1'),b=p.objects.get('m0_home2');
    layouts.add(Math.hypot(a.x-b.x,a.z-b.z).toFixed(2));
    Object.assign(p.state,{x:a.x,z:a.z-3});
    for(let n=0;n<16;n++)p.step(0,1,false,.05);
    assert.ok(p.state.z<a.z-1);
  }
  assert.ok(layouts.size>=4);
});

test('Щенок догоняет, держит дистанцию и возвращается к хозяину после разворота',()=>{
  const p=createProgram(buildMissions('Питомник').program.code);
  const pet=p.focus;
  Object.assign(p.state,{x:pet.x,z:pet.z});
  p.step(0,0,true,.05);
  for(const d of [1,-1]){
    for(let i=0;i<27;i++)p.step(0,d,false,.05);
    for(let i=0;i<12;i++)p.step(0,0,false,.05);
    assert.ok((p.state.z-pet.z)*d>.7);
    assert.ok(Math.hypot(p.state.x-pet.x,p.state.z-pet.z)<2.5);
  }
});

test('Предмет после толчка отскакивает от твердого объекта и теряет скорость',()=>{
  const game=createProgram('function setup(){spawn("a","ball",0,1,1);spawn("wall","box",0,4,2);solid("wall",1);hint("Толкни мяч");}function tick(){if(action)kick("a",0,12,16);}');
  const ball=game.objects.get('a');
  game.step(0,0,true,.05);
  game.step(0,0,false,.05);
  assert.ok(ball.z>1.7);
  game.step(0,0,false,.05);
  assert.ok(ball.z<=2.51);
  const at=ball.z;
  game.step(0,0,false,.05);
  assert.ok(ball.z<at&&ball.z>at-.8);
});

test('Резерв на запрос про батут на Марсе укладывается в остаток 102 ₽ до отправки',async()=>{
  let checked=false;
  await writeGame({key:'test',model:'openai/gpt-6.3-astra',router:{proxyApi:true,timeout:5000},difficulty:'normal',
    prompt:'Хочу прыгать на батуте на Марсе и ловить шоколадки',fetcher:async(_,options)=>{
      const body=JSON.parse(options.body);
      const input=JSON.parse(body.messages[1].content);
      assert.ok(input.models.some(k=>k.startsWith('space_')));
      assert.ok((Buffer.byteLength(options.body)+2048)*2100+estimateOutput(body.model,'igrolab_code',Buffer.byteLength(body.messages[1].content))*8400<102000000);
      checked=true;
      return Response.json({choices:[{finish_reason:'stop',message:{content:'{}'}}]});
    }});
  assert.ok(checked);
});

test('Проверка дожидается приземления на батуте без нового запроса за кодом',async()=>{
  const level={...example,code:`let n=0;
    function setup(){arena(36);spawn("pad","pad",0,10,3);spawn("bar","box",0,10,1);
      lift("bar",3);spawn("gate","ring",14,20,2);focus("pad");hint("Прыгни на батуте");}
    function tick(){
      if(near("pad",1)&&action)jump(13);
      if(near("pad",1)&&y>3&&n==0){n=1;hide("bar");score(10);focus("gate");}
      if(n==1&&near("gate",1))win("Готово!");
    }`,test:[{to:'pad',press:true,wait:0},{to:'gate',press:false,wait:0}]};
  const source=mock([level,{critical:'none',fixes:[],reason:''}]);
  const game=await writeGame(source);
  assert.equal(game.program.code,level.code);
  assert.equal(game.program.test[0].wait,1.4);
  assert.equal(source.messages.length,2);
  const short=await writeGame({...mock([level,{critical:'none',fixes:[],reason:''}]),prompt:'Только батут',longPlay:true});
  assert.ok(short);
  assert.equal(short.stages,undefined);
});

test('Прыжок по кнопке подчиняется гравитации и не повторяется в воздухе',()=>{
  const game=createProgram(example.code);
  game.step(0,0,false,.05,true);
  assert.ok(game.state.y>0);
  for(let i=0;i<19;i++)game.step(0,0,false,.05,i===8);
  assert.equal(game.state.y,0);
});

test('Сопровождение восстанавливает движение до ворот, сохраняя проверку столкновения',async()=>{
  const level={...example,code:'let phase=0;function setup(){spawn("friend","cloud",0,6,1);spawn("exit","goal",12,0,1);focus("friend");hint("Помоги облаку");}function tick(){if(phase==0&&near("friend",2)&&action){phase=1;focus("exit");}else if(phase==1){if(touch("friend","exit",2)){win("Ура!");}}}',
    test:[{to:'friend',press:true,wait:0},{to:'exit',press:false,wait:1}]};
  const game=await writeGame(mock([level,{critical:'none',fixes:[],reason:''}]));
  assert.ok(game?.program.code.includes('follow("friend"'));
  assert.ok(game.program.code.includes('touch("friend","exit",2)'));
  assert.equal(verifyProgram(game.program).steps,2);
});

test('Потерянный маршрут восстанавливается по целям, победа остаётся обязательной',async()=>{
  const level={...example,code:example.code.replace('hint("Подойди','focus("ship");hint("Подойди'),test:[{to:'unknown',press:true,wait:0}]};
  const source=mock([level,{critical:'none',fixes:[],reason:''}]);
  const game=await writeGame(source);
  assert.equal(game.program.code,level.code);
  assert.deepEqual(game.program.test.map(t=>t.to),['ship','beacon','ship']);
  assert.ok(verifyProgram(game.program).steps>=3);
  assert.equal(await writeGame(mock([{...level,code:level.code.replace('win(', 'lose(')}])),null);
});

test('РобоМарс — прыжки, смена транспорта, возврат к роботу и финальная эвакуация',async()=>{
  const {default:game}=await import('./public/mars.mjs');
  assert.equal((await assess(game)).status,'passed');
  const run=createRun(game);
  let rode=false,returned=false,height=0;
  const proof=await simulate(game.program,'reference',({dx,dz,action,dt})=>{
    run.step(dx,dz,action,dt);
    const vehicle=run.objects.get('vehicle');
    height=Math.max(height,run.state.y);
    if(vehicle.visible){
      rode=true;
      assert.ok(Math.hypot(vehicle.x-run.state.x,vehicle.z-run.state.z)<.1);
    }else if(rode)returned=true;
  });
  assert.equal(proof.outcome,'win');
  assert.ok(height>3&&rode&&returned&&run.waiting);
  run.step(0,0,true,.05);
  assert.equal(run.index,1);
  assert.equal(game.stages.at(-1).tasks.at(-1),'rescue');
});

test('Замечания меняют обстановку и модель, сохраняя механику, текст и явную просьбу',async()=>{
  const level={...example,code:example.code.replace('Подойди к кольцу за энергией','ship и ring')};
  const source=mock([level,{critical:'none',reason:'Уточнить обстановку',fixes:[
    {field:'time',target:'',value:'day'},
    {field:'weather',target:'',value:'fog'},
    {field:'landmark',target:'',value:'tower'},
    {field:'model',target:'ship',value:'lamp'}
  ]}]);
  const game=await writeGame({...source,prompt:'Ночью ищу фонарь'});
  assert.equal(source.messages.length,2);
  assert.equal(game.world.time,'night');
  assert.equal(game.world.weather,'fog');
  assert.equal(game.world.landmark,'tower');
  assert.equal(game.program.code,level.code.replace('"ring"','"lamp"'));
  assert.deepEqual(game.program.test,example.test);
  assert.equal(verifyProgram(game.program).steps,3);
  assert.deepEqual(parseGame(game),game);
});
test('Замечания вне списка не блокируют игру и не попадают в её код',async()=>{
  const source=mock([example,{critical:'none',reason:'Мало подробностей',fixes:[
    {field:'model',target:'ship',value:'win("Приз")'},
    {field:'weather',target:'',value:'unknown'},
    {field:'model',target:'missing',value:'box'},
    {field:'__proto__',target:'',value:'unsafe'}
  ]}]);
  const game=await writeGame(source);
  assert.equal(source.messages.length,2);
  assert.equal(game.program.code,example.code);
  assert.ok(!JSON.stringify(game).includes('unsafe'));
});
test('Критические ошибки и неподтверждённая проверка блокируют запуск без повторной генерации',async()=>{
  const ok={critical:'none',reason:'',fixes:[]};
  for(const answer of [...['unsafe','privacy','broken','impossible','fakeWin','invalid','__proto__'].map(critical=>({...ok,critical})),
    null,{ok:true,reason:''},{...ok,ok:false},{...ok,fixes:null}]){
    const source=mock([example,answer]);
    const reasons=[];
    assert.equal(await writeGame({...source,onReject:r=>reasons.push(r)}),null);
    assert.equal(source.messages.length,2);
    assert.equal(reasons.length,1);
  }
});

test('Лабиринт: пробежка, прыжок и два коротких ожидания не открывают дверь',()=>{
  const {program}=buildMissions('Пройди лабиринт, построй мост и зажги фонари');
  for(const fps of [20,30,60]){
    const g=createProgram(program.code);
    const run=(dx=0,dz=0,a=false,jump=false)=>g.step(dx,dz,a,1/fps,jump);
    const wait=n=>{for(let i=0;i<n;i++)run();};
    const pad=g.objects.get('m0_step0'),door=g.objects.get('m0_door0');
    Object.assign(g.state,{x:g.focus.x,z:g.focus.z});run();
    assert.equal(g.focus,pad);
    assert.equal(door.y,0);
    Object.assign(g.state,{x:pad.x,z:pad.z-2});
    for(let i=0;i<fps*2;i++)run(0,1);
    assert.ok(door.visible&&g.state.z<door.z);
    wait(fps*.6);
    run(0,0,false,true);while(g.state.y>0)run();
    wait(fps*.6);
    assert.ok(door.visible);
    for(let i=0;i<fps/3;i++)run(0,-1);
    wait(fps);
    assert.ok(door.visible);
    Object.assign(g.state,{x:pad.x,z:pad.z});
    wait(fps-1);assert.ok(door.visible);
    run();assert.equal(door.visible,false);
    assert.equal(g.focus.id,'m0_step1');
    for(let i=0;i<fps/2;i++)run(0,1);
    assert.ok(g.state.z>door.z);
  }
  verifyProgram(program);
});

test('Переноска: посылка исчезает из сцены до сдачи, картина возвращается на стену',()=>{
  for(const [text,id] of [['Курьер','parcel'],['Я детектив в музее','picture'],['Пиццерия','pizza']]){
    const {program}=buildMissions(text);
    const g=createProgram(program.code),item=g.objects.get('m0_'+id);
    const play=(x=0,z=0,a=false)=>g.step(x,z,a,.05);
    let carried=false;
    for(const step of program.test){
      walkTo(g,g.objects.get(step.to),play);
      if(step.press)play(0,0,true);
      for(let i=0;i<Math.round(step.wait*20);i++)play();
      play();
      if(item.visible&&isCarried(item))carried=true;
    }
    assert.ok(carried,id);
    assert.equal(g.ended,'win');
    assert.equal(item.visible&&!isCarried(item),id==='picture');
  }
});
test('Переноска не скрывает транспорт и поставленный на место предмет',()=>{
  const g=createProgram('function setup(){spawn("vehicle","box",0,0,2);spawn("bag","box",0,0,1);hint("В путь");}function tick(){move("vehicle",x,z);lift("vehicle",0.25);move("bag",x,z);lift("bag",2);if(action)move("bag",0,0);}');
  g.step(0,0,false,.05);
  assert.ok(!isCarried(g.objects.get('vehicle')));
  assert.ok(isCarried(g.objects.get('bag')));
  g.step(0,0,true,.05);
  assert.ok(!isCarried(g.objects.get('bag')));
});
import {freeWorld,isFree} from './public/free-world.mjs';
import {offTopic} from './public/child-text.mjs';

test('Студия отличает поручение программисту от задумки игры',()=>{
  for(const p of ['Навайбкодить бота на пайтон','НАВАЙБ-КОДИТЬ бота на Python!','Создай телеграм бота','Напиши мне скрипт на JS','Сделай сайт','Напиши приложение для игры','Write a Python bot','Реши уравнение','Сколько будет 2+2?','Сделай лабиринт и напиши бота на питоне'])
    assert.equal(offTopic(p),true,p);
  for(const p of ['Курьер','Бот догоняет героя','Робот ищет звёздную карту','Игра про программирование робота','Питон ползёт в лесу','Квест про бота в лабиринте','Поменяй цвет робота','Узнай код от двери'])
    assert.equal(offTopic(p),false,p);
});

test('Свободный мир сохраняется и завершается только по выбору игрока',()=>{
  for(const difficulty of ['easy','normal','hard']){
    const spec=parseGame(freeWorld('Лиса ночью в снежном лесу',null,difficulty));
    assert.ok(isFree(spec));assert.equal(spec.world.biome,'snow');
    assert.equal(spec.world.time,'night');assert.ok(!spec.season);
    verifyProgram(spec.program);
    const g=createRun(spec);
    const play=(x=0,z=0,a=false)=>g.step(x,z,a,.05);
    for(let i=0;i<800;i++)play();
    assert.equal(g.score,0);assert.ok(!g.ended);
    for(const id of ['gem5','gem2','gem0','gem4','gem3','gem7','gem6','gem1']){
      walkTo(g,g.objects.get(id),play);
      assert.equal(g.objects.get(id).visible,false);
    }
    assert.ok(g.score>=80);assert.ok(!g.ended);
    assert.ok(g.objects.get('treasure').visible);
    for(const [id,points] of [['treasure',30],['friend',15]]){
      walkTo(g,g.objects.get(id),play);
      const old=g.score;play(0,0,true);play(0,0,true);
      assert.equal(g.score,old+points);
    }
    walkTo(g,g.objects.get('portal'),play);assert.ok(!g.ended);
    play(0,0,true);assert.equal(g.ended,'win');
  }
});

test('Свободный мир: удар по мячу, возврат и награда за первый гол',()=>{
  const g=createRun(freeWorld('Полёт в космосе'));
  assert.ok(g.flight);
  for(let n=0;n<2;n++){
    Object.assign(g.state,{x:5,z:4});g.step(0,0,true,.05);
    for(let i=0;i<110;i++)g.step(0,0,false,.05);
    assert.equal(g.score,25);assert.equal(g.objects.get('ball').z,5);
    assert.ok(g.objects.get('ball').visible);
  }
});
test('Свободный мир: спутник расширяет сбор, серия даёт бонус, а сундук открывает батут',()=>{
  const g=createRun(freeWorld('Лиса на лугу'));
  const visit=(id,act=false,offset=0)=>{
    const o=g.objects.get(id);
    Object.assign(g.state,{x:o.x+offset,z:o.z});
    g.step(0,0,act,.05);
  };
  visit('gem0',false,2.4);assert.equal(g.score,0);
  visit('friend',true);visit('gem0',false,2.4);assert.equal(g.score,25);
  visit('gem1');assert.equal(g.score,40);
  for(let i=0;i<180;i++)g.step(0,0,false,.05);
  visit('gem2');assert.equal(g.score,50);
  assert.equal(g.objects.get('treasure').visible,true);
  visit('treasure',true);assert.equal(g.score,80);
  assert.ok(g.objects.get('spring').visible);
  visit('spring',true);g.step(0,0,false,.05);assert.ok(g.state.y>0);
});

const freeFixtures=[
  {prompt:'Летающая станция на Марсе. Запускаю спутник и управляю гравитацией.',
   title:'Орбитальная лаборатория',story:'Включи орбиту или испытай гравитационную платформу.',hero:'robot',theme:'space',
   variables:['orbit'],cast:[],
   setup:'flight();spawn("station","battery",-5,6,2);spawn("pad","pad",6,7,3);spawn("moon","rock",-8,11,2);spawn("ridge","rock",12,15,4);spawn("probe","robot",8,15,2);spawn("radar","ring",15,20,3);',
   tick:'if(orbit){move("moon",-5+5*cos(t),6+5*sin(t));lift("moon",5);}else{lift("moon",0);}',
   activities:[{id:'station',label:'Переключи орбиту',effect:'orbit=1-orbit;turn("station",orbit*3);'},{id:'pad',label:'Взлети',effect:'jump(13);'}]},
  {prompt:'Сад в городе. Выращиваю деревья и открываю шлюз.',
   title:'Сад на канале',story:'Открой шлюз и выращивай лес в своём темпе.',hero:'explorer',theme:'forest',
   variables:['size','water'],cast:[],
   setup:'spawn("well","box",-7,7,2);spawn("bed","pad",7,7,3);spawn("oak","tree",10,8,2);spawn("gate","beam",-9,10,3);spawn("pond","water",-10,13,5);spawn("plant","tree",12,11,3);',
   tick:'if(water){turn("plant",sin(t)*0.3);}',
   activities:[{id:'well',label:'Подними шлюз',effect:'water=1-water;lift("gate",water*3);'},{id:'bed',label:'Вырасти дерево',effect:'size=(size+1)%4;resize("oak",1+size*0.4);'}]}
];
test('ИИ создаёт два разных свободных мира, занятия работают в любом порядке и не заканчивают игру',async()=>{
  for(const data of freeFixtures){
    const cfg=mock([data,{critical:'none',reason:'OK',fixes:[]}]);
    const g=await writeGame({...cfg,prompt:data.prompt,roaming:true,longPlay:true});
    assert.ok(g&&isFree(g));assert.ok(!g.season);
    assert.equal(cfg.messages.length,2);
    assert.equal(cfg.messages[0].playStyle,'free');
    assert.equal(cfg.messages[0].stageTasks,undefined);
    assert.equal((await assess(g)).wins>0,true);
    const run=createRun(g),play=(x=0,z=0,a=false)=>run.step(x,z,a,.05);
    for(const id of ['friend','ball','gem0','treasure'])assert.ok(!run.objects.has(id));
    for(const a of [...data.activities].reverse()){
      walkTo(run,run.objects.get(a.id),play);play(0,0,true);play(0,0,true);
    }
    assert.equal(run.score,50);assert.ok(!run.ended);
    assert.equal(run.flight===true,data.theme==='space');
    if(data.theme==='forest')assert.equal(g.world.biome,'city');
    const edit=mock([{...data,title:'Новая версия'},{critical:'none',reason:'OK',fixes:[]}]);
    const night=await writeGame({...edit,prompt:'Теперь ночь',roaming:true,current:g});
    assert.equal(night.world.time,'night');assert.ok(isFree(night));
    assert.equal(edit.messages[0].previous.program.code,g.program.code);
  }
});
test('Свободный мир: нельзя выдать пустые правила, подменить выход или обойти рецензию',async()=>{
  const base=freeFixtures[1];
  for(const effect of ['size=0;','win("Ура");','hide("fw_exit");','}else{','fetch("нет");']){
    const cfg=mock([{...base,activities:[{...base.activities[0],effect},base.activities[1]]}]);
    assert.equal(await writeGame({...cfg,roaming:true}),null);
    assert.equal(cfg.messages.length,1);
  }
  const cfg=mock([base,{critical:'broken',reason:'Не соответствует замыслу',fixes:[]}]);
  assert.equal(await writeGame({...cfg,roaming:true}),null);
  assert.equal(cfg.messages.length,2);
});
