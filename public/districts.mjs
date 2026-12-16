import { sample } from './expedition.mjs';
import { atmosphere } from './atmosphere.mjs';

export function districtAnimal(style,program){
  if(program.match)return null;
  if(![...program.objects.keys()].some(id=>/^m[0-2]_/.test(id)))return null;
  return {forest:'hero_bunny',snow:'hero_penguin',ocean:'hero_bluetang',city:'hero_duck',candy:'hero_chick'}[style]??null;
}

const flat=()=>0;
export function districtHeight(world,program,city){
  if(city||program.match||world.terrain==='flat'||world.biome==='ocean'||
    [...program.objects.values()].some(o=>['goal','beam','water','ball'].includes(o.model)||/^(m\d_)?(vehicle|car|taxi|wall|rail|spot)/.test(o.id)))return flat;
  const seed=world.seed%70,r=program.radius,amplitude=world.terrain==='peaks'?2.4:1.55;
  return (x,z)=>{
    const edge=Math.max(0,Math.min(1,(r-Math.max(Math.abs(x),Math.abs(z)))/9));
    return amplitude*Math.sin((x+seed)*.105)*Math.cos((z-seed)*.117)*edge;
  };
}

function wildlife(ctx,style,height){
  const {program,compact,model,contactShadow,reduced}=ctx;
  const animal=districtAnimal(style,program);
  if(!animal)return;
  const actors=[];
  const visited=new Set();
  for(const {to} of ctx.game.program.test){
    const district=to.split('_')[0];
    if(visited.has(district))continue;
    visited.add(district);
    if(['taxi','car','desk','wall0x0','panel0','ship','heat'].some(id=>program.objects.has(district+'_'+id)))continue;
    const origin=program.objects.get(to);
    const pitch=program.objects.has(district+'_net');
    const x=origin.x+(origin.x>0?-1:1)*(pitch?11.8:5.8);
    const z=origin.z+(program.objects.has(district+'_beam0')?-2:2);
    const actor=model(animal,x,0,z,.62);
    if(!actor)continue;
    const walk=actor.clips.find(a=>a.name.endsWith('Walk'))||actor.clips[0];
    if(!reduced)walk?.start(true);
    actors.push({x,z,walk,root:actor.root,shadow:contactShadow(.42,x,z)});
    if(compact && actors.length===2)break;
  }
  let last=0;
  return (time,low)=>{
    const dt=Math.min(.1,time-last);
    if(dt<(low?.08:compact?.04:.016))return;
    last=time;
    const player=program.state;
    for(const {root,shadow,x,z,walk} of actors){
      const visible=Math.hypot(player.x-x,player.z-z)<24;
      root.setEnabled(visible);shadow.setEnabled(visible);
      if(!visible)continue;
      const a=time*.58+x;
      const dx=root.position.x-player.x,dz=root.position.z-player.z;
      const distance=Math.hypot(dx,dz),flee=distance<3.2;
      const speed=flee?4.1:1.35;
      const ax=flee?dx:x+Math.cos(a)-root.position.x;
      const az=flee?dz:z+1.6*Math.sin(a)-root.position.z;
      const scale=Math.min(1,speed*dt/Math.max(.01,Math.hypot(ax,az)));
      if(walk)walk.speedRatio=flee?1.8:1;
      root.position.x=Math.max(x-4,Math.min(x+4,root.position.x+ax*scale));
      root.position.z=Math.max(z-2.8,Math.min(z+2.8,root.position.z+az*scale));
      const ground=height(root.position.x,root.position.z);
      root.position.y=ground+(style==='ocean'?.68+.22*Math.sin(2*a):0);
      root.rotation.y=Math.atan2(ax,az);
      shadow.position.set(root.position.x,ground+.035,root.position.z);
    }
  };
}

