import {stageTasks} from './missions.mjs';
import {createProgram} from './game-program.mjs';
import {suitableText} from './child-text.mjs';

export const guardians=['giant','storm','frost'];
export const trials=['pulse','hold','touch'];
export const trails=['circle','wave','still'];
export const chases=['steady','dash','watch'];
export const pathTasks=Object.keys(stageTasks).filter(k=>k!=='football'&&!guardians.includes(k));

function check(valid){
  if(!valid)throw Error('Проверь развилку, реплики и правила встречи со стражем.');
}
function line(text,n){
  check(suitableText(text,n));
  return text.trim();
}
function pick(value,list){
  check(list.includes(value));
  return value;
}

// Narrative data never becomes executable source. All references belong to the opening scene.
export function readDirector(raw,program){
  const scene=createProgram(program.code);
  const {paths=[],cast=[],boss=null}=raw;
  check(Array.isArray(paths)&&[0,2].includes(paths.length)&&Array.isArray(cast)&&cast.length<=8);
  const allowed= boss ? pathTasks : [...pathTasks,...guardians];
  const out={paths:paths.map(p=>({label:line(p.label,22),task:pick(p.task,allowed),
    story:line(p.story,100),ending:line(p.ending,85)}))};
  if(paths.length){
    for(const k of ['task','label','ending'])check(out.paths[0][k].toLowerCase()!==out.paths[1][k].toLowerCase());
    out.question=line(raw.question,80);
  }
  if(boss)out.boss={name:line(boss.name,26),kind:pick(boss.kind,guardians),
    first:pick(boss.first,trials),second:pick(boss.second,trails),third:pick(boss.third,chases),
    story:line(boss.story,100)};
  const seen=new Set();
  out.cast=cast.map(({id,role,lines})=>{
    check(scene.objects.has(id)&&!seen.has(id));seen.add(id);
    pick(role,['enemy','item','decor','npc']);
    if(role!=='npc')return {id,role};
    check(program.test.some(s=>s.to===id&&s.press)&&Array.isArray(lines)&&lines.length===4);
    return {id,role,lines:lines.map((s,i)=>line(s,[24,90,42,90][i]))};
  });
  return out;
}

export function wants(text){
  function request(pattern){
    const remove=new RegExp('(?:без|убери|убрать|удали|не хочу|не добавляй)\\s+(?:[а-яё]+\\s+){0,1}(?:'+pattern.source+')','iu');
    return remove.test(text)?false:pattern.test(text)?true:undefined;
  }
  return {paths:request(/развилк|разные концовк|две концовк|два финала|выбор пути|ветвящ|несколько концовок/iu),
    boss:request(/босс|тр[её]хфазн.{0,9}страж/iu),npc:request(/диалог|поговор|бесед|разговар/iu)};
}
