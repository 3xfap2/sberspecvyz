import {demoWorld} from './procedural.mjs';
import {requestedHero} from './hero-choice.mjs';
import {sample} from './expedition.mjs';

export const isFree=spec=>typeof spec?.program?.code==='string'&&/^let roamingV[12]=1,/.test(spec.program.code);

// Optional activities share one arena. Only an explicit action at the portal
// ends the run. The same interpreter replays inputs on the server.
export function freeWorld(prompt,current=null,difficulty='normal'){
  const world=demoWorld(prompt,current?.world);
  const theme=/космо|планет|луне|марс/iu.test(prompt)?'space':/океан|мор[ея]|риф|подвод/iu.test(prompt)?'ocean':
    /сладк|конфет/iu.test(prompt)?'candy':/лес/iu.test(prompt)?'forest':current?.theme||'forest';
  const name=({snow:'Снежные холмы',city:'Город огней',volcano:'Вулканические земли',desert:'Песчаные дюны'})[world.biome]||
    ({forest:'Лесная долина',space:'Звёздная долина',ocean:'Лазурный риф',candy:'Карамельные холмы'})[theme];
  const fly=!/без пол[её]т|без крыльев/iu.test(prompt)&&(/летать|пол[её]т|летаю|дракон|крылья/iu.test(prompt)||current?.program?.code.includes('flight();'));
  const item=theme==='ocean'?'shell':theme==='space'?'star':'crystal';
  const seconds={easy:12,normal:8,hard:5}[difficulty];
  let setup='arena(44);'+(fly?'flight();':'');
  const add=(id,model,x,z,size)=>{setup+='spawn("'+id+'","'+model+'",'+Math.round(x)+','+Math.round(z)+','+size+');';};
  add('portal','ring',0,-10,3);add('friend','pup',-4,4,1.7);
  add('ball','ball',5,5,1.3);add('net','goal',5,16,4);
  add('treasure','dungeon_chest_gold',0,10,2.4);
  add('spring','pad',0,10,3);
  setup+='hide("spring");';
  let tick='hint("Жёлтые точки — находки. Красная — выход.");';
  for(let i=0;i<8;i++){
    const angle=i*Math.PI/4+sample(world.seed,i,4)*.24;
    const r=14+(i%3)*8+sample(world.seed,i,6)*5;
    const id='gem'+i;
    add(id,item,Math.cos(angle)*r,Math.sin(angle)*r,1.6);
    tick+='if(near("'+id+'",1.65+pet*1.35)&&y<2){hide("'+id+'");found+=1;points+=10;'
      +'if(t<until){points+=5;}until=t+'+seconds+';}';
  }
  setup+='hide("treasure");focus("portal");hint("Выбирай путь. Собирай находки или поиграй со щенком.");';
  tick+=`if(pet==0&&near("friend",2.5)){hint("Позови щенка кнопкой действия.");if(action){pet=1;points+=15;}}
    if(pet==1){escort("friend",-1.6);}
    if(near("ball",2.5)&&y<2){hint("Зайди за мяч и нажми действие для удара!");if(action){kick("ball",2*ox("ball")-x,2*oz("ball")-z,12);reset=t+4;}}
    if(touch("ball","net",2)&&reset>0){if(goalMade==0){points+=25;goalMade=1;}hide("ball");reset=0;back=t+1;}
    if(!visible("ball")&&t>=back){move("ball",5,5);show("ball");}
    if(reset>0&&t>=reset){hide("ball");back=t+0.2;reset=0;}
    if(found>=3&&opened==0){show("treasure");if(near("treasure",2.6)){hint("Нажми действие и открой сундук!");if(action){opened=1;points+=30;hide("treasure");show("spring");}}}
    else if(near("spring",1.5)){hint("Батут! Нажми действие для высокого прыжка.");if(action){jump(14);}}
    if(near("portal",2)&&y<2){hint("Завершить прогулку? Нажми действие или иди дальше.");if(action){win("Прогулка завершена!");}}
    score(points);`;
  const code='let roamingV1=1,points=0,found=0,until=0,pet=0,goalMade=0,reset=0,back=0,opened=0;function setup(){'+setup+'}function tick(){'+tick+'}';
  return {title:name+' · Свободный мир',story:'Щенок помогает собирать. За 3 находки появится сундук с батутом. Собирай подряд за '+seconds+' с для бонуса.'+(fly?' Взмахни крыльями для полёта!':''),
    hero:requestedHero(prompt,current)||current?.hero||'explorer',theme,world,difficulty,template:'program',mode:'quest',item,mission:'collect',count:8,speed:3,obstacles:0,
    program:{v:1,code,test:[{to:'friend',press:true,wait:0},{to:'portal',press:true,wait:0}]}};
}