// The same footprint is used by the ground, the minimap and detail culling.
function neighbourhoods(ctx,g,palette,city,height){
  const {B,scene,program,game,box,cylinder,ball}=ctx;
  const {seed,layout,route}=game.world;
  const groups=new Map();
  const catalog=game.program.code?.startsWith('let route_');
  for(const {to} of game.program.test){
    const key=catalog?to.match(/^m[0-2]_/)?.[0]||'':'';
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push(program.objects.get(to));
  }
  const limits=[],batches=new Map();
  function add(mesh){
    mesh.position.y+=height(mesh.position.x,mesh.position.z);
    if(!batches.has(mesh.material))batches.set(mesh.material,[]);
    batches.get(mesh.material).push(mesh);
    return mesh;
  }
  function disk(x,z,r,color){
    g.beginPath();g.arc(x,z,r,0,Math.PI*2);g.fillStyle=color;g.fill();
  }
  function rect(x,z,w,d,color){
    g.fillStyle=color;g.fillRect(x-w/2,z-d/2,w,d);
  }
  function path(points,width,color,dash=[]){
    g.beginPath();
    for(const p of points)g.lineTo(p.x,p.z);
    g.strokeStyle=color;g.lineWidth=width;g.setLineDash(dash);g.stroke();g.setLineDash([]);
  }
  function beacon(x,z,h){
    add(cylinder(.23,h,x,h/2,z,'#304262'));
    add(ball(.46,x,h,z,'#ffde87',null,true));
  }
  const props=new Map();
  if(!catalog)for(const obj of program.objects.values()){
    const role={restaurant_oven:'oven',space_lander_a:'ship',city_car_taxi:'taxi',
      aquarium:'tank',halloween_pumpkin_orange:'crop'}[obj.model];
    if(role)props.set(role,obj);
  }
  let previous={x:0,z:0};
  for(const [key,points] of groups){
    const get=id=>key?program.objects.get(key+id):props.get(id);
    const first=points[0],last=points.at(-1);
    const xs=points.map(p=>p.x),zs=points.map(p=>p.z);
    const left=Math.min(...xs),right=Math.max(...xs),front=Math.min(...zs),back=Math.max(...zs);
    const x=(left+right)/2,z=(front+back)/2;
    limits.push([left-5,right+5,front-5,back+5]);
    if(key){
      const lunar=get('ship')||(get('panel0')&&get('base'));
      path([previous,first],lunar?1.2:2.2,lunar?'#393e73':palette[2]);
      if(lunar)path([previous,first],.22,'#7df6ff',[.8,.65]);
    }
    previous=last;
    if(get('net'))continue;
    if(get('beam0')&&get('tool0')&&game.program.code.includes('span(')){
      const {x:a,z:b}=get('tool0');
      limits.push([a-13,a+13,b,b+16]);
      rect(a,b+8,25,13.4,'#f0d195');
      rect(a,b+8,24,12,'#24bacc');
      rect(a,b+8,23,9,'#248dca');
      for(let j=0;j<20;j++){
        const s=j%2?1:-1,r=sample(seed,j,7);
        rect(a+s*(2+9*r),b+2.6+10.7*sample(seed,j,8),1+r,.13,'#9af9f8');
        if(j<12)add(cylinder(1.7,.7+r,a+s*11.8,.22,b+3+Math.floor(j/2)*2,'#877b81',1.25));
      }
      for(let j=0;j<20;j++){
        const s=j%2?1:-1,px=a+s*(3.3+sample(seed,j,12)*7.5),pz=b+(j%4<2?1.75:14.25);
        add(cylinder(.42,.52+sample(seed,j,18),px,.28,pz,'#3f9565',.06)).rotation.z=s*.21;
      }
      for(const s of [-1,1])for(const d of [1.7,14.3])beacon(a+s*2.15,b+d,1.55);
    }else if(get('ship')||(get('panel0')&&get('base'))){
      const pad=get('ship')||get('base');
      path(points,1.2,'#393e73');
      path(points,.22,'#7df6ff',[.8,.65]);
      for(const p of points){
        const r=p===pad?5:2.55;
        disk(p.x,p.z,r,'#334577');disk(p.x,p.z,r-.3,'#77f1f1');disk(p.x,p.z,r-.5,'#6779a9');
      }
      for(let i=0;i<6;i++){
        const a=i*Math.PI/3,px=pad.x+5*Math.cos(a),pz=pad.z+5*Math.sin(a);
        add(cylinder(.65,1,px,.5,pz,'#304262',.42));
        add(ball(.45,px,1.12,pz,'#64edf5',null,true));
      }
      for(const s of [-1,1]){
        const px=x+s*14;
        add(cylinder(5,2,px,1,z,'#334577'));
        add(ball(5,px,2,z,'#88cded')).scaling.y=.63;
        for(let i=-1;i<=1;i++)add(box(.75,.55,.3,px+i,1.55,z-2.28,'#ffde87',null,true));
      }
    }else if((get('oven')||get('bot'))&&right-left<=38&&back-front<=38){
      // Restaurant terrace with a tiled surface, awning, service counter and stools.
      const stand=get('oven')||get('bot');
      rect(x,z,right-left+7,back-front+7,'#e4b481');
      for(let i=left-2;i<right+3;i+=2)for(let j=front-2;j<back+3;j+=2){
        rect(i,j,1.94,1.94,((i-left+j-front)/2)%2?'#ffdfa6':'#fff1c8');
      }
      for(let i=-5;i<=5;i++){
        const tone=i%2?'#ef5753':'#fff1c8';
        add(box(.72,.18,2.7,stand.x+i*.71,3.8,stand.z+.55,tone)).rotation.x=-.18;
        add(box(.72,.45,.18,stand.x+i*.71,3.34,stand.z-.76,tone));
      }
      for(const s of [-1,1]){
        add(box(.2,3.9,.2,stand.x+s*3.65,1.94,stand.z+1,'#77453b'));
        add(cylinder(1.15,.85,last.x+s*2,.425,last.z+.85,'#77453b',.52));
        add(cylinder(1.14,.18,last.x+s*2,.94,last.z+.85,'#ef5753'));
      }
      add(box(7.4,1.25,.84,stand.x,.62,stand.z+2.12,'#77453b'));
      add(box(7.6,.18,1,stand.x,1.3,stand.z+2.12,'#ef5753'));
    }else if(get('crop')||get('chick')||get('pet')){
      const centre=get('crop')||get('park')||first;
      disk(centre.x,centre.z,6,'#a6cd65');
      path(points,2.1,'#efc985');
      for(const s of [-1,1]){
        const px=centre.x+s*7,pz=centre.z+(get('crop')&&s*(last.x-centre.x)>0?-2:4);
        rect(px,pz,6,6,'#a06647');
        for(let j=-1;j<=1;j++){
          rect(px+j*1.7,pz,.98,5.6,'#77453b');
          for(let k=-1;k<=1;k++){
            add(ball(1.19,px+j*1.7,.28,pz+k*1.77,j?'#8fbd3f':'#ff9536')).scaling.y=.83;
          }
        }
        for(const h of [.46,1])add(box(7,.2,.16,px,h,pz+3.3,'#fff1c8'));
        for(let j=-1;j<=1;j++)add(box(.28,1.39,.28,px+3.35*j,.69,pz+3.3,'#fff1c8'));
      }
    }else if(get('taxi')||get('car')||get('home1')||get('plot1')){
      const lot=get('taxi'),road='#485977';
      if(lot&&key){
        rect(x,z,right-left+9,back-front+8,road);
        for(const p of points.slice(1)){
          g.strokeStyle='#ffebae';g.lineWidth=.2;g.strokeRect(p.x-2.35,p.z-2.55,4.7,5.1);
          for(const s of [-1,1])add(cylinder(.55,.9,p.x+s*2.35,.45,p.z+2.55,'#ff883e',.12));
        }
      }else if(!key){
        path(points,5.4,road);path(points,.22,'#fff1c8',[1,1]);
      }else{
        const mid=get('car')?.x??first.x;
        rect(mid,z,5.6,back-front+13,road);
        for(const p of points){
          rect((mid+p.x)/2,p.z,Math.abs(p.x-mid)+4,3.7,road);
          if(get('car'))for(let j=-2;j<=2;j++)rect(mid+j,p.z,.6,1.5,'#fff1c8');
        }
        for(let j=front-5;j<back+5;j+=2)rect(mid,j,.16,.9,'#fff1c8');
      }
      for(const s of [-1,1])for(const t of [-1,1])beacon(x+s*((right-left)/2+3.6),z+t*(back-front)/2,3.2);
    }else if(get('tank')||get('gate')||get('charge')){
      // A circular quay with timber boardwalks to the pier.
      disk(x,z,12,'#eec374');disk(x,z,10.8,'#39bfcb');disk(x,z,9.3,'#267ea7');
      for(let j=0;j<20;j++){
        const a=j*2.4,r=8*sample(seed,j,5);
        rect(x+r*Math.cos(a),z+r*Math.sin(a),1.16,.11,'#98e6dc');
      }
      path(points,4.2,'#77453b');path(points,3.8,'#d89554',[.79,.075]);
      for(const p of new Set(points)){
        disk(p.x,p.z,2.7,'#f3c775');
        for(const s of [-1,1])beacon(p.x+s*2.6,p.z,1.35);
      }
    }else if(get('nest')&&get('heat')){
      const nest=get('nest');
      for(const s of [-1,1]){
        const px=nest.x+s*10,pz=nest.z+4;
        const h=5+sample(seed,s+1,19)*4;
        add(cylinder(10,h,px,h/2,pz,'#462d50',3.3));
        add(cylinder(4,.87,px,h,pz,'#f7552b',3.5));
        add(cylinder(3.35,.2,px,h+.49,pz,'#ffb93d'));
      }
      path(points,4,'#352946');
      path(points,3.6,'#a55949');
      disk(nest.x,nest.z,3,'#efbb53');
    }else if(get('wall0x0')&&get('exit')){
      rect(get('exit').x-3,z,17,back-front+2,'#7b729b');
      for(const p of points)disk(p.x,p.z,1.8,'#ffdc87');
    }else{
      const course=key?points:[{x:0,z:0},...points];
      if(!key&&layout==='perimeter')disk(x,z,Math.max(right-left,back-front)/2+2,palette[1]);
      if(game.clockTown){
        g.lineJoin='round';
        path(course,5.1,'#c99360');
        path(course,4.7,'#efca8c');
        path(course,3.8,'#a56f58');
        path(course,3.5,'#da9a71');
        path(course,.09,'#f8d4a0',[.6,.6]);
        for(const p of points){
          disk(p.x,p.z,3.55,'#935e54');disk(p.x,p.z,3.34,'#f2ba6c');disk(p.x,p.z,3,'#cf885b');
          for(let i=0;i<12;i++){
            const a=i*Math.PI/6;
            disk(p.x+Math.sin(a)*2.65,p.z+Math.cos(a)*2.65,.15,'#fff0bd');
          }
        }
        for(const o of program.objects.values()){
          if(!o.model.startsWith('building_'))continue;
          disk(o.x,o.z,o.size*.74,'#b48461');
          disk(o.x,o.z,o.size*.7,'#efc88b');
          for(const s of [-1,1]){
            const px=o.x+o.size*.55*s,pz=o.z-o.size*.35;
            add(ball(1.45,px,.54,pz,'#31826b'));
            add(ball(.95,px+s*.62,.32,pz+.44,'#88bd53'));
            add(ball(.35,px,.98,pz-.48,'#ffc94c'));
          }
        }
      }else if(route==='straight'||city)path(course,3.6,city?'#485977':palette[2]);
      else{
        g.beginPath();g.moveTo(course[0].x,course[0].z);
        for(const [i,p] of course.entries()){
          const prev=course[i-1];if(!prev)continue;
          const bend=route==='arc'?.35:(i%2?.17:-.17);
          g.quadraticCurveTo((prev.x+p.x)/2+bend*(p.z-prev.z),(prev.z+p.z)/2-bend*(p.x-prev.x),p.x,p.z);
        }
        g.strokeStyle=palette[2];g.lineWidth=2.3;g.stroke();
      }
      for(const p of points)disk(p.x,p.z,2.1,palette[2]);
    }
  }
  for(const meshes of batches.values()){
    const mesh=meshes.length===1?meshes[0]:B.Mesh.MergeMeshes(meshes,true,true);
    mesh.isPickable=false;
    mesh.freezeWorldMatrix();
  }
  return (x,z)=>limits.some(([a,b,c,d])=>x>a&&x<b&&z>c&&z<d);
}

