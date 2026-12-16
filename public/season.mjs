import {createProgram} from './game-program.mjs';
import {worldSchema} from './procedural.mjs';
import {stageTasks,savedMissions,chapterMission} from './missions.mjs';
import {football} from './match.mjs';
import {districts} from './adventures.mjs';

// Each row supplies the supporting activities for a story about the requested one.
const stories={
  detective:'maze lantern trade town',clinic:'pets garden delivery town',
  delivery:'traffic parking bridge town',pizza:'garden cafe delivery town',lighthouse:'trade bridge solar lantern',
  town:'bridge traffic delivery garden',chase:'pets garden maze bridge',melody:'lantern solar delivery cafe',
  volcano:'bridge rescue solar maze',garden:'pets town pizza delivery',parking:'traffic delivery town bridge',
  rescue:'solar lighthouse bridge maze',cafe:'garden pizza delivery solar',fish:'trade lighthouse bridge rescue',
  bridge:'town trade maze lighthouse',trade:'fish lighthouse bridge town',maze:'lantern bridge trade rescue',
  lantern:'solar maze melody town',pets:'garden chase bridge town',solar:'rescue lighthouse lantern bridge',
  traffic:'parking town bridge delivery'
};
for(const [,tasks,route] of districts){
  for(const key of tasks.split(' '))stories[key]??=route;
}
// Only catalogue keys and validated narrative text may reach the scene builder.
export function parseStages(raw,allowedText){
  if(!Array.isArray(raw)||raw.length<1||raw.length>16)throw Error('После своей программы добавь от 1 до 16 этапов');
  const seen=new Set();
  return raw.map(({tasks,story,time,weather},i)=>{
    if(!Array.isArray(tasks)||!tasks.length||tasks.length>3||new Set(tasks).size!==tasks.length||
       tasks.some(k=>typeof k!=='string'||!Object.hasOwn(stageTasks,k)))throw Error('В этапе от 1 до 3 разных заданий из stageTasks');
    if(tasks.includes('football')&&(tasks.length!==1||i!==raw.length-1))throw Error('Футбольный матч должен быть отдельным последним этапом');
    if(!allowedText(story,100)||!worldSchema.properties.time.enum.includes(time)||
       !worldSchema.properties.weather.enum.includes(weather))throw Error('Проверь описание, время и погоду этапа');
    const key=tasks.join(',');
    if(seen.has(key))throw Error('Не повторяй одинаковые этапы');
    seen.add(key);
    return {tasks:[...tasks],story,time,weather};
  });
}
export function seasonFor(game){
  if(game?.stages||game?.director?.boss||game?.director?.paths.length||game?.blockChapter)return 'campaign';
  if(!game?.program)return;
  const keys=savedMissions(game);
  if(keys.length)return keys.length===1&&keys[0]==='football'?'match':'festival';
  if(game.program.code.startsWith('let stage=0, served=0, ready=0;'))return 'festival';
}

export function prepareSeason(game){
  const season=seasonFor(game);
  if(!season)return game;
  return {...game,season,...(season==='match'?{title:'Большой матч · 3 на 3',story:'Два тайма по минуте. Забей больше голов в красные ворота.'}:{})};
}

export function routeFor(spec){
  if(spec.season==='campaign'){
    const routes=[null],{paths,boss}=spec.director||{};
    if(paths?.length)routes.push([paths[1].task]);
    for(const s of spec.stages||[])if(s.tasks[0]!=='football')routes.push(s.tasks);
    if(spec.blockChapter)routes.push('blocks');
    if(boss&&!spec.stages?.some(s=>s.tasks.includes(boss.kind)))routes.push([boss.kind]);
    if(spec.stages?.at(-1).tasks[0]==='football')routes.push('match');
    return routes;
  }
  if(spec.season==='match')return ['match'];
  const keys=savedMissions(spec);
  if(keys.includes('football'))return [null,'match'];
  const main=keys[0]||'pizza';
  const rest=stories[main].split(' ').filter(k=>!keys.includes(k));
  const [a,b,c,d]=[...rest,...keys.slice(1)];
  if(keys.length===3)return [null,[a,main,b],[keys[1],rest[2]||a,keys[2]],[b,keys[2],main],[keys[1],main,a]];
  return [null,[a,main,b],[b,c,main],[main,d,a],[c,keys[1]||a,main]];
}

