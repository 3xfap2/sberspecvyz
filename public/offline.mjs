import { suitableText } from './child-text.mjs';
import {prepareSeason} from './season.mjs';
import { buildMissions, missionIds, missionStory } from './missions.mjs';
import { playGame } from './play3d.mjs';
import {mountCatalog} from './task-catalog.mjs';

const $=id=>document.getElementById(id);
const input=document.querySelector('textarea');
const historyKey='igrolab-local-recent-v1';
async function loadRecent(){
  let list;
  try { list=JSON.parse(await deviceStore.get(historyKey)||'[]'); }
  catch { $('feedback').textContent='Не удалось прочитать историю. Можно начать новую игру.';return []; }
  if(!Array.isArray(list))return [];
  return list.filter(item=>typeof item?.text==='string'&&suitableText(item.text,300)&&
    ['easy','normal','hard'].includes(item.difficulty)).slice(0,8);
}
let recent=await loadRecent();
function saveRecent(entries){
  try{deviceStore.set(historyKey,JSON.stringify(entries)).catch(()=>{$('feedback').textContent='Не удалось сохранить историю на устройстве.';});}
  catch{
    $('feedback').textContent='Не удалось сохранить историю на устройстве.';
    return;
  }
  recent=entries;display();
}
let session,active;
function button(parent,label,click){
  const btn=document.createElement('button');
  btn.type='button';btn.textContent=label;btn.onclick=click;$(parent).append(btn);return btn;
}
function display(){
  $('recent').replaceChildren();
  if(!recent.length)$('recent').textContent='Здесь появятся твои игры на этом устройстве.';
  for(const entry of recent){
    const play=button('recent',entry.text,()=>start(entry));
    const remove=button('recent','Удалить',()=>{
      const dialog=$('removeGame');
      dialog.querySelector('strong').textContent=entry.text;
      dialog.returnValue='';dialog.showModal();
      dialog.onclose=()=>{
        if(dialog.returnValue!=='remove')return;
        saveRecent(recent.filter(item=>item!==entry));
      };
    });
    remove.setAttribute('aria-label','Удалить игру '+entry.text);
    const group=document.createElement('span');
    group.append(play,remove);$('recent').append(group);
  }
  const keys=missionIds(input.value);
  $('story').hidden=keys.length<2||keys.length>3;
  $('story').textContent=$('story').hidden?'':missionStory(keys);
}
mountCatalog($('offlineTasks'),input,$('options'));
input.addEventListener('input',()=>{$('feedback').textContent='';display();});
function stop(){
  session?.abort();session=null;
  $('game').hidden=true;document.querySelector('main').hidden=false;
}
async function start(entry){
  const {text,difficulty}=entry;
  if(!suitableText(text,300)){ $('feedback').textContent='Опиши игру без грубых слов, опасных тем и личных данных.';return; }
  input.value=text;$('difficulty').value=difficulty;
  input.dispatchEvent(new Event('input'));
  $('feedback').textContent='';
  if(missionIds(text).length>3){$('feedback').textContent='Оставь до трёх заданий для одной игры.';return;}
  let game;
  try {game=prepareSeason(buildMissions(text,null,difficulty));}
  catch { $('feedback').textContent='У этих заданий не нашлось пути до финиша. Попробуй другую комбинацию.';return; }
  if(!game){$('feedback').textContent='Добавь одно из заданий под полем.';return;}
  session?.abort();
  const controller=session=new AbortController();
  active=entry;
  const {signal}=controller;
  document.querySelector('main').hidden=true;$('game').hidden=false;
  $('title').textContent=game.title;$('questStatus').dataset.won='false';
  $('questStatus').textContent='Готовим мир…';
  try{
    await playGame({game,signal,canvas:$('questCanvas'),controls:$('questControls'),status:$('questStatus'),goal:$('goal'),cue:gameMusic.cue});
    if(signal.aborted)return;
    gameMusic.start(game,signal);
  }catch(error){
    if(signal.aborted)return;
    console.error(error);stop();$('feedback').textContent='Не удалось запустить 3D. Проверь поддержку WebGL.';return;
  }
  saveRecent([entry,...recent.filter(item=>item.text!==text)].slice(0,8));
}
$('back').onclick=stop;
$('restart').onclick=()=>start(active);
$('connect').onclick=()=>location.href=location.hostname==='offline.igrolab.invalid'?'https://offline.igrolab.invalid/connect':'/';
document.querySelector('#studio form').onsubmit=e=>{e.preventDefault();start({text:input.value.trim().replace(/\s+/gu,' '),difficulty:$('difficulty').value});};
display();
