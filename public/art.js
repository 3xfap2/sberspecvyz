// Private pixel art travels with the author's draft only.
const pixelArt = (() => {
  const panel=document.getElementById('drawHero'), canvas=panel.querySelector('canvas');
  const ctx=canvas.getContext('2d');
  const palette=['#ffffff','#1b2053','#8055ef','#ff5e7b','#ffbe38','#13bfae','#4283ec','#ffd3ab'];
  let ink=1;
  const cells=new Array(144).fill(0);
  function paint(){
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
      panel.querySelector('[aria-pressed=true]').setAttribute('aria-pressed','false');
      ink=index;
      swatch.setAttribute('aria-pressed','true');
    };
    panel.querySelector('.inks').append(swatch);
  });
  function draw(event){
    const rect=canvas.getBoundingClientRect();
    const x=Math.floor(12*(event.clientX-rect.x)/rect.width),y=Math.floor(12*(event.clientY-rect.y)/rect.height);
    if(x>=0&&x<12&&y>=0&&y<12){cells[12*y+x]=ink;paint();}
  }
  canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);draw(e);};
  canvas.onpointermove=e=>{if(canvas.hasPointerCapture(e.pointerId))draw(e);};
  function clear(){cells.fill(0);paint();}
  panel.querySelector('#clearArt').onclick=clear;
  panel.querySelector('#artExample').onclick=()=>{
    const rows=['000000000000','010000000010','012100001210','012211112210','012222222210','012112211210','012112211210','012223322210','001221122100','000111111000','000010010000','000000000000'];
    [...rows.join('')].forEach((c,i)=>cells[i]=Number(c));paint();
  };
  paint();
  return {value:()=>cells.some(Boolean)?cells.join(''):undefined,clear,palette};
})();
