import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {app} from '../server.mjs';
import {connectStorage,deployment} from '../persistent.mjs';
import {ledger,paidScope,bindPayment,paidFetch} from '../payments.mjs';
import {plan,comparePlan} from '../public/plan.mjs';
import {prepareSeason,createRun,routeFor} from '../public/season.mjs';
import {buildMissions,buildBlocks,chapterMission,missionIds,savedMissions,stageTasks} from '../public/missions.mjs';
import {triggers,effects} from '../public/block-rules.mjs';
import {taskLabels} from '../public/task-catalog.mjs';
import {adventures,districts} from '../public/adventures.mjs';
import {parseGame,suitableText} from '../game-spec.mjs';
import {makeCourse,checkCourse} from '../public/course.mjs';
import {walkTo,verifyProgram} from '../public/game-program.mjs';
import {sceneryFor} from '../public/scenic.mjs';

test('У каждого задания есть тематическое окружение, ориентир из запроса важнее темы',()=>{
  const styles=new Set();
  for(const key of Object.keys(stageTasks)){
    const type=sceneryFor(key,'forest',{});
    assert.equal(type,sceneryFor(key,'snow',{}));
    styles.add(type);
    assert.equal(sceneryFor(key,'forest',{landmark:'castle'}),'castle');
  }
  assert.equal(styles.size,8);
});

test('Blockly: датчик меняет реакцию дрона, повторы требуют отдельных касаний, произвольные команды запрещены',()=>{
  const row=['coin',1,'light',3,'close','grow','shrink'];
  const game=buildBlocks('Пилот',[row]);
  const run=createRun(game);
  const frame=(x,z,a)=>run.step(x,z,a,.05);
  walkTo(run,run.objects.get('m0_part0'),frame);frame(0,0,true);frame(0,0,false);
  const d=run.objects.get('m0_drone');
  assert.equal(d.scale,.6);
  for(let i=0;i<3;i++){
    const pos={x:d.x,z:d.z};
    walkTo(run,pos,frame);
    assert.equal(d.visible,i!==2);
  }
  assert.equal(d.scale,1.6);
  assert.equal(run.focus.id,'m0_light');
  for(const [index,bad] of [[3,99],[4,'__proto__'],[5,'jump(100)'],[6,null]]){
    const rules=row.slice();rules[index]=bad;
    assert.throws(()=>buildBlocks('Пилот',[rules]));
  }
  for(const difficulty of ['easy','normal','hard'])for(const action of Object.keys(effects)){
    const rows=[action,'friend','guard'].map(k=>['star',4,k,3,'moving','bounce','wave']);
    const expanded=buildBlocks('Панда на луне',rows,difficulty);
    verifyProgram(expanded.program,suitableText,12);
    assert.deepEqual(parseGame(expanded).blocks,rows);
  }
});

test('Все кнопки каталога однозначно выбирают задание в своей теме',()=>{
  const keys=districts.flatMap(([,ids])=>ids.split(' ')).sort();
  assert.equal(keys.length,86);
  assert.deepEqual(keys,Object.keys(stageTasks).sort());
  assert.deepEqual(keys,Object.keys(taskLabels).sort());
  for(const key of keys)assert.deepEqual(missionIds(taskLabels[key]),[key]);
});

test('Новые задания проходят проверку сервера и маршрут из пяти этапов',()=>{
  for(const [id,{label}] of Object.entries(adventures)){
    const game=prepareSeason(buildMissions(label,null,'normal'));
    assert.deepEqual(savedMissions(game),[id]);
    assert.ok(parseGame(game),id);
    const route=routeFor(game);
    assert.equal(route.length,5,id);
    for(const [i,tasks] of route.entries()){
      const chapter=i?chapterMission(game,tasks,i):game;
      verifyProgram(chapter.program,suitableText,5);
    }
  }
});

test('Лампы маяка и лагеря не конфликтуют с батареей в финале',()=>{
  for(const key of ['camp','lighthouse']){
    const game=prepareSeason(buildMissions('Курьер · '+taskLabels[key]+' · Аквариум',null,'hard'));
    for(const helped of [false,true])verifyProgram(chapterMission(game,routeFor(game)[4],4,helped).program);
  }
});

test('Задания разных тем сохраняют порядок и допускают замену одного из трёх',()=>{
  const keys=['bowling','orchard','rover'];
  const game=buildMissions(keys.map(id=>taskLabels[id]).join(' · '),null,'hard');
  assert.deepEqual(savedMissions(game),keys);
  const edit=buildMissions('Убери боулинг, добавь детектив',game,'hard');
  assert.deepEqual(savedMissions(edit),['orchard','rover','detective']);
  verifyProgram(edit.program,suitableText,12);
});

