import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { makeDemoGame, makeOpenAIGame, parseGame } from './game-spec.mjs';
import { planRegion, validRoute, activeTiles, decorations, stepJourney, startJourney, tileSize } from './public/expedition.mjs';
import { sceneKit } from './public/terrain3d.mjs';
import { scenery } from './public/scenery.mjs';

const walking = makeDemoGame('Лисёнок, открытый мир с замком в лесу, 5 маяков');
const flying = makeDemoGame('Кот пилот ведёт самолёт над снежными горами на закате, шесть колец');
test('Новые запросы, правка мира и валидация старого формата', () => {
  assert.equal(walking.template,'expedition');
  assert.equal(flying.template,'flight');
  assert.equal(flying.world.terrain,'peaks');
  assert.equal(flying.count,6);
  assert.equal(walking.count,5);
  const edit=makeDemoGame('Сделай ночь и добавь дождь',walking);
  assert.equal(edit.world.time,'night');
  assert.equal(edit.world.weather,'rain');
  assert.deepEqual(planRegion(edit).stops,planRegion(walking).stops);
  assert.deepEqual(parseGame(edit),edit);
  assert.equal(parseGame({...edit,adventure:{}}),null);
  assert.equal(parseGame({...edit,template:'custom-script'}),null);
  assert.equal(makeDemoGame('Лиса ищет карту в лесу').template,'explore');
});

test('ИИ выбирает режим, план и рельеф, движок восстанавливает мир из seed', async () => {
  const prompt='Лети над снежной долиной';
  const fetcher=async (url,options)=>{
    const schema=JSON.parse(options.body).text.format.schema;
    assert.ok(schema.properties.template.enum.includes('flight'));
    const game=structuredClone(flying);
    delete game.world.seed;
    return Response.json({status:'completed',output:[{type:'message',role:'assistant',content:[{type:'output_text',text:JSON.stringify(game)}]}]});
  };
  const generated=await makeOpenAIGame({key:'test',model:'test',prompt,fetcher});
  assert.equal(generated.template,'flight');
  assert.equal(generated.world.biome,'snow');
  assert.ok(validRoute(planRegion(generated)));
});

test('Детерминированные участки на отрицательных координатах и после возврата', () => {
  const plan=planRegion(walking);
  for(const x of [-12005,-48.1,-.01,0,49,135789]){
    for (const radius of [1,2]) {
      const tiles=activeTiles(x,0,radius);
      assert.equal(new Set(tiles.map(t=>t.key)).size,(2*radius+1)**2);
      assert.ok(tiles.some(t=>t.a===Math.floor(x/tileSize)));
    }
    const a=Math.floor(x/tileSize);
    const props=decorations(plan,a,-1);
    assert.deepEqual(props,decorations(planRegion(parseGame(walking)),a,-1));
    for(const p of props) assert.ok(Math.abs(p.x-plan.road(p.z))>=6.4);
  }
  assert.notDeepEqual(plan.stops,planRegion(makeDemoGame('Экспедиция с пирамидой в пустыне')).stops);
});

test('600 маршрутов с управлением, разными скоростями, рельефом и частотой кадров', () => {
  for(const base of [walking,flying]) for(let seed=0;seed<300;seed++) {
    const plan=planRegion({...base,count:2+seed%7,speed:2+seed%4,difficulty:['easy','normal','hard'][seed%3],
      world:{...base.world,seed,route:['straight','arc','winding'][seed%3],terrain:['flat','hills','peaks'][Math.floor(seed/3)%3]}});
    assert.ok(validRoute(plan));
    const s=startJourney(plan);
    const dt=1/[20,30,60][seed%3];
    for(let i=0;i<9500 && s.next<plan.stops.length;i++) {
      const stop=plan.stops[s.next];
      const angle=Math.atan2(s.x-stop.x,s.z-stop.z)-s.yaw;
      const turn=Math.max(-1,Math.min(1,angle*4));
      stepJourney(plan,s,turn,Math.abs(angle)>.3?0:1,false,dt);
    }
    assert.equal(s.next,plan.stops.length,'seed '+seed+' '+base.template);
    const z=s.z;
    for(let i=0;i<200;i++)stepJourney(plan,s,0,1,false,dt);
    assert.ok(s.z<z);
  }
});

test('Нельзя пройти кольцо на расстоянии. Прыжок, инерция и приземление',()=>{
  const plan=planRegion(flying), s=startJourney(plan);
  s.x=100;
  for(let i=0;i<160;i++)stepJourney(plan,s,0,1,false,.05);
  assert.equal(s.next,0);
  const foot=planRegion(walking), w=startJourney(foot);
  stepJourney(foot,w,0,1,true,.05);
  const speed=w.speed;
  assert.ok(w.lift>0);
  stepJourney(foot,w,0,0,false,.05);
  assert.ok(w.speed>0&&w.speed<speed);
  for(let i=0;i<19;i++)stepJourney(foot,w,0,0,false,.05);
  assert.equal(w.lift,0);
});

test('Локальные GLB и ограниченный набор ассетов на мобильном',async()=>{
  for(const [id,bounds] of Object.entries(scenery)){
    assert.ok(bounds.every(Number.isFinite));
    const file=await readFile(new URL('./public/assets/3d/'+id+'.glb',import.meta.url));
    assert.equal(file.readUInt32LE(0),0x46546c67);
    assert.equal(file.readUInt32LE(8),file.length);
  }
  for(const style of ['snow','volcano','city','desert','forest','ocean','candy','space']){
    const kit=sceneKit({...planRegion(walking),style},true);
    const ids=Object.values(kit).flat();
    assert.ok(ids.length<=6);
    assert.ok(ids.every(id=>Object.hasOwn(scenery,id)));
  }
});