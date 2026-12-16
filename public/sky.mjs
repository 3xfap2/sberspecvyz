import {ground,journey,advance,distance,fly,newFlight,clamp} from './sky-world.mjs';
import {paintWorld,dragon} from './sky-art.mjs';

const $=id=>document.getElementById(id);
const canvas=document.querySelector('canvas'),B=window.BABYLON;
const mobile=matchMedia('(pointer:coarse)').matches||innerWidth<950;
const keys=new Set(),s=newFlight();
const touchKeys=document.querySelectorAll('[data-key]');
const down=k=>Number(keys.has(k));
let pitch=.37,drag=null;
function reset(){
  keys.clear();drag=null;
  touchKeys.forEach(b=>b.classList.remove('active'));
}
function act(){advance(s);}
$('action').onclick=act;
$('help').onclick=()=>{
  s.speech='Стрелки для движения. Зажми «Взлететь» для набора высоты, «Ниже» для посадки. Проведи по небу, чтобы повернуть.';
  s.time=8;
};
for(const b of touchKeys){
  b.onpointerdown=e=>{
    b.setPointerCapture(e.pointerId);keys.add(b.dataset.key);b.classList.add('active');
  };
  b.onlostpointercapture=()=>{keys.delete(b.dataset.key);b.classList.remove('active');};
}
window.onkeydown=e=>{
  if(e.code==='KeyE'&&!e.repeat)act();
  if(['Space','KeyW','KeyS','KeyA','KeyD','ShiftLeft','ShiftRight'].includes(e.code)){
    e.preventDefault();keys.add(e.code);
  }
};
window.onkeyup=e=>keys.delete(e.code);
window.onblur=reset;
canvas.onpointerdown=e=>{
  canvas.setPointerCapture(e.pointerId);
  drag={id:e.pointerId,x:e.clientX,y:e.clientY};
};
canvas.onpointermove=e=>{
  if(drag?.id!==e.pointerId)return;
  s.yaw+=(e.clientX-drag.x)*.006;
  pitch=clamp(pitch+(e.clientY-drag.y)*.003,-.12,1.05);
  drag.x=e.clientX;drag.y=e.clientY;
};
canvas.onlostpointercapture=()=>drag=null;
if(window.IgrolabOrientation)window.IgrolabOrientation.game(true);
window.addEventListener('pagehide',()=>window.IgrolabOrientation?.game(false));
if(!BABYLON.Engine.isSupported()){
  $('goal').textContent='Для полёта нужен WebGL. Попробуй другой браузер.';
}else{
  const engine=new B.Engine(canvas,!mobile,{stencil:false,preserveDrawingBuffer:false});
  const scene=new B.Scene(engine);
  const camera=new B.FreeCamera('chase',B.Vector3.Zero(),scene);
  camera.minZ=.15;camera.maxZ=360;camera.fov=.99;
  function resize(){
    engine.setHardwareScalingLevel(Math.max(.7,1/devicePixelRatio,Math.sqrt(innerWidth*innerHeight/(mobile?900000:2200000))));
    engine.resize();
  }
  window.addEventListener('resize',resize);resize();
  const update=paintWorld(scene,camera,mobile),hero=dragon(scene);
  let t=0,previous=performance.now(),lastStage=-1,frames=0;
  const aim=B.Vector3.Zero();
  function frame(dt){
    const turn=down('KeyD')-down('KeyA');
    const input={turn,forward:down('KeyW')-down('KeyS'),up:down('Space'),down:down('ShiftLeft')||down('ShiftRight')};
    for(let remaining=dt;remaining>0;remaining-=1/60)fly(s,input,Math.min(1/60,remaining));
    const {x,y,z,yaw,stage}=s,ux=Math.sin(yaw),uz=Math.cos(yaw);
    hero.root.position.set(x,y+.84+.08*Math.sin(3*t),z);
    hero.root.rotation.y=yaw;
    hero.root.rotation.x=-s.vy*.028;
    hero.pose(t,!s.landed,-turn*.28);
    update(s,t,dt);
    const reach=innerHeight>innerWidth?14:10;
    const d=reach*Math.cos(pitch);
    let lift=reach*Math.sin(pitch)+2.35;
    for(let j=1;j<=6;j++){
      const f=j/6;
      lift=Math.max(lift,(ground(x-ux*d*f,z-uz*d*f)+1-y-1.1)/f+1.1);
    }
    camera.position.set(x-ux*d,Math.max(1.3,y+lift),z-uz*d);
    camera.setTarget(aim.set(x+ux*7,y+4.1-6*pitch,z+uz*7));
    const p=journey[stage];
    if(lastStage!==stage){
      lastStage=stage;
      $('chapter').textContent='Острова тёплого ветра · '+(p?(stage+1)+'/'+journey.length:'Финал');
      $('goal').textContent=p?.title||'Малыш дома! Свободный полёт';
      $('distance').hidden=!p;
      $('action').textContent=(mobile?'':'E · ')+(p?.button||'');
    }
    if(p){
      const meters=distance(s,p);
      $('bearing').style.transform='rotate('+(Math.atan2(p.x-x,p.z-z)-yaw)+'rad)';
      const text=Math.round(meters)+' м'+(p.y>y+3?' · выше':p.y<y-3?' · ниже':'');
      if($('range').textContent!==text)$('range').textContent=text;
      $('action').hidden=p.ring||meters>5;
    }else $('action').hidden=true;
    $('speech').hidden=!s.time&&!s.blocked;
    const note=s.blocked?'Набери высоту, чтобы перелететь препятствие':s.speech;
    if(!$('speech').hidden&&$('speech').textContent!==note)$('speech').textContent=note;
    scene.render();
  }
  engine.runRenderLoop(()=>{
    const now=performance.now();
    if(document.hidden){previous=now;return;}
    if(mobile&&now-previous<30)return;
    const dt=Math.min(.1,(now-previous)/1000);
    t+=dt;previous=now;frame(dt);
    if(++frames===1)canvas.dataset.ready='true';
  });
}
