import {triggers,effects,readRules,sensors,moves} from './block-rules.mjs';
import {buildBlocks} from './missions.mjs';

let library;
function script(src){
  return new Promise((resolve,reject)=>{
    const tag=document.createElement('script');
    tag.src='./vendor/blockly/'+src;
    tag.onload=resolve;
    tag.onerror=()=>reject(Error('Не удалось загрузить блоки. Проверь соединение и открой редактор снова.'));
    document.head.append(tag);
  });
}
async function loadBlockly(){
  await script('blockly_compressed.js');
  await script('msg/ru.js');
  const B=window.Blockly;
  const menu=(name,labels)=>({type:'field_dropdown',name,options:Object.entries(labels).map(([v,label])=>[label,v])});
  B.defineBlocksWithJsonArray([
    {type:'ig_start',message0:'Начало игры',nextStatement:'When',colour:'#223472'},
    {type:'ig_when',message0:'Когда %1 × %2',args0:[menu('target',triggers),menu('count',{1:'1',2:'2',3:'3',4:'4'})],
      previousStatement:'When',nextStatement:'Then',colour:'#5a37d8'},
    {type:'ig_then',message0:'Тогда %1',args0:[menu('effect',effects)],previousStatement:'Then',nextStatement:['When','Loop'],colour:'#00796d'},
    {type:'ig_loop',message0:'Дрон · повторить %1 раз',args0:[menu('times',{1:'1',2:'2',3:'3'})],
      previousStatement:'Loop',nextStatement:'If',colour:'#b75508'},
    {type:'ig_if',message0:'Если %1',args0:[menu('sensor',sensors)],previousStatement:'If',nextStatement:'Yes',colour:'#1764b4'},
    {type:'ig_yes',message0:'то %1',args0:[menu('yes',moves)],previousStatement:'Yes',nextStatement:'No',colour:'#7735b0'},
    {type:'ig_no',message0:'иначе %1',args0:[menu('no',moves)],previousStatement:'No',nextStatement:'When',colour:'#7735b0'}
  ]);
  return B;
}