test('План показывает отсутствующую цель и прогноз смены героя',()=>{
  const text='Панда строит мост ночью';
  const game=buildMissions(text);
  const fields=plan(text,null,'normal');
  assert.ok(fields.length>=4);
  assert.ok(comparePlan(fields,game).every(f=>f.verified));
  assert.equal(comparePlan(fields,buildMissions('Курьер')).find(f=>f.key==='task').verified,false);
  assert.ok(plan('Теперь я робот',game).some(f=>f.text==='Панда → Робот'));
});
test('Автопилот исправляет разрыв паркура и препятствие на линии гонки',()=>{
  for(const template of ['race','islands']){
    const course=makeCourse({template,count:7,difficulty:'hard',speed:3,world:{seed:709}});
    if(course.race)course.obstacles.push({x:0,z:0});
    else course.points[2].x=100;
    checkCourse(course);
    assert.ok(Math.abs(course.points[2].x)<20);
    assert.equal(course.obstacles.length,0);
  }
});
test('Блоки сохраняются, проверяются и запускают только заданные действия',()=>{
  for(const target of Object.keys(triggers))for(const effect of Object.keys(effects)){
    const blocks=[[target,4,effect],['key',1,'friend'],['pad',2,'guard']];
    const game=buildBlocks('Панда на луне',blocks,'hard');
    assert.deepEqual(parseGame(game).blocks,blocks);
    verifyProgram(game.program,suitableText,12);
    const g=createRun(game);
    assert.equal(g.objects.get('m0_'+effect).visible,false);
    const frame=(x,z,a)=>g.step(x,z,a,.05);
    for(let i=0;i<4;i++){
      walkTo(g,g.objects.get('m0_part'+i),frame);
      if(target!=='pad')frame(0,0,true);
      assert.equal(g.objects.get('m0_'+effect).visible,i===3);
    }
    assert.equal(parseGame({...game,blocks:[['star',9,'portal']]}),null);
  }
  for(const bad of [[],[['star',0,'friend']],[['__proto__',1,'portal']],[['key',1,'run()']],Array(4).fill(['pad',2,'friend']),[['key',2,'storm'],['key',1,'frost']]]){
    assert.throws(()=>buildBlocks('Игра',bad));
  }
});

test('Три стража сохраняют две печати после столкновения в последней фазе',()=>{
  assert.deepEqual(missionIds('Ледяной босс'),['frost']);
  assert.deepEqual(missionIds('Босс льда'),['frost']);
  assert.deepEqual(missionIds('Грозовой босс'),['storm']);
  for(const key of ['giant','frost','storm']){
    const game=buildMissions(taskLabels[key]);
    const g=createRun(game),boss=g.objects.get('m0_'+key);
    const play=(x,z,a)=>g.step(x,z,a,.05);
    for(const item of game.program.test.slice(0,3)){
      walkTo(g,g.objects.get(item.to),play);
      if(item.press)play(0,0,true);
      for(let j=0;j<Math.round(item.wait*20);j++)play(0,0,false);
    }
    assert.equal(boss.scale,.56);
    g.state.x=boss.x;g.state.z=boss.z;play(0,0,false);
    assert.equal(g.state.z,g.objects.get('m0_base').z);
    assert.equal(g.focus.id,'m0_seal2');
    assert.equal(g.objects.get('m0_seal1').visible,false);
  }
});

test('Город друзей проходит две развилки, четыре финала воспроизводятся по журналу',()=>{
  const spec=prepareSeason(buildMissions('Город друзей'));
  const endings=new Set();
  for(const coast of [false,true])for(const help of [false,true]){
    const g=createRun(spec);
    const journal=[];
    function frame(x,z,a=false){assert.ok(journal.length<18000);journal.push([x,z,a]);g.step(x,z,a,.05);}
    for(let i=0;i<5;i++){
      if(i){assert.ok(g.waiting);assert.equal(!!g.fork,i===1||i===3);frame((i===1&&help)||(i===3&&coast)?-1:0,0,true);}
      if(i===3&&coast)assert.equal(g.stage.world.weather,'fog');
      if(i===4)assert.equal(g.objects.get(coast?'lens':'m0_light').x,help?5:17);
      for(const item of g.stage.program.test){
        walkTo(g,g.objects.get(item.to),frame);
        if(item.press&&!g.waiting)frame(0,0,true);
        for(let j=0;j<Math.round(item.wait*20)&&!g.waiting;j++)frame(0,0);
      }
    }
    assert.equal(g.ended,'win');
    endings.add(g.hint);
    const copy=createRun(parseGame(spec));
    for(const [x,z,a] of journal)copy.step(x,z,a,.05);
    assert.equal(copy.hint,g.hint);
    assert.equal(copy.ended,'win');
  }
  assert.equal(endings.size,4);
});
const env={RENDER:'true',IGROLAB_STORE_URL:'rediss://fixture',IGROLAB_STORE_KEY:'aa'.repeat(32),
  LLM_BASE_URL:'https://api.proxyapi.ru/v1',PROXYAPI_API_KEY:'test-only'};
