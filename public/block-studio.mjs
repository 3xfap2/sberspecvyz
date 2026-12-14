import {triggers,effects,readRules} from './block-rules.mjs';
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
    {type:'ig_then',message0:'Тогда %1',args0:[menu('effect',effects)],previousStatement:'Then',nextStatement:'When',colour:'#00796d'}
  ]);
  return B;
}

export async function openBlocks({prompt,difficulty,current,save}){
  const dialog=document.createElement('dialog');
  dialog.className='creative-dialog block-dialog';
  dialog.setAttribute('aria-label','Правила игры в Blockly');
  dialog.innerHTML=`
    <header><h2>Правила игры</h2><button class="btn btn--outline btn--sm" type="button" aria-label="Закрыть">×</button></header>
    <p>Меняй слова в блоках и соединяй их по порядку. Можно собрать три правила и вызвать одного босса. Без ИИ.</p>
    <div class="block-board"></div>
    <div class="creative-actions">
      <button class="btn btn--outline btn--sm" type="button" data-add>＋ Правило</button>
      <button class="btn btn--outline btn--sm" type="button" data-remove>Убрать</button>
      <button class="btn btn--accent" type="button" data-run>Сохранить и играть</button>
    </div>
    <p role="status">Загружаем Blockly…</p>`;
  const [close,add,remove,play]=dialog.querySelectorAll('button');
  const status=dialog.querySelector('[role=status]');
  const board=dialog.querySelector('.block-board');
  let workspace,observer;
  add.disabled=remove.disabled=play.disabled=true;
  close.onclick=()=>dialog.close();
  dialog.oncancel=e=>{if(close.disabled)e.preventDefault();};
  dialog.onclose=()=>{observer?.disconnect();workspace?.dispose();dialog.remove();};
  document.body.append(dialog);dialog.showModal();
  try{
    const B=await (library??=loadBlockly().catch(e=>{library=null;throw e;}));
    if(!dialog.open)return;
    workspace=B.inject(board,{
      media:'./vendor/blockly/media/',sounds:false,trashcan:false,comments:false,disable:false,maxBlocks:7,
      grid:{spacing:22,length:2,colour:'#d3cefb'},move:{scrollbars:true,drag:true,wheel:true},
      zoom:{controls:false,wheel:false,pinch:true,startScale:Math.min(1.3,board.clientWidth/303),minScale:.55,maxScale:1.6}
    });
    let width=board.clientWidth;
    observer=new ResizeObserver(()=>{
      B.svgResize(workspace);
      if(width!==board.clientWidth){
        width=board.clientWidth;
        workspace.setScale(Math.min(1.3,width/303));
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
    function append([target,count,effect]){
      const when=block('ig_when'),then=block('ig_then');
      when.setFieldValue(target,'target');when.setFieldValue(String(count),'count');
      then.setFieldValue(effect,'effect');
      let end=start;
      while(end.getNextBlock())end=end.getNextBlock();
      end.nextConnection.connect(when.previousConnection);
      when.nextConnection.connect(then.previousConnection);
      pairs.push([when,then]);
      add.disabled=pairs.length===3;remove.disabled=pairs.length===1;
    }
    function read(){
      const rows=[];
      let b=start.getNextBlock();
      while(b){
        const then=b.getNextBlock();
        if(!then||b.type!=='ig_when'||then.type!=='ig_then')break;
        rows.push([b.getFieldValue('target'),Number(b.getFieldValue('count')),then.getFieldValue('effect')]);
        b=then.getNextBlock();
      }
      if(rows.length*2+1!==workspace.getAllBlocks(false).length)throw Error('Соедини все блоки с началом игры. За каждым «Когда» поставь «Тогда».');
      return readRules(rows);
    }
    for(const row of current?.blocks||[['star',3,'portal']])append(row);
    status.textContent='Число рядом со знаком × можно менять.';
    add.onclick=()=>{
      try{
        read();
        append(pairs.length===1?['pad',2,'friend']:['key',1,'light']);
        workspace.scroll(0,0);
        status.textContent='Добавлено правило '+pairs.length+' из 3.';
      }catch(e){status.textContent=e.message;}
    };
    remove.onclick=()=>{
      for(const b of pairs.pop().reverse())b.dispose(true);
      add.disabled=false;remove.disabled=pairs.length===1;
      workspace.scroll(0,0);status.textContent='Последняя добавленная пара удалена.';
    };
    play.disabled=false;
    play.onclick=async()=>{
      try{
        const game=buildBlocks(prompt,read(),difficulty,current);
        close.disabled=play.disabled=add.disabled=remove.disabled=true;
        status.textContent='Путь проверен. Сохраняем игру…';
        await save(game);
        dialog.close();
      }catch(e){
        status.textContent=e.message;close.disabled=play.disabled=false;
        add.disabled=pairs.length===3;remove.disabled=pairs.length===1;
      }
    };
  }catch(e){status.textContent=e.message;console.error(e);}
}