export async function openBlocks({prompt,difficulty,current,save}){
  const chapter=!!current?.program&&!current.blocks;
  const dialog=document.createElement('dialog');
  dialog.className='creative-dialog block-dialog';
  dialog.setAttribute('aria-label','Правила игры в Blockly');
  dialog.innerHTML=`
    <header><h2>Правила игры</h2><button class="btn btn--outline btn--sm" type="button" aria-label="Закрыть">×</button></header>
    <p>${chapter?'Этап добавится к твоей истории. Исходная игра останется. ':''}Собери до трёх правил. Добавь дрона к последнему правилу и задай, как он реагирует на тебя. Без запросов к ИИ.</p>
    <div class="block-board"></div>
    <div class="creative-actions">
      <button class="btn btn--outline btn--sm" type="button" data-add>＋ Правило</button>
      <button class="btn btn--outline btn--sm" type="button" data-remove>Убрать</button>
      <button class="btn btn--outline btn--sm" type="button" data-loop>＋ Дрон</button>
      <button class="btn btn--accent" type="button" data-run>Сохранить и играть</button>
    </div>
    <p role="status">Загружаем Blockly…</p>`;
  const [close,add,remove,loop,play]=dialog.querySelectorAll('button');
  const status=dialog.querySelector('[role=status]');
  const board=dialog.querySelector('.block-board');
  let workspace,observer;
  add.disabled=remove.disabled=loop.disabled=play.disabled=true;
  close.onclick=()=>dialog.close();
  dialog.oncancel=e=>{if(close.disabled)e.preventDefault();};
  dialog.onclose=()=>{observer?.disconnect();workspace?.dispose();dialog.remove();};
  document.body.append(dialog);dialog.showModal();
  try{
    const B=await (library??=loadBlockly().catch(e=>{library=null;throw e;}));
    if(!dialog.open)return;
    workspace=B.inject(board,{
      media:'./vendor/blockly/media/',sounds:false,trashcan:false,comments:false,disable:false,maxBlocks:19,
      grid:{spacing:22,length:2,colour:'#d3cefb'},move:{scrollbars:true,drag:true,wheel:true},
      zoom:{controls:false,wheel:false,pinch:true,startScale:Math.min(1.25,board.clientWidth/348),minScale:.55,maxScale:1.6}
    });
    let width=board.clientWidth;
    observer=new ResizeObserver(()=>{
      B.svgResize(workspace);
      if(width!==board.clientWidth){
        width=board.clientWidth;
        workspace.setScale(Math.min(1.25,width/348));
        workspace.scroll(0,0);
      }
    });observer.observe(board);
    function block(type){
      const b=workspace.newBlock(type);
      b.setDeletable(false);b.setEditable(true);b.setMovable(type!=='ig_start');
      b.contextMenu=false;
      b.initSvg();b.render();
      return b;
    }
    const start=block('ig_start');
    start.moveBy(12,14);
    const pairs=[];
    const fields=['times','sensor','yes','no'];
    const types=['ig_loop','ig_if','ig_yes','ig_no'];
    function attach(group,values){
      for(const [i,name] of fields.entries()){
        const part=block(types[i]);
        part.setFieldValue(String(values[i]),name);
        group.at(-1).nextConnection.connect(part.previousConnection);
        group.push(part);
      }
    }
    function refresh(){
      add.disabled=pairs.length===3;remove.disabled=pairs.length===1;
      loop.disabled=false;loop.textContent=pairs.at(-1).length>2?'Убрать дрона':'＋ Дрон';
    }
    function append([target,count,effect,...extra]){
      const when=block('ig_when'),then=block('ig_then');
      when.setFieldValue(target,'target');when.setFieldValue(String(count),'count');
      then.setFieldValue(effect,'effect');
      let end=start;
      while(end.getNextBlock())end=end.getNextBlock();
      end.nextConnection.connect(when.previousConnection);
      when.nextConnection.connect(then.previousConnection);
      pairs.push([when,then]);
      if(extra.length)attach(pairs.at(-1),extra);
      refresh();
    }
    function read(){
      const rows=[];
      let b=start.getNextBlock(),used=1;
      const groups=[];
      while(b){
        const then=b.getNextBlock();
        if(!then||b.type!=='ig_when'||then.type!=='ig_then')break;
        const row=[b.getFieldValue('target'),Number(b.getFieldValue('count')),then.getFieldValue('effect')];
        const group=[b,then];
        b=then.getNextBlock();
        if(b?.type==='ig_loop'){
          for(const [i,name] of fields.entries()){
            if(b?.type!==types[i])throw Error('Соедини повтор с блоками «Если», «то» и «иначе».');
            group.push(b);
            row.push(i?b.getFieldValue(name):Number(b.getFieldValue(name)));
            b=b.getNextBlock();
          }
        }
        used+=group.length;groups.push(group);rows.push(row);
      }
      if(used!==workspace.getAllBlocks(false).length)throw Error('Соедини все блоки с началом игры. За каждым «Когда» поставь «Тогда».');
      pairs.splice(0,pairs.length,...groups);
      return readRules(rows);
    }
    for(const row of current?.blocks||current?.blockChapter||[['star',3,'portal']])append(row);
    loop.onclick=()=>{
      try{
        read();
        const group=pairs.at(-1);
        if(group.length>2)for(const b of group.splice(2).reverse())b.dispose(true);
        else attach(group,[2,'close','bounce','spin']);
        refresh();revealLast();
        status.textContent=group.length>2?'После сбора коснись дрона столько раз, сколько задал в повторе.':'Дрон убран.';
      }catch(e){status.textContent=e.message;}
    };
    function revealLast(){
      requestAnimationFrame(()=>{
        if(!dialog.open)return;
        const height=start.getHeightWidth().height*workspace.scale;
        workspace.scroll(0,Math.min(0,board.clientHeight-height-44));
      });
    }
    status.textContent='Число рядом со знаком × можно менять.';
    add.onclick=()=>{
      try{
        read();
        append(pairs.length===1?['pad',2,'friend']:['key',1,'light']);
        revealLast();
        status.textContent='Добавлено правило '+pairs.length+' из 3.';
      }catch(e){status.textContent=e.message;}
    };
    remove.onclick=()=>{
      for(const b of pairs.pop().reverse())b.dispose(true);
      refresh();
      workspace.scroll(0,0);status.textContent='Последняя добавленная пара удалена.';
    };
    play.disabled=false;
    play.onclick=async()=>{
      try{
        const level=buildBlocks(chapter?'':prompt,read(),difficulty,current);
        const game=chapter?{...current,season:'campaign',blockChapter:level.blocks}:level;
        close.disabled=play.disabled=add.disabled=remove.disabled=loop.disabled=true;
        status.textContent='Путь проверен. Сохраняем игру…';
        await save(game);
        dialog.close();
      }catch(e){
        status.textContent=e.message;close.disabled=play.disabled=false;
        refresh();
      }
    };
  }catch(e){status.textContent=e.message;console.error(e);}
}
