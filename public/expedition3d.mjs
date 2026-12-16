import {startJourney,stepJourney} from './expedition.mjs';
import {streamTerrain} from './terrain3d.mjs';
import {atmosphere} from './atmosphere.mjs';

function buildPlane({B,scene,hero,box,ball,cylinder}) {
  const plane=new B.TransformNode('plane',scene);
  hero.parent=plane;
  hero.scaling.setAll(.57);
  hero.position.set(0,.12,0);
  hero.rotation.y=0;
  ball(1,0,0,0,'#ff5534',plane).scaling.set(1.34,1,4.2);
  box(6,.13,1.22,0,-.08,.38,'#ffb62b',plane);
  for(const side of [-1,1]){
    box(.32,.16,1.25,side*2.35,-.08,.38,'#fffbea',plane);
    box(.06,.48,1.2,side*2.97,.1,.38,'#ee5135',plane);
  }
  box(2.6,.09,.63,0,.24,-1.7,'#ffba31',plane);
  box(.1,1,.62,0,.51,-1.65,'#fe6142',plane).rotation.x=-.3;
  cylinder(.88,.52,0,0,1.82,'#425278',.88,plane).rotation.x=Math.PI/2;
  const propeller=box(.16,2.4,.09,0,0,2.18,'#372e56',plane);
  ball(.44,0,0,2.28,'#ffcb36',plane);
  return {plane,propeller};
}

function input({canvas,controls,signal,plan},state) {
  let jump=false, pointer;
  const takeOff=()=>{jump=true;};
  if(!plan.flight){
    const button=document.createElement('button');
    button.className='btn btn--accent jump-expedition';
    button.type='button';
    button.textContent='Прыжок';
    controls.parentElement.append(button);
    button.addEventListener('pointerdown',takeOff,{signal});
    button.addEventListener('click',e=>{if(!e.detail)takeOff();},{signal});
    window.addEventListener('keydown',e=>{
      if(e.code!=='Space'||e.repeat||/INPUT|TEXTAREA|SELECT/.test(e.target.tagName))return;
      e.preventDefault();takeOff();
    },{signal});
    signal.addEventListener('abort',()=>button.remove(),{once:true});
  }
  canvas.addEventListener('pointerdown',e=>{
    if(!e.isPrimary || e.button!==0)return;
    pointer={id:e.pointerId,x:e.clientX};
    canvas.setPointerCapture(e.pointerId);
  },{signal});
  canvas.addEventListener('pointermove',e=>{
    if(pointer?.id!==e.pointerId)return;
    state.yaw+=(e.clientX-pointer.x)*.006;
    pointer.x=e.clientX;
  },{signal});
  canvas.addEventListener('lostpointercapture',()=>{pointer=null;},{signal});
  return ()=>{const was=jump;jump=false;return was;};
}

