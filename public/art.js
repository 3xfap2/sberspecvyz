// Private pixel art travels with the author's draft only.
function artEditor(panel,draft={}){
  const canvas=panel.querySelector('canvas');
  const ctx=canvas.getContext('2d');
  const palette=['#ffffff','#1b2053','#8055ef','#ff5e7b','#ffbe38','#13bfae','#4283ec','#ffd3ab'];
  let ink=1;
  const types={
    hero:['Герой','Так выглядит твой персонаж в приключениях.'],
    enemy:['Противник','Замени стража, соперника или босса в заданиях, где они есть.'],
    item:['Предмет','Замени звёзды, ключи и кристаллы. Попробуй задание с боссом.'],
    decor:['Окружение','Твой рисунок появится у дорожек. Попробуй нарисовать дерево или дом.']
  };
  const pages={};
  let active='hero',cells;
  for(const [key,[label,help]] of Object.entries(types)){
    const data=key==='hero'?draft.art:draft.sprites?.[key];
    pages[key]=data?[...data].map(Number):new Array(144).fill(0);
    const b=document.createElement('button');
    b.type='button';b.textContent=label;b.dataset.type=key;
    b.onclick=()=>{
      active=key;cells=pages[key];
      panel.querySelector('.art-help').textContent=help;
      for(const tab of panel.querySelectorAll('.art-types button'))tab.setAttribute('aria-pressed',String(tab===b));
      paint();
    };
    panel.querySelector('.art-types').append(b);
  }
  function paint(){
    panel.querySelector('[data-type="'+active+'"]').classList.toggle('painted',cells.some(Boolean));
    cells.forEach((v,i)=>{
      ctx.fillStyle=palette[v];
      ctx.fillRect(i%12*20,Math.floor(i/12)*20,19,19);
    });
  }
  palette.forEach((color,index)=>{
    const swatch=document.createElement('button');
    swatch.type='button';
    swatch.style.backgroundColor=color;
    swatch.setAttribute('aria-label',['Ластик','Тёмный','Фиолетовый','Розовый','Жёлтый','Бирюзовый','Синий','Персиковый'][index]);
    swatch.setAttribute('aria-pressed',String(index===ink));
    swatch.onclick=()=>{
      panel.querySelector('.inks [aria-pressed=true]').setAttribute('aria-pressed','false');
      ink=index;
      swatch.setAttribute('aria-pressed','true');
    };
    panel.querySelector('.inks').append(swatch);
  });
  function draw(event){
    const rect=canvas.getBoundingClientRect();
    const samples=event.getCoalescedEvents?.();
    for(const point of samples?.length?samples:[event]){
      const x=Math.floor(12*(point.clientX-rect.x)/rect.width),y=Math.floor(12*(point.clientY-rect.y)/rect.height);
      if(x>=0&&x<12&&y>=0&&y<12)cells[12*y+x]=ink;
    }
    paint();
  }
  canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);draw(e);};
  canvas.onpointermove=e=>{if(canvas.hasPointerCapture(e.pointerId))draw(e);};
  function clear(){cells.fill(0);paint();}
  panel.querySelector('[data-art=clear]').onclick=clear;
  panel.querySelector('[data-art=example]').onclick=()=>{
    const rows=['000000000000','010000000010','012100001210','012211112210','012222222210','012112211210','012112211210','012223322210','001221122100','000111111000','000010010000','000000000000'];
    const sample={
      enemy:['000000000000','000010010000','000040040000','001111111100','012222222210','012311113210','012311113210','012222222210','001111111100','000320023000','001110011100','000000000000'],
      item:['000000000000','000004400000','000045540000','000455554000','004555555400','045555555540','004555555400','000455554000','000045540000','000004400000','000000000000','000000000000'],
      decor:['000005500000','000055550000','000555555000','005555555500','000555555000','005555555500','055555555550','000044440000','000044440000','000044440000','000044440000','000044440000']
    };
    [...(sample[active]||rows).join('')].forEach((c,i)=>cells[i]=Number(c));paint();
  };
  const selectHero=()=>panel.querySelector('[data-type=hero]').click();
  selectHero();
  return {
    value(){
      const sprites={};
      for(const key of ['enemy','item','decor'])if(pages[key].some(Boolean))sprites[key]=pages[key].join('');
      return {art:pages.hero.some(Boolean)?pages.hero.join(''):undefined,sprites:Object.keys(sprites).length?sprites:undefined};
    },
    clear(){
      for(const page of Object.values(pages))page.fill(0);
      for(const tab of panel.querySelectorAll('.painted'))tab.classList.remove('painted');
      selectHero();
    },palette
  };
}
const artPanel=document.getElementById('drawHero');
artPanel.querySelector('#clearArt').dataset.art='clear';
artPanel.querySelector('#artExample').dataset.art='example';
const artTemplate=artPanel.cloneNode(true);
const pixelArt=artEditor(artPanel);
