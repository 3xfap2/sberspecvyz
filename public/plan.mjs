import {missionIds, savedMissions, stageTasks} from './missions.mjs';
import {requestedHero} from './hero-choice.mjs';
import {heroNames} from './heroes.mjs';
import {demoWorld} from './procedural.mjs';
import {wants} from './director.mjs';

const names={native:'основной мир',snow:'зима',desert:'пустыня',volcano:'вулкан',city:'город',
  day:'день',night:'ночь',dusk:'вечер',rain:'дождь',clear:'ясно',snowfall:'снегопад',fog:'туман',
  easy:'лёгкая',normal:'обычная',hard:'сложная',race:'гонка',islands:'паркур'};
export function plan(text,current,difficulty){
  const hero=requestedHero(text,current);
  const old=savedMissions(current);
  const tasks=missionIds(text,old);
  const world=demoWorld(text,current?.world);
  const fields=[];
  function field(label,key,before,after,labels=names){
    if(after==null||current&&before===after)return;
    const show=v=>labels[v]||v;
    fields.push({label,key,value:after,text:(before?show(before)+' → ':'')+show(after)});
  }
  field('Герой','hero',current?.hero,hero,heroNames);
  if(!current||/замок|башн|маяк|пирамид|развалин|руин/iu.test(text)){
    if(world.landmark!=='none')field('Ориентир','landmark',current?.world?.landmark,world.landmark,
      {castle:'замок',tower:'башня',ruins:'руины',pyramid:'пирамида',none:'нет'});
  }
  for(const [key,label] of [['biome','Место'],['time','Время'],['weather','Погода']]){
    if(current||world[key]!==({biome:'native',time:'day',weather:'clear'})[key]||
       (key==='time'&&/дн[её]м|утром/iu.test(text)))
      field(label,key,current?.world?.[key],world[key],key==='weather'?{...names,snow:'снегопад'}:names);
  }
  field('Сложность','difficulty',current?.difficulty,difficulty);
  const need=wants(text);
  for(const [key,label] of [['paths','Два пути с разными финалами'],['npc','Разговор с персонажем'],['boss','Три испытания босса']]){
    if(need[key])fields.push({label:'Сюжет',key,value:true,text:label});
  }
  if(!tasks.length)field('Игра','template',current?.template,/гонк|гоня|гонщ/iu.test(text)?'race':/паркур/iu.test(text)?'islands':null);
  for(const id of tasks.filter(k=>!old.includes(k)))fields.push({label:'Цель',key:'task',value:id,text:stageTasks[id]});
  for(const id of old.filter(k=>!tasks.includes(k)))fields.push({label:'Убрать',key:'remove',value:id,text:stageTasks[id]});
  return fields;
}
export function comparePlan(fields,game){
  const keys=new Set([...savedMissions(game),...(game.stages||[]).flatMap(s=>s.tasks)]);
  if(game.director?.boss)keys.add(game.director.boss.kind);
  const story={paths:game.director?.paths.length===2||game.season==='festival'&&game.program.code.includes('festivalV2=1'),
    npc:game.director?.cast.some(c=>c.role==='npc')||false,boss:['giant','storm','frost'].some(k=>keys.has(k))};
  return fields.map(f=>{
    const verified=Object.hasOwn(story,f.key)?story[f.key]:f.key==='task'?keys.has(f.value):f.key==='remove'?keys.size>0&&!keys.has(f.value):
      (game.world?.[f.key]??game[f.key])===f.value;
    return {...f,verified};
  });
}
export function showPlan(target,text,current,difficulty){
  target.replaceChildren();
  if(!text.trim())return;
  const lines=plan(text,current,difficulty);
  const title=document.createElement('strong');
  title.textContent=current?'Что изменится · прогноз':'Как я тебя понял';
  target.append(title);
  for(const line of lines){
    const row=document.createElement('div');
    row.textContent=line.label+' · '+line.text;
    target.append(row);
  }
  const note=document.createElement('small');
  note.textContent=lines.filter(f=>f.key==='task').length>3?'Оставь до трёх заданий.':
    !lines.some(f=>f.key!=='difficulty')?'Уточни, кто играет и что нужно сделать. Например, робот строит мост.':
    'Это предварительный разбор. Чтобы изменить план, поправь текст выше.';
  target.append(note);
  if(current)return;
  const options=document.createElement('details');
  const titleEdit=document.createElement('summary');
  titleEdit.textContent='Уточнить идею';
  options.append(titleEdit);
  for(const [label,prefix] of [['Сыграть за робота','Играю за робота. '],['Сыграть за панду','Играю за панду. '],
    ['Добавить кафе','Открой кафе. '],['Добавить мост','Построй мост. ']]){
    const button=document.createElement('button');
    button.type='button';button.className='btn btn--outline';button.textContent=label;
    button.onclick=()=>{
      const box=document.getElementById('cabIdeaInput');
      const base=box.value.replace(/^Играю за (робота|панду)\. /u,'');
      const next=prefix.startsWith('Играю')?prefix+base:box.value.trim()+'. '+prefix.trim();
      if(next.length>box.maxLength){note.textContent='Сократи идею, чтобы поместилась правка.';return;}
      box.value=next;
      box.dispatchEvent(new Event('input',{bubbles:true}));
    };
    options.append(button);
  }
  target.append(options);
}
export async function share(node,id){
  const url=location.origin+'/?play='+encodeURIComponent(id);
  const box=document.createElement('details');
  const label=document.createElement('summary');
  label.textContent='Поделиться игрой · QR-код';
  const link=document.createElement('a');
  link.href=url;link.textContent=url;link.style.overflowWrap='anywhere';
  box.append(label,link);node.append(box);
  box.addEventListener('toggle',async()=>{
    if(!box.open||box.querySelector('canvas'))return;
    try{
      const {default:QR}=await import('./vendor/qr.mjs');
      const qr=new QR(-1,0);qr.addData(url);qr.make();
      const n=qr.getModuleCount(),c=document.createElement('canvas');
      c.width=c.height=(n+8)*6;
      c.style.cssText='display:block;width:min(240px,100%);margin:auto';
      c.setAttribute('aria-label','QR-код опубликованной игры');
      const g=c.getContext('2d');g.fillStyle='white';g.fillRect(0,0,c.width,c.height);
      g.fillStyle='black';
      for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(qr.isDark(y,x))g.fillRect(24+x*6,24+y*6,6,6);
      box.prepend(c);box.prepend(label);
    }catch{label.textContent='Открой ссылку на игру';}
  });
}
