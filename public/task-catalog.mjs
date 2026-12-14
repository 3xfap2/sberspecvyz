import {adventures,districts} from './adventures.mjs';
import {missionIds,missionStory} from './missions.mjs';

const quick={
  football:'Футбол',delivery:'Курьер',pizza:'Пиццерия',bridge:'Построй мост',maze:'Пройди лабиринт',
  garden:'Вырасти тыкву',pets:'Питомник',cafe:'Кафе',lighthouse:'Почини маяк',parking:'Парковка',
  chase:'Погоня',town:'Построй город',melody:'Мелодия',volcano:'Спаси яйца от лавы',rescue:'Отведи друзей к ракете',
  fish:'Аквариум',trade:'Обменяй ракушки',lantern:'Зажги фонари',solar:'Почини солнечные панели',traffic:'Светофоры'
};
export const taskLabels={...quick,detective:'Детектив',clinic:'Ветеринар',
  ...Object.fromEntries(Object.entries(adventures).map(([id,m])=>[id,m.label]))};

const normalize=text=>text.trim().toLowerCase().replaceAll('ё','е');
export function mountCatalog(root,input,shortcuts){
  root.className='task-catalog';
  root.innerHTML='<summary>Все задания · '+Object.keys(taskLabels).length+'</summary>'+
    '<div class="task-filters"><input type="search" aria-label="Поиск по всем темам" placeholder="Найди задание" maxlength="60">'+
    '<select aria-label="Тема заданий"></select></div><div class="task-list"></div><div role="status"></div>';
  const search=root.querySelector('input'),filter=root.querySelector('select');
  const list=root.querySelector('.task-list'),note=root.querySelector('[role=status]');
  for(const [name] of districts)filter.add(new Option(name));
  const all=new Option('Все темы');
  all.disabled=true;filter.add(all);
  let topic=0;
  const buttons=[];
  function refresh(){
    const keys=missionIds(input.value);
    for(const [id,btn] of buttons)btn.setAttribute('aria-pressed',String(keys.includes(id)));
    note.textContent='Выбрано '+keys.length+' из 3';
  }
  function toggle(id,feedback){
    const parts=input.value.split(' · ').filter(Boolean);
    const index=parts.indexOf(taskLabels[id]);
    if(index>=0)parts.splice(index,1);
    else if(missionIds(input.value).includes(id)){
      feedback.textContent='Задание уже есть в описании. Измени текст наверху.';return;
    }else parts.push(taskLabels[id]);
    const next=parts.join(' · ');
    if(next.length>input.maxLength){feedback.textContent='Сократи описание до '+input.maxLength+' символов.';return;}
    if(index<0&&missionIds(next).length>3){feedback.textContent='Уже три задания. Сними одно, чтобы добавить новое.';return;}
    input.value=next;
    input.dispatchEvent(new Event('input',{bubbles:true}));
  }
  function add(parent,id){
    const btn=document.createElement('button');
    btn.type='button';btn.textContent=taskLabels[id];btn.onclick=()=>toggle(id,parent===shortcuts?document.getElementById('feedback'):note);
    buttons.push([id,btn]);parent.append(btn);
  }
  if(shortcuts)for(const id of Object.keys(quick))add(shortcuts,id);
  const entries=districts.flatMap(([name,ids])=>ids.split(' ').map(id=>{
    add(list,id);
    return {btn:list.lastChild,name,text:normalize(taskLabels[id]+' '+missionStory([id]))};
  }));
  function show(){
    const query=normalize(search.value);
    filter.selectedIndex=query?districts.length:topic;
    let count=0;
    for(const {btn,name,text} of entries){
      btn.hidden=query?!text.includes(query):name!==filter.value;
      if(!btn.hidden)count++;
    }
    list.scrollTop=0;refresh();
    if(!count)note.textContent='Ничего не нашлось. Попробуй другое слово.';
  }
  search.oninput=show;
  search.onkeydown=event=>{if(event.key==='Enter')event.preventDefault();};
  filter.onchange=()=>{topic=filter.selectedIndex;search.value='';show();};
  input.addEventListener('input',refresh);
  root.ontoggle=refresh;
  show();
}