test('Render требует явного включения и хранилища',()=>{
  assert.equal(deployment(env).freeDemo,true);
  const paid={...env,IGROLAB_ENABLE_PAID:'1'};
  assert.throws(()=>deployment(paid));
  assert.equal(deployment(paid,{}).router.proxyApi,true);
  assert.equal(deployment({...paid,IGROLAB_FREE_DEMO:'1'},{}).freeDemo,true);
});
test('Восстановление мира и расходов, конфликт версий и запрет списаний при потере Redis',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'igro-store-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  let raw;
  const redis={get:async()=>raw,set:async(k,v)=>{if(raw)return false;raw=v;return true;},destroy(){},
    eval:async(_,opts)=>{if(raw!==opts.arguments[0])return 0;raw=opts.arguments[1];return 1;}};
  const connect=(init=false)=>connectStorage(env,dir,init,redis);
  await assert.rejects(connect());
  ledger(dir).status();
  const db=new DatabaseSync(join(dir,'world-v4.sqlite'));
  db.exec('CREATE TABLE score(n INTEGER);INSERT INTO score VALUES(7)');db.close();
  await writeFile(join(dir,'accounts.json'),'{"name":"test-account"}');
  await connect(true);
  await assert.rejects(connect(true));
  const a=await connect(),b=await connect();
  const book=ledger(a.folder);
  book.checkpoint=a.save;
  const charge=()=>paidScope(book,async()=>{
    bindPayment(book.start('test',crypto.randomUUID(),'game',{}));
    return paidFetch(async()=>new Response('{}'),'https://api.proxyapi.ru/v1/chat/completions',
      {body:JSON.stringify({model:'openai/gpt-6.3-astra',max_completion_tokens:10})},'game');
  });
  await charge();
  const c=await connect();
  assert.ok(ledger(c.folder).status().held>0);
  assert.equal(await readFile(join(c.folder,'accounts.json'),'utf8'),'{"name":"test-account"}');
  const copy=new DatabaseSync(join(c.folder,'world-v4.sqlite'));
  assert.equal(copy.prepare('SELECT n FROM score').get().n,7);copy.close();
  await assert.rejects(b.save());
  raw=null;
  await assert.rejects(charge());
  await assert.rejects(connect());
});

test('Регистрация до первой игры сохраняется в новом хранилище после перезапуска',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'igro-register-'));
  t.after(()=>rm(dir,{recursive:true,force:true,maxRetries:5}));
  let raw;
  const redis={get:async()=>raw,set:async(k,v)=>{raw=v;return 'OK';},destroy(){},
    eval:async(_,opts)=>{if(raw!==opts.arguments[0])return 0;raw=opts.arguments[1];return 1;}};
  ledger(dir).status();
  await connectStorage(env,dir,'budget',redis);
  const password=crypto.randomUUID();
  for(const action of ['register','login']){
    const store=await connectStorage(env,dir,false,redis);
    const server=app({store,freeDemo:true,redisUrl:'',secureCookies:false,catalogPath:join(store.folder,'published-games.json')});
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    try{
      const origin='http://127.0.0.1:'+server.address().port;
      const response=await fetch(origin+'/api/v1/session',{method:'POST',headers:{origin,'content-type':'application/json'},
        body:JSON.stringify({action,login:'EarlyPlayer',password})});
      assert.equal(response.status,action==='register'?201:200,await response.text());
      assert.ok(response.headers.has('set-cookie'));
    }finally{await new Promise(resolve=>server.close(resolve));}
  }
});

test('Отдельный Redis сохраняет зашифрованный снимок между двумя запусками',{skip:!process.env.IGROLAB_TEST_STORE},async t=>{
  const {createClient}=await import('redis');
  const dir=await mkdtemp(join(tmpdir(),'igro-redis-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const connect=async init=>{
    const client=createClient({url:process.env.IGROLAB_TEST_STORE});
    await client.connect();
    return connectStorage(env,dir,init,client);
  };
  ledger(dir).status();
  const db=new DatabaseSync(join(dir,'world-v4.sqlite'));
  db.exec('CREATE TABLE saved(id INTEGER)');db.close();
  await writeFile(join(dir,'accounts.json'),'{"test":"private"}');
  await connect('budget');
  const a=await connect(false);
  await assert.rejects(readFile(join(a.folder,'accounts.json')),{code:'ENOENT'});
  const world=new DatabaseSync(join(a.folder,'world-v4.sqlite'));world.exec('CREATE TABLE saved(id INTEGER)');world.close();
  await writeFile(join(a.folder,'published-games.json'),'[{"id":"test"}]');
  await a.save();a.close();
  const b=await connect(false);
  b.close();
  assert.equal(await readFile(join(b.folder,'published-games.json'),'utf8'),'[{"id":"test"}]');
});
