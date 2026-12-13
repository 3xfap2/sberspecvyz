import { crossings, keeper, gateZ, secret, valleyAction, talkOrUnlock, valleyTarget } from './valley.mjs';

export function valleyWorld({B,scene,model,box,ball,cylinder,ring,material,game,level,compact,contactShadow,fade}) {
  const night = game.world.time === 'night';
  const ice = game.world.biome === 'snow';
  const tint = B.Color3.FromHexString;
  scene.ambientColor = tint(night ? '#364262' : '#655e50');
  scene.fogDensity = game.world.weather === 'fog' ? .026 : .012;
  scene.fogColor = tint(night ? '#555f9a' : game.world.time === 'dusk' ? '#ffa97e' : '#aae5fc');
  const [fill,sun,rim] = scene.lights;
  fill.intensity = night ? .61 : .97;
  sun.intensity = night ? .96 : 1.32;
  rim.intensity = night ? .58 : .84;
  if (night) {
    const moon=ball(5.4,14,13,-31,'#fff5cf',null,true);
    moon.applyFog=false;
  }
  const gold = '#ffbf52', stone = ice ? '#9ebadc' : '#58618a', wood = '#884a39';
  let seed = game.world.seed;
  const rnd = () => ((seed = (Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  // Paint connected paths, verge flecks and ambient occlusion into one ground texture.
  const tex = new B.DynamicTexture('meadow',compact ? 1024 : 2048,scene,true);
  const ctx = tex.getContext('2d');
  ctx.scale(tex.getSize().width/80,tex.getSize().height/80);
  ctx.translate(40,40);
  ctx.scale(1,-1);
  ctx.fillStyle = ice ? '#cce4fb' : night ? '#397b6c' : '#77b457';
  ctx.fillRect(-40,-40,80,80);
  for(let i=0;i<16500;i++){
    ctx.fillStyle = i%2 ? '#0d3a4222' : '#fff99325';
    const size = i%9 ? .13 : 1.2;
    ctx.beginPath(); ctx.ellipse(rnd()*48-24,rnd()*72-36,size*rnd(),size*.45,rnd()*3,0,Math.PI*2); ctx.fill();
  }
  ctx.lineCap = ctx.lineJoin = 'round';
  for(const x of Object.values(crossings)){
    ctx.beginPath(); ctx.moveTo(0,35);ctx.bezierCurveTo(-1,23,2,20,0,14);
    ctx.bezierCurveTo(0,10,x,11,x,5);ctx.lineTo(x,-5);
    ctx.bezierCurveTo(x,-11,0,-9,0,-16);ctx.lineTo(0,-32);
    for(const [w,color] of [[4.8,'#24314645'],[4.4,ice?'#95c3dd':'#b48559'],[3.9,ice?'#e7faff':'#e8b477']]){
      ctx.lineWidth=w;ctx.strokeStyle=color;ctx.stroke();
    }
  }
  for(let i=0;i<4200;i++){
    ctx.fillStyle = i%2?'#ffffff4d':'#42214630';
    ctx.fillRect(rnd()*32-16,rnd()*64-32,.06+rnd()*.23,.08);
  }
  function shade(x,z,r){
    const g=ctx.createRadialGradient(x,z,0,x,z,r);
    g.addColorStop(0,'#131232c0');g.addColorStop(1,'#13123200');
    ctx.fillStyle=g;ctx.fillRect(x-r,z-r,r*2,r*2);
  }
  for (const [x,z] of [[-10,0],[10,0]]) shade(x,z,7);
  const grass = new B.StandardMaterial('meadow-ground',scene);
  grass.diffuseTexture = tex;
  grass.specularColor.setAll(0);
  const ground = B.MeshBuilder.CreateGround('meadow',{width:80,height:80},scene);
  ground.material = grass;
  const start = scene.meshes.length;
  const staticMeshes = [];
  function tree(x,z,size,type){
    shade(x,z,3.8*size);
    if (!model(type,x,0,z,size,rnd()*6)) cylinder(2.8*size,5*size,x,2.4*size,z,'#286959',0);
  }
  for(const side of [-1,1]){
    for(let i=0;i<15;i++){
      const z= i*5-34;
      if(Math.abs(z)>4) tree(side*(18+rnd()*3),z,1+rnd()*.65,'grove');
      if(i%2===0) model('peak',side*(25+rnd()*6),-1,z,.7+rnd()*.72,rnd()*6);
    }
    for(const z of [29,23,17,11,-11,-15,-24]){
      const x=side*(z>12 ? 6+rnd()*3 : 13.8);
      const size=1+rnd()*.67;
      tree(x,z,size,rnd()>.5?'pine':'oak');
      level.obstacles.push({x,z,radius:.48*size});
      model('rock',x+side*.9,-.08,z+.9,.4+rnd(),rnd()*6);
    }
    for(const z of [26,19,13,-13,-23,-27]){
      const x=side*(z===13 ? 5 : 2.85+rnd());
      shade(x,z,1.2);
      cylinder(.14,1.26,x,.63,z,wood);
      box(.38,.48,.38,x,1.4,z,gold,null,true);
      cylinder(.74,.32,x,1.8,z,'#383154',.1);
      for(let j=0;j<7;j++){
        const a=x+rnd()*1.45-.55,b=z+rnd()*1.8-.9;
        cylinder(.19,.42,a,.19,b,'#488440',.09);
        ball(.21,a,.39,b,j%2?'#ffe77c':'#bd85fb',null,true);
      }
    }
  }
  for(let i=0;i<56;i++){
    const x=(rnd()>.5?1:-1)*(3.6+10*rnd()),z=34-rnd()*67;
    if(Math.abs(z)<12) continue;
    const s=.24+rnd()*.53;
    shade(x,z,1.2);
    model('rock',x,-.15,z,s,rnd()*6);
  }
  shade(6,-19,6);shade(-8,-22,5);shade(0,-33,8);
  tex.update();
  if(!model('castle',0,-.4,-36,1.12)) {
    for(const x of [-4,0,4]) {
      cylinder(4,13,x,6,-34,stone);
      cylinder(5,6,x,15,-34,'#31457e',0);
    }
  }
  if(!model('mill',6,0,-19)) cylinder(5,7,6,3,-19,'#ffb35a',3);
  model('house',-8,0,-22,1.2);
  for(const x of [-4.3,4.3]){
    box(4.5,4,.85,x,2,gateZ,stone);
    cylinder(2,6,x*.55,3,gateZ,stone);
    cylinder(2.35,2.5,x*.55,7,gateZ,'#3555ac',0);
    box(.32,1,.25,x*.55,4,gateZ+1,gold,null,true);
  }
  for(let i=-6;i<=6;i++) if(Math.abs(i)>2) box(.54,.75,.9,i,4.27,gateZ,stone);
  // Bridge and the quartz-lined tunnel are the only two river crossings.
  box(80,.08,8,0,.033,0,ice?'#61bcdc':'#1487a2');
  for(let i=0;i<70;i++){
    const x=rnd()*34-17,z=rnd()*7.8-3.9;
    box(.4+rnd()*1.3,.018,.046,x,.084,z,'#62d6da',null,true);
  }
  for(let i=-8;i<=8;i++) box(4.4,.15,.49,crossings.bridge,.064,i*.51,i%3?wood:'#b87649');
  for(const s of [-1,1]){
    for(const z of [-4,0,4]) cylinder(.28,1.35,10+2*s,.65,z,wood);
    box(.14,.16,8,10+2*s,.87,0,'#ce8347');
    for(let i=-2;i<=2;i++){
      const x=-10+3.45*s;
      const rock=B.MeshBuilder.CreatePolyhedron('basalt',{type:2,size:1.75},scene);
      rock.position.set(x,1.1,i*1.95);
      rock.material=material(i%2?stone:'#495374');
      rock.scaling.y=1.8+rnd()*.35;
      rock.rotation.y=rnd()*3;
      cylinder(.54,1.6,x-1.6*s,.7,i*1.92,'#55e8ff',0,null).material=material('#56c7ff',true);
    }
  }
  box(4.4,.19,8.6,-10,.03,0,stone);
  for(let i=-2;i<=2;i++){
    const cap=B.MeshBuilder.CreatePolyhedron('cavern',{type:2,size:2.25},scene);
    cap.position.set(-10,5.25,i*2);
    cap.scaling.set(1.75,1,1);
    cap.rotation.y=rnd()*3;
    cap.material=material(stone);
    model('rock',-10,6.6,i*2,1.3,rnd()*6);
  }
  for(let i=0;i<18;i++) box(.26,2+rnd(),.18,-15+i*.26,1.07,-2,'#92dfff',null,true);
  for(const m of scene.meshes.slice(start)){
    if (m.getClassName()==='Mesh' && m.material instanceof B.StandardMaterial && !m.parent && m.getTotalVertices()) staticMeshes.push(m);
  }
  for(const mat of new Set(staticMeshes.map(m=>m.material))){
    const batch = staticMeshes.filter(m=>m.material===mat);
    if(batch.length>1) B.Mesh.MergeMeshes(batch,true,true);
  }
  const mist = new B.ParticleSystem('waterfall',compact?36:78,scene);
  mist.particleTexture=fade;
  mist.emitter=new B.Vector3(-13,3.8,-1.7);
  mist.minEmitBox.set(-1.6,0,-.2); mist.maxEmitBox.set(1.7,0,.2);
  mist.direction1.set(-.3,-4,-.3);mist.direction2.set(.3,-5,.5);
  mist.minLifeTime=.7;mist.maxLifeTime=.94;
  mist.updateSpeed=.016;mist.emitRate=compact?33:72;
  mist.minSize=.13;mist.maxSize=.36;
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) mist.start();
  const doors = [-1,1].map(side=>{
    const door=new B.TransformNode('castle-door',scene);
    door.position.set(side,0,gateZ);
    box(2,3.8,.34,0,1.9,0,wood,door);
    for(const y of [.5,3.3]) box(2,.18,.45,0,y,0,gold,door);
    ball(.3,-side*.65,1.7,.28,gold,door,true);
    return door;
  });
  const guide=new B.TransformNode('keeper',scene);
  guide.position.set(keeper.x,0,keeper.z);
  cylinder(1.28,1.2,0,.65,0,'#6250ae',.48,guide);
  ball(1.1,0,1.5,0,'#ffba75',guide);
  for(const x of [-.21,.21]) ball(.13,x,1.53,.48,'#221d42',guide);
  cylinder(1.68,.17,0,1.91,0,'#38336e',1.68,guide);
  cylinder(1.08,1.23,0,2.51,0,'#7054cf',0,guide);
  ball(.24,0,3.18,0,gold,guide,true);
  for (const side of [-1,1]) {
    ball(.26,side*.44,1.3,.24,'#fb8256',guide);
    ball(.43,side*.49,.88,0,'#8051d1',guide);
    ball(.27,side*.52,.87,.19,'#ffb775',guide);
    ball(.055,side*.21,1.54,.548,'#fffada',guide,true);
    ball(.32,side*.17,1.22,.37,'#fff5d5',guide);
  }
  cylinder(.54,.55,0,1.02,.37,'#fff0c8',.22,guide).rotation.x=Math.PI;
  ball(.16,0,1.36,.53,'#fa9343',guide);
  cylinder(.07,1.55,.59,.78,.28,wood,.07,guide);
  ball(.26,.59,1.62,.28,'#65ffdc',guide,true);
  contactShadow(.78,keeper.x,keeper.z);
  const key=new B.TransformNode('quest-key',scene);
  key.parent=guide; key.position.y=4.3;
  ring(.55,.12,0,0,0,gold,key).rotation.x=Math.PI/2;
  box(.14,.65,.14,0,-.55,0,gold,key,true);
  box(.32,.14,.14,.1,-.8,0,gold,key,true);
  const bug=ball(.52,secret.x,1.3,0,'#fff263',null,true);
  for(const side of [-1,1]) ball(.46,side*.37,.16,0,'#ccfffd',bug,true).scaling.y=.48;
  const glow = new B.StandardMaterial('fireflies',scene);
  glow.disableLighting=true; glow.emissiveColor=tint('#ffdb66'); glow.opacityTexture=fade;
  glow.alphaMode=B.Engine.ALPHA_ADD;
  const flies = [];
  for(let i=0;i<(compact?50:98);i++){
    const light=B.MeshBuilder.CreatePlane('firefly',{size:i<12?.65:.24},scene);
    light.material=glow;light.billboardMode=B.Mesh.BILLBOARDMODE_ALL;
    const x=i<12?(i%2?1:-1)*(8+i*.35):rnd()*28-14;
    const z=i<12?i*.6-3:rnd()*58-28;
    light.position.set(x,rnd()*2+.45,z); light.isPickable=false;
    flies.push({light,x,z,y:light.position.y});
  }
  const portal=box(3.8,3.75,.09,0,1.88,gateZ-.36,'#ffdc7f',null,true);
  return (state,t,dt)=>{
    guide.rotation.y=Math.atan2(state.x-keeper.x,state.z-keeper.z);
    key.setEnabled(!state.key);
    bug.setEnabled(!state.secret || state.won);
    if(state.won && state.secret) bug.position.set(0,2.1,gateZ+1);
    portal.setEnabled(state.won);
    if(state.won) for(const [i,d] of doors.entries()) d.position.x=(i?1:-1)*Math.min(3,Math.abs(d.position.x)+dt*3);
    flies.forEach(({light,x,y,z},i)=>{
      if(state.won && state.secret) light.position.set(Math.sin(t+i)*2.7,2+1.9*Math.cos(i*.8+t),gateZ+1+Math.cos(t+i));
      else light.position.set(x+Math.sin(t*.6+i)*.5,y+.36*Math.sin(t+i),z);
    });
  };
}


export async function valleyUI({level,state,status,goal,signal,cue,saveId,restart}) {
  const stage = status.parentElement;
  const action = document.createElement('button');
  action.className = 'btn btn--accent valley-action';
  action.hidden = true;
  const compass = document.createElement('span');
  compass.className = 'valley-arrow';
  compass.textContent = '↑';
  const speak = document.createElement('button');
  speak.className = 'btn valley-speak';
  speak.textContent = '🔊';
  speak.setAttribute('aria-label','Прочитать цель вслух');
  speak.hidden = !window.speechSynthesis;
  stage.append(action,compass,speak);
  const words = { egg:'яйца', crystal:'кристаллы', key:'ключи', candy:'конфеты', shell:'ракушки', star:'звёзды' };
  const names = new Set(level.items.map(i=>i.kind));
  const noun = names.size === 1 ? words[level.items[0].kind] : 'находки';
  let lastCount=0, saved='', lastText='';
  if (saveId) {
    try {
      const prior = !restart && JSON.parse(await deviceStore.get(saveId));
      if(prior && Array.isArray(prior.found)){
        state.found = new Set(level.items.filter(i=>prior.found.includes(i.id)).map(i=>i.id));
        state.key = state.found.size === level.items.length && prior.key === true;
        state.secret = prior.secret === true;
        if(state.key) Object.assign(state,{x:0,z:-19});
        lastCount = state.found.size;
      }
    } catch { console.warn('Не удалось прочитать прогресс Долины'); }
  }
  const act = () => { talkOrUnlock(level,state); cue?.('collect'); };
  action.addEventListener('click',act,{signal});
  window.addEventListener('keydown',e=>{
    if(e.code==='Space' && !e.repeat && !action.hidden && !/INPUT|TEXTAREA|SELECT|BUTTON/.test(e.target.tagName)){
      e.preventDefault(); act();
    }
  },{signal});
  let speaking = false;
  speak.addEventListener('click',()=>{
    speechSynthesis.cancel();
    const voice=new SpeechSynthesisUtterance(status.textContent+' . '+goal.textContent);
    voice.lang='ru-RU';voice.rate=.93;
    speaking=true;
    speechSynthesis.speak(voice);
  },{signal});
  signal.addEventListener('abort',()=>{
    if(speaking) speechSynthesis.cancel();
    action.remove();compass.remove();speak.remove();
  },{once:true});
  return (yaw)=>{
    const total=level.items.length, count=state.found.size;
    if(count!==lastCount){ cue?.('collect');lastCount=count; }
    const label=valleyAction(level,state);
    const target=valleyTarget(level,state);
    const text=state.won ? state.secret ? '★ Тайный финал · Полёт светлячков' : '★ Замок открыт!'
      : state.key ? '⚿ Открой ворота замка' : count===total ? '✦ Получи ключ у мельницы'
      : state.hintUntil>state.elapsed ? 'Хранитель ждёт ещё '+(total-count)
      : '◆ Собери '+noun+' · '+count+'/'+total;
    if(lastText!==text+!!state.secret){
      lastText=text+!!state.secret;
      status.textContent=text;
      status.dataset.won=String(state.won);
      goal.textContent=state.won ? state.secret ? 'Твой светлячок позвал друзей. В долине снова светло!' : 'За водопадом остался секрет. Сыграй ещё раз!'
        : state.key ? 'Подойди к воротам и открой их ключом.'
        : count===total ? 'Хранитель в фиолетовой шляпе ждёт у мельницы.'
        : state.secret ? 'Светлячок с тобой! Следуй за стрелкой.' : 'Иди по стрелке. За реку ведут мост и тайная пещера.';
    }
    const record = JSON.stringify({found:[...state.found],key:!!state.key,secret:!!state.secret,won:state.won});
    if(saveId && record!==saved){
      saved=record;
      try {
        deviceStore.set(saveId,state.won?null:record).catch(()=>status.textContent='Не удалось сохранить прогресс.');
      } catch { goal.textContent='Не получается сохранить прогресс на этом устройстве.'; }
    }
    if(action.textContent!==label) action.textContent=label;
    action.hidden=!label;
    compass.hidden=state.won || !!label;
    compass.style.transform='rotate('+(Math.atan2(state.x-target.x,state.z-target.z)-yaw)+'rad)';
  };
}
