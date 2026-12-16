import {isFree} from './free-world.mjs';
import { isCarried, padProgress } from './game-program.mjs';
import { animateHero } from './models.mjs';
import { mira } from './world-ui.mjs';
import { missionGuide } from './mission-guide.mjs';
import { districts } from './districts.mjs';
import { sample } from './expedition.mjs';

export function castFor(program,roles){
  const cast=new Map();
  for(const o of program.objects.values()){
    if(o.model!=='buddy')continue;
    const role=o.id.endsWith('_patient')?'cat':o.team||/(?:^|_)(?:keeper|coach)$/.test(o.id)?'footballer':
      /(?:^|_)postman$/.test(o.id)?'courier':/(?:^|_)(?:pal|mate)$/.test(o.id)?'astronaut':'explorer';
    if(/(?:^|_)bot$/.test(o.id))cast.set(o.id,'robot');
    else if(cast.size<8)cast.set(o.id,roles?.[o.id]??'hero_'+role);
  }
  return cast;
}

export function programScene(ctx) {
  const {B,scene,program,game,hero,model,box,cylinder,ball,ring,contactShadow,sun,camera,
    controls,canvas,signal,status,goal,compact,limbs,heroMotion,reduced,cue}=ctx;
  const {objects,state,index}=program;
  const roaming=isFree(game);
  const generated=roaming&&game.program.code.startsWith('let roamingV2=1,');
  const gems=roaming?[...objects.values()].filter(o=>/^gem[0-7]$/.test(o.id)):[];
  let notice='',noticeUntil=0,previousFound=0,readyForRewards=false;
  const track=document.createElement('progress');
  track.max=1;track.hidden=true;
  track.style.cssText='width:100%;height:8px;accent-color:#6244ed;vertical-align:middle';
  track.setAttribute('aria-label','Прогресс задания');
  signal.addEventListener('abort',()=>track.remove(),{once:true});
  const castRules=new Map(game.director?.cast.map(c=>[c.id,c]));
  const {world}=ctx, companion=world&&mira(ctx);
  let remainder=0,lastScoreAt=0,lastFocus=null,stalls=0,lastSample=-10;
  const {city,elevation}=ctx;
  scene.fogDensity=game.world.weather==='fog'?.031:.010;
  scene.ambientColor=new B.Color3(.15,.16,.22);
  ctx.fill.intensity=game.world.time==='night'?.45:.92;
  const wide=program.radius>18;
  if(!wide){
  const ground=city?'#bf9982':game.world.biome==='snow'?'#dceffa':
    {space:'#766c9e',ocean:'#53c7b8',forest:'#a0ce67',candy:'#ffbba4'}[game.theme];
  box(42,1.1,42,0,-.565,0,ground);
  box(39,.21,39,0,-.11,0,ground);
  const seed=game.world.seed;
  for(let i=0;i<38;i++){
    const a=sample(seed,i,3),b=sample(seed,i,9);
    const x=i%2?(i%4===1?-20:20):a*38-19;
    const z=i%2?a*38-19:(i%4===2?-20:20);
    const size=1+2*b;
    cylinder(.42,size,x,size/2,z,'#8a574b');
    ball(size*1.35,x,size+.7,z,city?'#50b198':b>.6?'#60a953':'#83b648');
  }
  if(city){
    // Market square and awnings, placed outside the active stands.
    if(program.assets.has('restaurant_oven')){
      for(let j=0;j<11;j++){
        const color=j%2?'#fff0c8':'#e54638';
        box(.57,.16,2.4,(j-5)*.57,3.8,11,color).rotation.x=-.17;
        box(.57,.45,.12,(j-5)*.57,3.38,9.82,color);
        ball(.56,(j-5)*.57,3.16,9.82,color).scaling.z=.24;
      }
      for(const side of [-1,1]){
        box(.2,3.7,.2,side*3,1.8,11,'#823b25');
        for(let j=0;j<4;j++){
          box(.32,.44,.32,side*(3.7+j*.55),.22,10.6,'#a55634');
          ball(.73,side*(3.7+j*.55),.69,10.6,'#60a546');
          ball(.29,side*(3.7+j*.55),.96,10.55,j%2?'#fff9cb':'#ff7161');
        }
        box(.19,5,.19,side*9,2.5,8,'#315076');
      }
      for(let i=0;i<19;i++) {
        const h=4.2+Math.pow((i-9)/9,2)*.82;
        box(1,.045,.045,i-9,h,8,'#604746').rotation.z=(i-9)*.02;
        ball(.23,i-9,h-.12,8,i%2?'#ffd981':'#ff9b73',null,true);
      }
    }
    box(39,.03,4,0,.005,16,'#636d87');
    for(let i=-9;i<10;i++)box(1,.02,.1,i*2,.03,16,'#fff6b8');
    for(let i=-4;i<=4;i++){
      box(36,.01,.04,0,.008,3*i,'#cfac80');
      box(.04,.01,26,i*4,.008,0,'#cfac80');
    }
  }
  for(let i=0;i<9;i++){
    const x=5*i-20,z=24+3*sample(seed,i,19);
    const h=5+sample(seed,i,1)*9;
    if(city){
      box(4,h,4,x,h/2,z,['#df8a6e','#87b3d5','#ffcd83'][i%3]);
      box(4.3,.5,4.3,x,h,z,'#f7ecd9');
      for(let j=2;j<h-1;j+=2)box(3,.94,.14,x,j,z-2,'#41647c');
    }else cylinder(9,h,x,h/2-1,z,game.theme==='space'?'#a196ca':'#a2bf99',.4);
  }
  }
  const shade=contactShadow(.77,0,0);
  if(program.match&&game.hero==='footballer'&&heroMotion)box(.63,.45,.65,0,.846,0,'#247fff',hero,true);
  const teamRing=program.match&&ring(2,.14,0,.065,0,"#185cff");
  const shadows=!compact && new B.ShadowGenerator(1024,sun);
  if(shadows){
    shadows.usePercentageCloserFiltering=true;
    shadows.bias=.0006;
    sun.shadowFrustumSize=52;
    sun.shadowMaxZ=90;
    sun.shadowMinZ=-30;
    for(const mesh of hero.getChildMeshes())shadows.addShadowCaster(mesh,false);
    for(const mesh of scene.meshes)if(mesh.name==='block')mesh.receiveShadows=true;
    signal.addEventListener('abort',()=>shadows.dispose(),{once:true});
  }
  const environment=wide?districts(ctx,city,shadows):null;
  const encounter=[...objects.values()].find(o=>/^m\d_(giant|frost|storm)$/.test(o.id));
  function shape(o){
    const root=new B.TransformNode(o.id,scene);
    const kind=o.model;
    if(game.clockTown&&o.id==='dial'){
      cylinder(.93,.085,0,0,0,'#1c2854',.93,root).rotation.x=Math.PI/2;
      ring(.94,.046,0,0,-.045,'#ffb32f',root).rotation.x=Math.PI/2;
      for(let i=0;i<12;i++){
        const a=i*Math.PI/6;
        box(.03,i%3?.06:.12,.02,.38*Math.sin(a),.38*Math.cos(a),-.064,'#ffdf89',root,true).rotation.z=-a;
      }
      box(.045,.34,.03,0,.15,-.08,'#fff2b0',root,true);
      box(.19,.04,.03,.095,0,-.09,'#ffad38',root,true);
      ball(.09,0,0,-.11,'#ffae22',root,true);
    }else if(game.clockTown&&o.id==='sun'){
      ball(.86,0,0,0,'#ffae34',root,true);
      ring(1.02,.024,0,0,0,'#ffcf42',root).rotation.x=Math.PI/2;
    }else if(kind==='beam'&&/^m[0-2]_door[0-2]$/.test(o.id)){
      for(let i=-2;i<=2;i++)box(.1,.94,.13,i*.2,.48,0,'#593e66',root);
      for(const h of [.14,.78])box(1,.11,.14,0,h,0,'#e2af50',root);
    }else if(kind==='pad'||kind==='beam'||kind==='water'){
      const tone=kind==='water'?'#38d3ed':kind==='beam'?'#b1663f':['#ff6384','#4bc9bf','#ffb43c','#9296ff','#eb8cec'][o.id.charCodeAt(o.id.length-1)%5];
      box(1,.08,1,0,.03,0,tone,root);
      if(kind==='pad')ring(.7,.045,0,.09,0,'#fff5cd',root);
      if(kind==='beam')for(let i=-1;i<=1;i++)box(.96,.034,.29,0,.08,i*.327,'#eca660',root);
    }else if(kind==='aquarium'){
      for(const s of [-1,1]){
        for(const t of [-1,1])box(.06,.68,.06,s*.42,.34,t*.42,'#29466c',root);
        box(.89,.065,.06,0,.65,s*.42,'#ffe7a7',root);
        box(.06,.065,.89,s*.42,.65,0,'#ffe7a7',root);
      }
    }else if(kind==='robot'&&/^m\d_(giant|frost|storm)$/.test(o.id)){
      const style=o.id.split('_')[1],ice=style==='frost',storm=style==='storm';
      const tone=ice?'#4ed5fa':storm?'#7956ce':'#c77d46';
      const trim=ice?'#d8fcff':storm?'#ffcd42':'#adde65';
      if(storm){
        for(const x of [-.24,0,.24])ball(.52,x,.52,0,tone,root);
        for(const s of [-1,1])box(.075,.32,.075,.22*s,.24,0,trim,root,true).rotation.z=-.42*s;
      }else{
        box(.56,.48,.46,0,.44,0,tone,root);
        for(const s of [-1,1]){
          box(.23,.36,.33,s*.18,.18,0,tone,root);
          box(.22,.41,.38,s*.4,.47,0,trim,root).rotation.z=.22*s;
          if(ice)cylinder(.22,.54,s*.4,.83,0,trim,.01,root);
        }
      }
      box(.72,.42,.55,0,.84,0,tone,root);
      box(.65,.23,.58,0,.83,0,'#1c2854',root);
      for(const s of [-1,1])for(const z of [-.29,.29])ball(.12,s*.15,.83,z,trim,root,true);
    }else if(kind==='robot'){
      box(.65,.46,.48,0,.8,0,'#e1ebff',root);
      box(.55,.28,.05,0,.82,.25,'#14223e',root);
      box(.53,.43,.42,0,.36,0,'#ef3949',root);
      for(const side of [-1,1]){
        ball(.095,.14*side,.83,.3,'#88ffff',root,true);
        box(.17,.33,.2,.34*side,.38,0,'#e1ebff',root);
        box(.22,.15,.3,.16*side,.08,0,'#374271',root);
      }
    }else if(kind==='buddy'|| kind==='chick'||kind==='pup'){
      const color=o.team===1?'#247fff':o.team===-1?'#fa4954':kind==='buddy'?'#77dae7':kind==='pup'?'#d18b52':'#ffce42';
      ball(.57,0,.36,0,color,root);
      ball(.64,0,.76,0,color,root);
      for(const s of [-1,1]){
        ball(.095,s*.124,.79,.27,'#272344',root);
        ball(.16,s*.154,.09,.04,'#ff912a',root);
        if(kind==='pup')ball(.25,s*.28,.83,.03,'#784f39',root).scaling.y=1.6;
        if(kind==='chick')ball(.14,s*.045,1.08,0,'#fc5c42',root);
      }
      ball(.14,0,.67,.324,kind==='chick'?'#fb7226':'#312c46',root).scaling.x=1.38;
      if(kind==='buddy')ball(.13,0,1.1,0,'#ff8222',root,true);
    }else if(kind==='battery'){
      cylinder(.54,.91,0,.5,0,'#2fd8a3',.54,root);
      cylinder(.28,.11,0,1,0,'#213d54',.28,root);
      for(let j=0;j<3;j++)ring(.54,.027,0,.29+j*.19,0,'#e1fff6',root);
    }else if(kind==='lamp'||kind==='traffic'){
      cylinder(.12,.77,0,.36,0,'#2a3851',.12,root);
      if(game.clockTown&&kind==='lamp'){
        cylinder(.24,.18,0,.07,0,'#273354',.16,root);
        cylinder(.26,.32,0,.83,0,'#ffdd88',.36,root);
        cylinder(.5,.2,0,1.08,0,'#394867',.045,root);
        ball(.1,0,1.2,0,'#ffc554',root,true);
      }else if(kind==='lamp')ball(.45,0,.78,0,'#ffbf39',root,true);
      else{
        box(.35,.52,.24,0,.78,0,'#23294b',root);
        for(const s of [-1,1])ball(.2,0,.78-s*.1,s*.11,s<0?'#ff3e47':'#05ff86',root,true);
      }
    }else if(kind==='rock'){
      ball(.93,0,.43,0,'#735774',root);ball(.49,.21,.65,.1,'#98849b',root);
    }else if(kind==='shell'){
      for(let i=-2;i<=2;i++)ball(.32,i*.155,.43-Math.abs(i)*.08,0,i%2?'#ff8972':'#ffdb98',root).scaling.y=1.8;
    }else if(kind==='key'){
      ring(.46,.094,0,.73,0,'#ffc638',root).rotation.x=Math.PI/2;
      box(.11,.47,.12,0,.3,0,'#ffc638',root);box(.26,.11,.11,.09,.12,0,'#ffc638',root);
    }else if(kind==='pizza'){
      cylinder(1,.12,0,.08,0,'#b44b25',1,root);
      cylinder(.91,.03,0,.15,0,'#ffd658',.91,root);
      for(let i=0;i<6;i++)cylinder(.16,.02,.29*Math.cos(i*1.047),.176,.29*Math.sin(i*1.047),'#d84834',.16,root);
    }else if(kind==='tree'){
      cylinder(.15,.55,0,.28,0,'#a8754d',.13,root);ball(.72,0,.68,0,'#49b577',root);
    }else if(kind==='goal'){
      const paint=o.team===1?'#247fff':o.team===-1?'#fa4954':'#ffffff';
      for(const x of [-.5,.5])box(.05,.7,.07,x,.35,0,paint,root);
      if(o.team){
        for(let i=-4;i<=4;i++)box(.009,.66,.01,i*.12,.33,.13,'#eeeeff',root);
        for(let i=1;i<=5;i++)box(1,.009,.01,0,i*.11,.13,'#eeeeff',root);
      }
      box(1,.05,.07,0,.7,0,paint,root);
    }else if(kind==='box'&&/^m\d_pin\d\d$/.test(o.id)){
      cylinder(.45,.72,0,.36,0,'#fffdf3',.17,root);
      cylinder(.19,.13,0,.72,0,'#d72d52',.19,root);
      ball(.27,0,.88,0,'#fffdf3',root);
    }else if(kind==='ball'&&/^m\d_orb\d$/.test(o.id)){
      const lane=objects.has(o.id.replace('orb','pin')+'1');
      ball(.94,0,.5,0,lane?'#5530c9':'#fffdf3',root);
      if(lane){
        for(const [x,y,z] of [[-.12,.85,-.29],[.12,.85,-.29],[0,.69,-.41]])ball(.13,x,y,z,'#1c1549',root);
        box(4.6,.06,15,o.x,.02,o.z+6,'#edb75c');
        for(const side of [-1,1])box(.25,.15,15,o.x+side*2.35,.07,o.z+6,'#57437d');
        for(const offset of [2,6,10])box(.16,.02,.68,o.x,.056,o.z+offset,'#fff5cd');
      }
    }else if(kind==='ball'&&/^m\d_shot\d$/.test(o.id)){
      ball(.94,0,.5,0,'#ff762b',root);
      ring(.94,.035,0,.5,0,'#502f38',root);
      ring(.94,.035,0,.5,0,'#502f38',root).rotation.x=Math.PI/2;
    }else if(kind==='ring'&&/^m\d_rim\d$/.test(o.id)){
      ring(.9,.066,0,.1,0,'#ff6624',root);
      box(1.25,.78,.05,0,.35,.5,'#fff8df',root);
      box(.07,1.4,.07,0,-.32,.56,'#465187',root);
    }else if(kind==='ball'&&/^m\d_fruit\d?$/.test(o.id)){
      ball(.88,0,.44,0,'#ec3644',root);
      ball(.32,.13,.9,0,'#57b234',root).scaling.y=.45;
    }else if(kind==='ball'&&/^m\d_float\d$/.test(o.id)){
      ring(.71,.27,0,.22,0,'#ff5628',root);
    }else if(kind==='ball'){
      ball(.94,0,.5,0,'#fffdf3',root);
      for(const [x,y,z] of [[0,.435,0],[.4,0,0],[-.4,0,0],[0,0,-.4],[0,0,.4]]){
        ball(.36,x,.5+y,z,'#232a55',root);
      }
    }else if(kind==='ring'||kind==='coin'){
      ring(.86,kind==='coin'?.28:.09,0,.65,0,'#ffc638',root).rotation.x=Math.PI/2;
    }else if(kind==='lava'){
      cylinder(1,.08,0,.04,0,'#bf341d',.94,root);
      cylinder(.91,.03,0,.085,0,'#ff6817',.88,root);
      ring(.67,.05,0,.11,0,'#ffbb34',root);
      for(let j=0;j<4;j++)ball(.13,.21*Math.cos(j*2.3),.105,.21*Math.sin(j*2.3),'#ffbc32',root,true);
    }else if(kind==='box'&&o.id.startsWith('choc')){
      box(1.7,.28,.7,0,.2,0,'#532c20',root);
      for(const x of [-.6,-.2,.2,.6])box(.36,.14,.62,x,.38,0,'#a85d36',root);
      box(.65,.46,.74,.56,.27,0,'#ffb328',root);
    }else if(kind==='box')box(1,1,1,0,.5,0,'#e98a52',root);
    else if(kind==='star'||kind==='crystal'){
      for(let i=0;i<3;i++)box(.19,.95,.21,0,.65,0,kind==='star'?'#ffc000':'#8c65f5',root,true).rotation.z=i*Math.PI/3;
    }else {
      const mesh=ball(.9,0,.53,0,kind==='egg'||kind==='cloud'?'#fff9ef':'#ff793d',root);
      if(kind==='egg')mesh.scaling.y=1.3;
      if(kind==='cloud')mesh.scaling.x=1.6;
    }
    root.scaling.setAll(o.size);
    return root;
  }
  const nodes=[...objects.values()].map(o=>{
    const role=ctx.cast.get(o.id);
    let root,motion;
    const boss=o.id.match(/(?:^|_)(giant|frost|storm)$/)?.[1];
    const binding=castRules.get(o.id);
    if(binding&&binding.role!=='npc')root=ctx.pixelModel(binding.role,o.size);
    else if(!binding&&(boss||o.team===-1||/(?:^|_)(?:enemy|boss|guard|rival|chick|keeper)\d*$/.test(o.id)))root=ctx.pixelModel('enemy',o.size);
    else if(['star','coin','key','shell','crystal','battery','egg'].includes(o.model))root=ctx.pixelModel('item',o.size);
    if(!root&&role&&role!=='robot'){
      root=new B.TransformNode(o.id,scene);
      motion=animateHero(model,root,role);
      if(!motion){root.dispose();root=null;}
      else{
        root.scaling.setAll(o.size/1.8);
        if(o.team){
          const color=o.team===1?'#247fff':'#fa4954';
          ring(1.48,.105,0,.045,0,color,root,true);
          box(.61,.43,.63,0,.846,0,color,root,true);
        }
      }
    }
    root??=model(o.model,0,0,0,o.size)?.root||shape(role==='robot'?{...o,model:'robot'}:o);
    if(boss){
      const tint={giant:'#ff9d27',storm:'#bf71ff',frost:'#48ecff'}[boss];
      ring(1.13,.052,0,.065,0,tint,root,true);
      for(let j=-1;j<2;j++)box(.14,j===0?.34:.24,.14,j*.2,1.18,0,tint,root,true).rotation.z=-j*.38;
    }
    for(const mesh of root.getChildMeshes())if(shadows)shadows.addShadowCaster(mesh,false);
    let movedAt=-1;
    const animate=motion&&(time=>{
      if(Math.abs(root.position.x-o.x)+Math.abs(root.position.z-o.z)>.001)movedAt=time;
      motion(time-movedAt<.14,4);
    });
    const responsive=!o.team && ['buddy','robot','pup','chick'].includes(o.model);
    return {o,root,animate,responsive,scale:root.scaling.x,base:root.position.y,disc:contactShadow(o.size*.43,o.x,o.z)};
  });
  signal.addEventListener('abort',()=>{delete status.dataset.direction;},{once:true});
  const decks=[...objects.values()].filter(o=>o.model==='beam'&&/^m[0-2]_beam[0-2]$/.test(o.id));
  // Light the square only after the battery has reached Mira.
  const square=objects.get('m0_mira');
  const lamps=[];
  if(square&&objects.has('m0_light')){
    const count=compact?6:12;
    for(let i=0;i<count;i++){
      const angle=i*2*Math.PI/count;
      const lamp=ring(.8,.16,square.x+Math.cos(angle)*4,1.8,square.z+Math.sin(angle)*4,i%2?'#ffcd48':'#54ffe4');
      lamp.position.y+=elevation(lamp.position.x,lamp.position.z);
      lamp.rotation.x=Math.PI/2;
      lamp.setEnabled(false);lamps.push(lamp);
    }
  }
  const pointer=ring(3,.145,0,.06,0,'#13baab');
  const button=document.createElement('button');
  button.className='btn btn--accent jump-expedition';
  button.textContent='Действие';
  button.type='button';
  controls.parentElement.append(button);
  signal.addEventListener('abort',()=>button.remove(),{once:true});
  const alternate=button.cloneNode(false);
  alternate.className='btn btn--outline story-choice';
  alternate.hidden=true;
  button.after(alternate);
  signal.addEventListener('abort',()=>alternate.remove(),{once:true});
  let jump=false;
  const leap=button.cloneNode(false);
  leap.textContent=(program.flight?'Взмах':'Прыжок')+(compact?'':' · Q');
  leap.style.bottom='82px';
  leap.onclick=()=>{jump=true;};
  button.after(leap);
  signal.addEventListener('abort',()=>leap.remove(),{once:true});
  let detour=false;
  alternate.onclick=()=>{detour=true;press=true;};
  let press=false, yaw=0, drag=null, started=false, lastHint='', lastScore=0;
  button.addEventListener('click',()=>{press=true;},{signal});
  window.addEventListener('keydown',e=>{
    if(e.code==='KeyQ'&&!e.repeat&&!leap.hidden&&!/INPUT|TEXTAREA|SELECT/.test(e.target.tagName))jump=true;
    if((e.code==='Space'||e.code==='KeyE')&&!e.repeat&&!/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)){
      e.preventDefault();press=true;
    }
  },{signal});
  canvas.addEventListener('pointerdown',e=>{drag=e.clientX;canvas.setPointerCapture(e.pointerId);},{signal});
  canvas.addEventListener('pointermove',e=>{if(drag!==null){yaw+=(e.clientX-drag)*.009;drag=e.clientX;}},{signal});
  canvas.addEventListener('lostpointercapture',()=>{drag=null;},{signal});
  goal.textContent=game.story+(compact?' · Свайп для обзора':' · Пробел или «Действие»');
  const guide=wide||game.director?missionGuide(ctx,environment?.ground,button):null;
  const target=new B.Vector3();
  return (held,dt,aspect,time,low)=>{
    const h=Number(held.has('right'))-Number(held.has('left'));
    const v=Number(held.has('up'))-Number(held.has('down'));
    const c=Math.cos(yaw),s=Math.sin(yaw);
    const dx=program.fork?(detour?-1:0):h*c+v*s,dz=program.fork?0:v*c-h*s;
    if(!document.getElementById('programEdit').hidden){press=false;return;}
    leap.hidden=!!(program.match||program.waiting||program.ended||objects.get('vehicle')?.visible);
    if(leap.hidden)jump=false;
    const previous=program.focus,acted=press&&(!world||remainder+dt>=1/30);
    if(!program.ended&&(!program.waiting||press)&&(!program.match||state.t||press||dx||dz)) {
      try {
        if(!world){program.step(dx,dz,press,dt,jump);jump=false;}
        else {
          remainder+=dt;
          while(remainder>=1/30&&!program.ended){
            program.step(dx,dz,press,1/30,jump);
            world.frame(dx,dz,press,1/30,program.ended||program.waiting||index!==program.index,jump);
            jump=false;
            remainder-=1/30;
            press=false;
            if(program.waiting||index!==program.index)break;
          }
          if(index!==program.index)return;
          if(lastFocus!==program.focus||program.score!==lastScore){
            if(lastFocus&&!program.ended&&state.t-lastSample>=7&&!world.state.offer){
              lastSample=state.t;
              world.event({op:'sample',seconds:Math.min(7200,Math.max(1,Math.round(state.t-lastScoreAt))),errors:0,falls:0,cleared:true});
            }
            lastFocus=program.focus;lastScoreAt=state.t;stalls=0;
          }
          if(program.ended==='lose'||(!roaming&&!program.ended&&state.t-lastScoreAt>=25*(stalls+1)&&!world.state.offer)){
            stalls++;
            world.event({op:'sample',seconds:Math.min(7200,Math.max(1,Math.round(state.t-lastScoreAt))),errors:0,falls:program.ended?1:0,cleared:false});
          }
        }
      }
      catch {program.ended='error';program.hint='Правило не сработало. Измени игру или верни прошлую версию.';}
      if(!world)press=false;
    }
    if(index!==program.index)return;
    if(program.ended==='win')for(const [i,lamp] of lamps.entries()){
      lamp.setEnabled(true);
      if(!low&&!reduced)lamp.position.y=2+elevation(lamp.position.x,lamp.position.z)+Math.sin(time*2+i)*.45;
    }
    environment?.update(time,low);guide?.(yaw,previous,acted);
    if(shadows)scene.shadowsEnabled=!low;
    const taxi=objects.get('m0_taxi')||objects.get('m1_taxi')||objects.get('m2_taxi');
    const driving=taxi&&/^m[0-2]_spot[0-2]$/.test(program.focus?.id)&&Math.hypot(taxi.x-state.x,taxi.z-state.z)<.1;
    const vehicle=objects.get('vehicle');
    const riding=vehicle?.visible&&vehicle.model==='space_spacetruck'&&Math.hypot(vehicle.x-state.x,vehicle.z-state.z)<.1;
    hero.setEnabled(!driving&&!riding);
    if(driving&&(dx||dz))taxi.angle=Math.atan2(dx,dz);
    for(const {o,root,animate,responsive,scale,base,disc} of nodes){
      const inView=o.visible&&!isCarried(o)&&(!wide||Math.hypot(o.x-state.x,o.z-state.z)<(low?29:49));
      root.setEnabled(inView);
      disc.setEnabled(inView&&o.y<1);
      if(!inView)continue;
      if(o.scale)root.scaling.setAll(o.scale*scale);
      if(!low&&!reduced)animate?.(time);
      const groundY=elevation(o.x,o.z);
      root.position.set(o.x,o.y+base+groundY,o.z);
      const dx=state.x-o.x,dz=state.z-o.z;
      const facing=responsive && dx*dx+dz*dz<(program.helped?36:18) && (program.focus===o || castRules.get(o.id)?.lines || game.dialogue?.[o.id] || /_(postman|mira|guest\d*)$/.test(o.id));
      const angle=facing?Math.atan2(dx,dz):o.angle;
      const diff=angle-root.rotation.y;
      root.rotation.y=responsive&&started&&!reduced
        ?root.rotation.y+Math.atan2(Math.sin(diff),Math.cos(diff))*(1-Math.exp(-dt*10)):angle;
      disc.position.set(o.x,.04+groundY,o.z);
    }
    const onDeck=decks.some(o=>o.visible&&Math.abs(o.x-state.x)<=2&&Math.abs(o.z-state.z)<=2);
    const terrainY=elevation(state.x,state.z);
    const floor=terrainY+(onDeck?.4:.04);
    hero.position.set(state.x,state.y+floor,state.z);
    companion?.(time,low,yaw);
    shade.position.set(state.x,floor,state.z);
    if(teamRing)teamRing.position.set(state.x,.065,state.z);
    if(dx||dz)hero.rotation.y=Math.atan2(dx,dz);
    heroMotion?.(!!(dx||dz),5);
    for(const {leg,arm,side} of limbs){
      leg.rotation.x=dx||dz?Math.sin(time*11)*.6*side:0;
      arm.rotation.x=-leg.rotation.x;
    }
    const f=program.focus;
    const show=!!(f?.visible&&!isCarried(f)&&!program.ended);
    pointer.setEnabled(show);
    if(show){
      pointer.position.set(f.x,f.y+.09+elevation(f.x,f.z),f.z);
      pointer.scaling.setAll(Math.max(.75,f.size*.43)+Math.sin(time*4)*.045);
    }
    const rising=game.clockTown&&objects.get('sun').visible;
    const zoom=rising?1.8:program.match?(aspect<.9?1.93:1.55):encounter?(aspect<.9?1.62:1.4):aspect<.9?1.32:1;
    const reach=zoom*(rising?11:program.ended?7:10);
    if(!wide && show && aspect<.9){
      const offset=(f.x-state.x)*c-(f.z-state.z)*s;
      if(Math.abs(offset)>3)status.dataset.direction=offset>0?'right':'left';
      else delete status.dataset.direction;
    }else delete status.dataset.direction;
    const follow=program.match?Math.min(.46,6/Math.max(1,Math.hypot(f.x-state.x,f.z-state.z))):0;
    const x=state.x+(follow?(f.x-state.x)*follow:0),z=state.z+(follow?(f.z-state.z)*follow:0);
    const height=program.match?8.6:encounter?5.4:4.85;
    const side=program.match?3.5:0;
    target.set(x-s*reach+c*side,zoom*height+terrainY+state.y*(program.flight?.9:.35),z-c*reach-s*side);
    B.Vector3.LerpToRef(camera.position,target,!started||reduced?1:1-Math.exp(-dt*9),camera.position);
    started=true;
    camera.setTarget(target.set(x+s*2,(rising?5:encounter?2.45:1.55)+terrainY+state.y*(program.flight?.9:.38),z+c*2));
    let heading=program.match?program.board+' · '+program.hint:program.hint;
    const plate=padProgress(f);
    const step=!program.match&&!roaming&&heading.match(/(?:^| · )(\d+)\/(\d+) · [^·]+$/u);
    let progress=step?(Number(step[1])-1)/Number(step[2]):null;
    if(plate)progress=plate;
    if(generated){
      const total=game.program.test.length-1,done=Math.min(total,Math.floor(program.score/25));
      const rank=done===total?'Мастер':done>0?'Исследователь':'Новичок';
      progress=done/total;
      heading=rank+' · '+done+'/'+total+' · '+program.hint;
    }else if(roaming){
      const found=gems.reduce((n,o)=>n+Number(!o.visible),0);
      if(readyForRewards&&program.score>lastScore){
        const bonus=program.score-lastScore;
        notice=found>previousFound?(found===3?'Сундук появился у центра!':found===8?'Все находки собраны!':bonus===15?'Серия!':'Находка!'):
          bonus===15?'Щенок помогает собирать!':bonus===25?'Первый гол!':'Батут открыт!';
        notice+=' +'+bonus;
        noticeUntil=state.t+2;
      }
      previousFound=found;readyForRewards=true;
      const rank=program.score>=140?'Мастер':program.score>=65?'Следопыт':program.score>=25?'Искатель':'Новичок';
      const message=state.t<noticeUntil&&!program.ended?notice:program.hint;
      heading=rank+' · '+found+'/8 · '+message;
      progress=found/8;
    }
    track.hidden=progress===null||!!program.ended;
    if(!track.hidden)track.value=progress;
    if(lastHint!==heading || lastScore!==program.score){
      const tone=lastHint.includes('плитку')?Number(lastHint.match(/плитку (\d)/)?.[1]):0;
      lastHint=heading;const scored=program.score!==lastScore;lastScore=program.score;
      status.textContent=(controls.hidden?lastHint:lastHint.replace(/\bE\b/g,'«Действие»'))+(lastScore&&!program.match?' · '+lastScore+(roaming?' очк.':''):'');
      if(progress!==null)status.append(track);
      if(state.t>.1&&(!roaming||scored)&&(!program.match||scored))cue?.(tone||'pass');
    }
    if(!track.hidden&&!track.isConnected)status.append(track);
    alternate.hidden=!program.fork;
    if(program.fork&&game.director?.paths.length){
      [alternate.textContent,button.textContent]=program.fork;
    }else if(program.fork){
      const clinic=program.fork[0]==='garden'&&program.fork[1]==='pets';
      const detective=program.fork[0]==='lantern'&&program.fork[1]==='maze';
      const coast=program.fork[0]==='coast';
      alternate.textContent=coast?'К маяку':!clinic&&!detective?'Помочь друзьям':clinic?'Вырастить корм':'Зажечь фонари';
      button.textContent=coast?'На площадь':!clinic&&!detective?'Идти самому':clinic?'В питомник':'В лабиринт';
    }else if(program.waiting)button.textContent='Дальше →';
    if(program.ended){
      status.dataset.won=String(program.ended==='win');
      button.hidden=true;
    }
  };
}