// One journal covers all stages, including the deliberate button press between them.
export function createRun(spec,allowedText){
  if(!spec.season)return createProgram(spec.program.code,allowedText);
  const routes=routeFor(spec);
  let inner,total=0,chosen;
  const paths=spec.director?.paths;
  // Both server replay and the renderer receive the same input on the transition frame.
  const first=savedMissions(spec)[0];
  const fork=first==='clinic'?['garden','pets']:first==='detective'?['lantern','maze']:
    spec.season==='festival'&&spec.program.code.includes('festivalV2=1')&&routes.length===5&&first?[routes[1][2],routes[1][0]]:null;
  const second=fork&&spec.season==='festival'&&routes.length===5&&spec.program.code.includes('beaconStory=1');
  let detour=false,coast=false;
  const run={index:0,
    get helped(){return detour;},
    get fork(){
      if(spec.season==='campaign')return run.waiting&&!run.index&&paths?.length?paths.map(p=>p.label):null;
      if(!run.waiting||routes.length!==5)return null;
      if(run.index===0)return fork;
      if(run.index===2&&second)return ['coast','square'];
      return null;
    },
    rounds:routes.length,waiting:false,
    get objects(){return inner.objects;},get assets(){return inner.assets;},get radius(){return inner.radius;},get flight(){return inner.flight;},
    get state(){return inner.state;},get match(){return inner.match;},get board(){return inner.board;},
    get focus(){return inner.focus;},get inReach(){return inner.inReach;},
    get score(){return total+inner.score;},get ended(){return run.waiting?'':inner.ended;},set ended(value){inner.ended=value;},set hint(value){inner.hint=value;},
    get hint(){
      if(chosen&&run.ended==='win')return chosen.ending;
      if(run.fork&&paths?.length)return spec.director.question;
      if(run.fork)return run.index===2?'Этап пройден! Провести корабль сквозь туман или открыть праздник?':
        'Этап пройден! Мира просит о помощи. Куда отправишься?';
      if(run.waiting)return 'Этап пройден! Нажми «Дальше» для продолжения.';
      if(inner.match||routes.length===1)return inner.hint;
      return 'Этап '+(run.index+1)+'/'+routes.length+' · '+inner.hint;
    },
    step(dx,dz,action,dt,jump=false){
      if(run.waiting){
        if(!action)return;
        if(run.fork&&paths?.length){
          chosen=paths[dx<-.9?0:1];
          routes[1]=[chosen.task];
        }else if(run.fork&&run.index===2&&dx<-.9){
          coast=true;
          routes[3]=[...new Set(['solar','lighthouse',first])];
        }else if(run.fork&&dx<-.9){
          detour=true;
          routes[1]=[fork[0],first,fork[1]];
        }
        total+=inner.score;run.index++;begin();
        return;
      }
      inner.step(dx,dz,action,dt,jump);
      if(inner.ended==='win'&&run.index+1<routes.length)run.waiting=true;
    }
  };
  function begin(){
    run.waiting=false;
    const route=routes[run.index];
    const stage=route==='match'?spec.stages?.at(-1):spec.stages?.find(s=>s.tasks===route);
    if(route==='match'){
      inner=football(spec.difficulty,spec.world.seed);
      if(stage&&spec.robotTeam)for(const o of inner.objects.values())if(o.team===-1&&o.model==='buddy')o.model='robot';
      run.stage={...spec,story:'Ты за синих. Удар в красные ворота, назад + удар — пас',program:{test:[{to:'m0_ball',press:true}]}};
    }else{
      run.stage=route?chapterMission(spec,route,run.index,detour,coast):spec;
      if(detour&&run.index>0){
        const story=first==='clinic'?'Ты вырастил корм для питомника. Помоги остальным зверятам!':first==='detective'?'На свет фонарей вышел свидетель. Найди улики и пройди лабиринт!':'Мира запомнила твою помощь. Друзья принесут батарею ближе к площади.';
        run.stage={...run.stage,story:run.index===1?story:run.stage.story,
          world:{...run.stage.world,time:first==='clinic'?'day':'night'}};
      }
      if(coast){
        run.stage.world={...run.stage.world,time:run.index===3?'dusk':'night',weather:run.index===3?'fog':'clear'};
        run.stage.story=run.index===3?'Маяк погас в тумане. Восстанови питание и покажи кораблю путь к берегу.':
          detour?'Друзья нашли линзу! Вместе проведите корабль к пирсу.':'Корабль ждёт сигнала. Найди линзу и зажги огонь на пирсе.';
      }
      inner=createProgram(run.stage.program.code,allowedText);
    }
    if(stage){
      const {time,weather,story}=stage;
      run.stage={...run.stage,world:{...run.stage.world,time,weather},story:inner.match?story+' · Назад + удар — пас':story};
    }
    if(chosen&&run.index===1)run.stage.story=chosen.story;
    const boss=spec.director?.boss;
    if(boss&&Array.isArray(route)&&route.includes(boss.kind))run.stage.story=boss.name+' · '+boss.story;
  }
  begin();return run;
}
