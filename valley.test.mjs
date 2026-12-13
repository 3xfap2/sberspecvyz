import { planValley, valleyAction, talkOrUnlock, valleyBlocks } from './public/valley.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeDemoGame, parseGame } from './game-spec.mjs';
import { editGameObject } from './object-edits.mjs';
import { advance, playableLevel, beginLevel } from './public/level.mjs';
import { app } from './server.mjs';

const idea = 'Хочу быть лисёнком в ночном лесу. Соберу пять кристаллов, получу ключ и открою замок. Хочу секретный путь через пещеру.';
test('35 запросов с числительными, падежами, героем и количеством', () => {
  for (const [i, word] of ['два','три','четыре','пять','шесть','семь','восемь'].entries()) {
    for (const [hero, text] of [['cat','Кот собирает'],['fox','Лисёнок ищет'],['robot','Робот находит'],['crab','Краб собирает']]) {
      const g = makeDemoGame(text + ' ' + word + ' кристаллов в лесу');
      assert.deepEqual([g.hero,g.count,g.item,g.theme],[hero,i+2,'crystal','forest']);
    }
    assert.equal(makeDemoGame('Гонка по городу через ' + word + ' ворот').count,i+2);
  }
  assert.equal(makeDemoGame('Лиса ищет четыре ключа').count,4);
  assert.equal(makeDemoGame('Робот в поисках семи звёзд').count,7);
  assert.equal(makeDemoGame('Кот собирает 5 кристаллов').count,5);
});
test('Ключ от замка не подменяет пять кристаллов', () => {
  const g = makeDemoGame(idea);
  assert.deepEqual([g.hero,g.item,g.count,g.world.time],['fox','crystal',5,'night']);
});
test('GLB выдаётся с верным типом, отсутствующая модель возвращает 404', async t => {
  const server = app({});
  await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
  t.after(() => server.close());
  const url = 'http://127.0.0.1:' + server.address().port + '/assets/3d/';
  const res = await fetch(url+'fox.glb');
  assert.equal(res.status,200);
  assert.equal(res.headers.get('content-type'),'model/gltf-binary');
  assert.equal(Buffer.from(await res.arrayBuffer()).toString('ascii',0,4),'glTF');
  assert.equal((await fetch(url+'missing.glb')).status,404);
});



function walk(level,state,game,x,z) {
  for(let i=0;i<800;i++){
    const dx=x-state.x, dz=z-state.z;
    if(Math.hypot(dx,dz)<.12) return;
    advance(level,state,game,{x:dx,z:dz},.04);
  }
  assert.fail('Недоступная точка ' + [game.world.seed,x,z,state.x,state.z]);
}

function complete(game,x){
  const level=playableLevel(game), state=beginLevel(level);
  const move=(x,z)=>walk(level,state,game,x,z);
  for(const item of level.items.filter(i=>i.z>0)) move(item.x,item.z);
  move(x,6); move(x,-6);
  for(const item of level.items.filter(i=>i.z<0)) move(item.x,item.z);
  move(0,-19);
  assert.equal(valleyAction(level,state),'Взять ключ');
  talkOrUnlock(level,state);
  assert.equal(state.key,true);
  assert.equal(valleyAction(level,state),'');
  move(0,-28);
  assert.equal(state.won,false);
  assert.ok(valleyBlocks(0,-29,false));
  talkOrUnlock(level,state);
  assert.ok(state.won);
  assert.equal(valleyBlocks(0,-29,state.won),false);
  assert.equal(Boolean(state.secret),x<0);
}

test('Две развилки, два исхода, три сложности, от 2 до 8 находок',()=>{
  for(const difficulty of ['easy','normal','hard']) for(let i=2;i<=8;i++){
    const g=makeDemoGame(idea.replace('пять',String(i)),null,{difficulty});
    assert.deepEqual(parseGame(g),g);
    for(const x of [10,-10]) complete(g,x);
  }
});

test('Заблокированы ключ за дверью, потеря находки, неверная версия и ранний финал',()=>{
  const game=makeDemoGame(idea);
  const level=playableLevel(game), state=beginLevel(level);
  state.z=-19;
  talkOrUnlock(level,state);
  assert.ok(!state.key);
  state.z=-28;
  talkOrUnlock(level,state);
  assert.ok(!state.won);
  for(const patch of [{items:[]},{version:'other'},{items:[[0,-8],...game.adventure.items.slice(1)]},{goals:['unlock','talk']}]){
    assert.equal(parseGame({...game,adventure:{...game.adventure,...patch}}),null);
  }
  assert.throws(()=>editGameObject(game,'item-0','Убери его'),/хранителю/);
  const moved=editGameObject(game,'item-0','Перенеси к мосту').game;
  assert.equal(playableLevel(moved).items[0].x,10);
  const day=makeDemoGame('Сделай утро',moved);
  assert.equal(day.world.time,'day');
  assert.deepEqual(day.adventure,moved.adventure);
  assert.deepEqual(day.objectEdits,moved.objectEdits);
  assert.equal(parseGame({...game,objectEdits:{'item-0':{removed:true}}}),null);
});


test('Спасение требует вернуться с другом, доставка завершается сразу у портала',()=>{
  const rescue=makeDemoGame('Краб собирает три ракушки на рифе, чтобы спасти друга');
  assert.equal(rescue.escort,true);
  const level=playableLevel(rescue);
  const hero=beginLevel(level);
  for(const item of level.items) hero.found.add(item.id);
  Object.assign(hero,level.exit);
  advance(level,hero,rescue,{x:0,z:0},0);
  assert.ok(hero.companion && !hero.won);
  Object.assign(hero,level.start);
  advance(level,hero,rescue,{x:0,z:0},0);
  assert.ok(hero.won);
  const old = {...rescue};
  delete old.escort;
  const legacy={...hero,...level.exit,won:false,companion:false};
  advance(level,legacy,parseGame(old),{x:0,z:0},0);
  assert.ok(legacy.won && !legacy.companion);
});
test('Тема, герой и число распространяются на другие сюжеты',()=>{
  const g=makeDemoGame('Робот находит три звезды в лесу и открывает замок');
  assert.deepEqual([g.hero,g.theme,g.count,g.item,g.adventure?.version],['robot','forest',3,'star','valley-1']);
  const ice=makeDemoGame('Лисёнок прыгает по ледяным островам, шесть платформ в горах');
  assert.deepEqual([ice.template,ice.world.biome,ice.count],['islands','snow',6]);
  const race=makeDemoGame('Гонка на машине по городу на закате, шесть ворот');
  assert.deepEqual([race.template,race.world.time,race.count],['race','dusk',6]);
});


test('Раскладка сохраняет доступ к находкам у мельницы и препятствий · 21 000 карт',()=>{
  const base=makeDemoGame(idea);
  for(const route of ['winding','arc','straight']) for(let seed=0;seed<1000;seed++) for(let count=2;count<=8;count++){
    const game={...base,count,world:{...base.world,seed,route}};
    game.adventure=planValley(game);
    for(const {x,z} of playableLevel(game).items) {
      assert.equal(valleyBlocks(x,z,false),false,JSON.stringify({seed,route,count,x,z}));
    }
  }
});