// Each district shares one painted ground texture. The route connects actual objectives.
export function districts(ctx,city,shadow){
  const {B,scene,game,program,compact,model,box,cylinder,camera}=ctx;
  const {seed,biome}=game.world;
  const style=biome==='native'?game.theme:biome;
  const r=program.radius;
  const side=2*r+4;
  const palette={
    forest:['#78bd76','#a2cc69','#f7ca83'],city:['#729f91','#88b59e','#ffd292'],
    space:['#57519b','#897bd1','#9dccf5'],ocean:['#40b5bf','#74dac3','#f9d996'],
    candy:['#ef9eca','#ffc7bc','#fff2c7'],snow:['#abdaff','#d8f6ff','#92bce0'],
    volcano:['#614564','#94454e','#ee865a'],desert:['#e69a54','#f4bd6f','#ffd88e'],
  }[style];
  const tex=new B.DynamicTexture('districts',compact?512:1024,scene,true);
  const g=tex.getContext(),unit=tex.getSize().width/side;
  g.setTransform(unit,0,0,-unit,unit*side/2,unit*side/2);
  g.fillStyle=palette[0];g.fillRect(-side/2,-side/2,side,side);
  for(let i=0;i<580;i++){
    g.fillStyle=i%4?palette[1]+'55':'#ffffff35';
    g.beginPath();g.ellipse((sample(seed,i,1)-.5)*side,(sample(seed,i,2)-.5)*side,
      .1+sample(seed,i,3)**4*6,.15+sample(seed,i,4)**3*3,0,0,Math.PI*2);g.fill();
  }
  // Paint details once into the terrain texture, without extra draw calls.
  for(let i=0;i<(compact?120:320);i++){
    const x=(sample(seed,i,71)-.5)*side,z=(sample(seed,i,72)-.5)*side;
    g.save();g.translate(x,z);g.rotate(sample(seed,i,73)*6.28);
    if(style==='space'||style==='volcano'){
      g.strokeStyle='#37255442';g.lineWidth=.09;g.beginPath();g.ellipse(0,0,.46,.32,0,0,Math.PI*2);g.stroke();
    }else if(style==='ocean'||style==='snow'||style==='desert'){
      g.strokeStyle='#fff9dc88';g.lineWidth=.08;g.beginPath();g.arc(0,0,.6,.4,2.4);g.stroke();
    }else{
      g.fillStyle=i%3?'#285d4940':'#fff3b7';
      for(let j=0;j<4;j++){g.rotate(Math.PI/2);g.beginPath();g.ellipse(.13,0,.13,.07,0,0,Math.PI*2);g.fill();}
    }
    g.restore();
  }
  g.lineJoin='round';g.lineCap='round';
  const height=ctx.elevation;
  const built=program.match?(x,z)=>Math.abs(x)<17&&Math.abs(z)<18:neighbourhoods(ctx,g,palette,city,height);
  const net=[...program.objects.values()].find(o=>o.model==='goal' && /^m\d_net$/.test(o.id));
  if(program.match){
    for(let i=0;i<12;i++){
      g.fillStyle=i%2?'#36a171':'#49b17d';g.fillRect(-12,-17+i*34/12,24,2.85);
    }
    g.strokeStyle='#faffef';g.lineWidth=.16;g.strokeRect(-11,-16,22,32);
    g.beginPath();g.moveTo(-11,0);g.lineTo(11,0);g.stroke();
    g.beginPath();g.arc(0,0,3.4,0,Math.PI*2);g.stroke();
    for(const dir of [1,-1]){
      g.strokeRect(-6,16*dir,12,-5*dir);
      g.fillStyle=dir>0?'#ff5555':'#3282ff';g.fillRect(-3.3,16*dir,6.6,dir);
      for(let j=0;j<3;j++){
        box(1.45,.7+j*.55,31,dir*(13+j*1.35),.35+j*.275,0,j===1?'#fff5cd':dir>0?'#f25961':'#487cf5');
      }
    }
  }else if(net){
    g.save();g.translate(net.x,net.z);
    for(let i=0;i<8;i++){
      g.fillStyle=i%2?'#43aa7a':'#50bd82';
      g.fillRect(-10,-19+i*2.5,20,2.52);
    }
    g.strokeStyle='#e7fff5';g.lineWidth=.2;
    g.strokeRect(-9,-18,18,18);g.strokeRect(-6,-6,12,6);
    g.beginPath();g.arc(0,-15,2.65,0,Math.PI*2);g.stroke();
    g.restore();
  }
  tex.update();
  const floor=B.MeshBuilder.CreateGround('district-floor',{width:side,height:side,
    subdivisions:height===flat?1:Math.ceil(side/(compact?1.7:1.2))},scene);
  if(height!==flat){
    const key=B.VertexBuffer.PositionKind,vertices=floor.getVerticesData(key);
    for(let i=0;i<vertices.length;i+=3)vertices[i+1]=height(vertices[i],vertices[i+2]);
    floor.setVerticesData(key,vertices);
    floor.convertToFlatShadedMesh();
    floor.refreshBoundingInfo();
  }
  const soil=new B.StandardMaterial('soil',scene);
  soil.diffuseTexture=tex;soil.specularColor=B.Color3.Black();floor.material=soil;
  floor.receiveShadows=true;floor.isPickable=false;
  if(city)box(side+52,.6,side+52,0,-.34,0,palette[0]);
  const lod=[];
  const kit=ctx.kit;
  const tree=kit.trees,place=kit.village;
  for(let i=0;i<(compact?32:64);i++){
    const u=sample(seed,i,11),v=sample(seed,i,12);
    const x=(u-.5)*side,z=(v-.5)*side;
    if(program.match&&Math.abs(x)<17&&Math.abs(z)<18)continue;
    if(net&&Math.abs(net.x-x)<11&&z>=net.z-20&&z<=net.z+2)continue;
    if(Math.hypot(x,z)<5||[...program.objects.values()].some(o=>Math.hypot(o.x-x,o.z-z)<o.size+4))continue;
    if(built(x,z))continue;
    const id=tree[i%tree.length];
    const prop=model(id,x,height(x,z),z,1.3+sample(seed,i,13)*2,i*.73);
    if(prop)lod.push(prop.root);
    if(prop&&i%4===0){
      const shrub=model(tree[(i+1)%tree.length],x+.9,height(x+.9,z+.55),z+.55,.55+u,i);
      if(shrub)lod.push(shrub.root);
    }
  }
  for(let i=0;i<40;i++){
    if(compact&&i%2)continue;
    const along=(i%10-4.5)*side/10,beyond=r+6+sample(seed,i,17)*3;
    const x=i<20?along:i<30?beyond:-beyond,z=i>=20?along:i<10?beyond:-beyond;
    const id=i%3?place[i%place.length]:tree[i%tree.length];
    const prop=model(id,x,0,z,6+sample(seed,i,18)*7,i*.32);
    if(prop)lod.push(prop.root);
  }
  for(const s of [-1,1]){
    box(side,.15,.25,0,.03,s*r,palette[2]);box(.25,.15,side,s*r,.03,0,palette[2]);
  }
  camera.maxZ=180;
  const sky=scene.getMeshByName('sky');
  sky.scaling.setAll(2);
  const weather=atmosphere({...ctx,plan:{world:game.world,seed,style,road:()=>Infinity,built,height},sky,shadow});
  const wander=program.match?()=>{}:wildlife(ctx,style,height);
  let last=-1;
  function update(time,low){
    const {x,y,z,t}=program.state;
    weather({x,y,z,elapsed:t,next:program.score},time,low);
    wander?.(time,low);
    if(t-last>.18){
      last=t;
      for(const node of lod){
        const p=node.position;
        const distance=Math.hypot(x-p.x,z-p.z);
        node.setEnabled(distance<(low?35:65) && (distance>3||p.y>4));
      }
    }
  }
  return {update,ground:g.canvas};
}