export function expeditionScene(context) {
  const {B,scene,plan,camera,compact,hero,controls,status,goal,signal,ring,box,ball,cylinder,
    sun,heroMotion,limbs,marker,reduced,cue}=context;
  const world=context.world;
  const state=startJourney(plan);
  const resume=world?.state.resume?.next;
  if(resume&&plan.stops[resume-1]){
    const {x,y,z}=plan.stops[resume-1];
    Object.assign(state,{x,y,z,next:resume});
  }
  let since=0;
  plan.ringRadius=world?.state.parameters.ringRadius??1;
  const {flight}=plan;
  const vehicle=flight?buildPlane(context):null;
  const player=vehicle?.plane||hero;
  const jump=input(context,state);
  const compass=document.createElement('span');
  compass.className='valley-arrow expedition-arrow';
  compass.textContent='↑';
  compass.setAttribute('aria-hidden','true');
  controls.parentElement.append(compass);
  signal.addEventListener('abort',()=>compass.remove(),{once:true});
  goal.textContent=flight?'Лети сквозь кольца. ↑ газ, ↓ назад, ← → поворот. Высота меняется сама.'
    :'Иди по дороге и зажги маяки. ↑ и ↓ для движения, ← и → для поворота. Пробел — прыжок.';
  const shadow=!compact && scene.getEngine().getCaps().maxTextureSize>=4096 ? new B.ShadowGenerator(1024,sun):null;
  if(shadow) {
    shadow.useBlurExponentialShadowMap=true;
    shadow.blurKernel=8;
    shadow.bias=.0008;
    sun.shadowMinZ=1;
    sun.shadowMaxZ=65;
    sun.shadowFrustumSize=44;
    for(const mesh of player.getChildMeshes())shadow.addShadowCaster(mesh,false);
  }
  scene.ambientColor=new B.Color3(.16,.18,.24);
  const sky=scene.getMeshByName('sky');
  sky.scaling.setAll(2.4);
  camera.maxZ=260;
  const weather=atmosphere({...context,sky,shadow});
  const terrain=streamTerrain({...context,shadows:shadow});
  marker.setEnabled(true);
  const guides=plan.stops.map(({x,y,z},i)=>{
    const node=new B.TransformNode('beacon-'+i,scene);
    node.position.set(x,y,z);
    if(flight)node.scaling.setAll(plan.ringRadius);
    if(flight){
      const size=2*(4.9-plan.challenge*.65);
      const hoop=ring(size,.38,0,0,0,'#ffb327',node);
      hoop.rotation.x=Math.PI/2;
      hoop.applyFog=false;
      for(let j=0;j<12;j++){
        const angle=j*Math.PI/6;
        box(.45,.44,.56,Math.sin(angle)*size/2,Math.cos(angle)*size/2,0,'#fffad3',node,true).rotation.z=-angle;
      }
    } else {
      ring(5.3,.16,0,.19,0,'#ffe161',node);
      for(const side of [-1,1]){
        cylinder(.82,3,side*2.42,1.21,0,'#75506c',.48,node);
        cylinder(.74,.32,side*2.42,2.78,0,'#ef9545',.84,node);
        ball(.87,side*2.42,3.32,0,'#ffe953',node,true);
      }
      const gem=box(.72,.72,.72,0,3.25,0,'#fff052',node,true);
      gem.rotation.z=Math.PI/4;
    }
    return node;
  });
  const aim=new B.Vector3();
  const goalPosition=new B.Vector3();
  let endAt=0, snap=true, last='';
  return (held,dt,aspect,time,low) => {
    const move=Number(held.has('up'))-Number(held.has('down'));
    const turn=Number(held.has('right'))-Number(held.has('left'));
    const prev=state.next;
    if(world){
      const size=world.state.parameters.ringRadius??1;
      if(plan.ringRadius!==size){
        plan.ringRadius=size;
        for(const node of guides)node.scaling.setAll(size);
      }
      if(state.next<guides.length&&state.elapsed-since>90&&!world.state.offer){
        world.event({op:'sample',seconds:91,cleared:false,falls:0,errors:0});
        since=state.elapsed;
      }
    }
    stepJourney(plan,state,turn,move,jump(),dt);
    terrain.update(state,time,low);
    terrain.collide(state);
    weather(state,time,low);
    const {x,y,z,yaw,next,speed,lift,landed}=state;
    const target=plan.stops[next];
    const moving=Math.abs(speed)>.2;
    if(prev!==next){
      if(world&&target){
        world.write('save',{progress:{next}});
        world.event({op:'sample',seconds:Math.max(1,Math.round(state.elapsed-since)),cleared:true,falls:0,errors:0});
        since=state.elapsed;
      }
      cue?.('pass');
      if(!target) endAt=state.elapsed;
    }
    player.position.set(x,y,z);
    player.rotation.y=Math.PI+yaw;
    if(flight) {
      vehicle.propeller.rotation.z+=dt*(reduced?0:8+Math.abs(speed)*2);
      player.rotation.z=reduced?0:state.bank*.39;
      player.rotation.x=-.04+Math.cos(z*.063)*speed*.006;
    } else {
      const stride=moving && !reduced ? Math.sin(time*12) : 0;
      heroMotion?.(moving&&!lift,Math.abs(speed));
      hero.scaling.y=1-(reduced?0:landed*.67);
      hero.rotation.x=reduced?0:-state.climb*.028;
      for(const {arm,leg,side} of limbs){
        arm.rotation.x=lift?1.33:stride*side*.53;
        leg.rotation.x=lift?-.55:-stride*side*.59;
      }
    }
    marker.position.set(x,Math.max(plan.height(x,z),.12)+.085,z);
    marker.scaling.setAll(flight?2:.98-lift*.18);
    guides.forEach((g,i)=>g.setEnabled((flight&&i===next)||i>=next && i<=next+1 && Math.hypot(g.position.x-x,g.position.z-z)<(low?58:103)*(world?.state.parameters.beaconHintRange??1)));
    const dist=target?Math.hypot(target.x-x,target.z-z):0;
    compass.hidden=!target;
    if(target) compass.style.transform='rotate('+(Math.atan2(x-target.x,z-target.z)-yaw)+'rad)';
    const title=flight?'Кольцо':'Маяк';
    const label=target?title+' '+(next+1)+' из '+guides.length+' · '+Math.round(dist)+' м'
      :flight?'Маршрут пройден! Можно летать дальше.':'Все маяки горят! Мир открыт для прогулок.';
    if(label!==last){status.textContent=label; last=label;}
    if(!target && status.dataset.won!=='true') {
      status.dataset.won='true';
      goal.textContent='Продолжай исследовать мир или выбери следующий маршрут.';
    }
    const intro=reduced?0:Math.max(0,1-state.elapsed/2)**3;
    const finish=!reduced && endAt ? Math.sin(Math.min(1,(state.elapsed-endAt)/3)*Math.PI) : 0;
    const angle=yaw+intro*.43+finish*.89;
    const distance=(flight?10:5.15)+(aspect<1?1.45:0)+intro*5+finish*3;
    const cx=x+Math.sin(angle)*distance,cz=z+Math.cos(angle)*distance;
    goalPosition.set(cx,Math.max(plan.height(cx,cz)+1.4,y+(flight?6.1:2.55)+intro*5+finish*2-lift*.48),cz);
    B.Vector3.LerpToRef(camera.position,goalPosition,snap||reduced?1:1-Math.exp(-11*dt),camera.position);
    snap=false;
    const gaze=flight?5:1.75;
    camera.setTarget(aim.set(x-Math.sin(yaw)*gaze,y+(flight?.15:1.1)-lift*.4,z-Math.cos(yaw)*gaze));
    camera.fov=(aspect<1?1.19:.98)+(reduced?0:Math.abs(speed)*.006);
  };
}
