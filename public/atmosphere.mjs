import { sample } from './expedition.mjs';

// A single dynamic mesh keeps the moving grass and weather to one draw call.
export function atmosphere({B,scene,plan,compact,sun,fill,ball,sky,shadow,reduced}) {
  const {world,seed,style}=plan;
  const max=compact?75:180;
  const particles=new B.Mesh('wind',scene);
  const surface=new B.StandardMaterial('wind-colors',scene);
  surface.disableLighting=true;
  surface.emissiveColor=B.Color3.White();
  surface.backFaceCulling=false;
  particles.material=surface;
  particles.isPickable=false;
  particles.alwaysSelectAsActiveMesh=true;
  const data=new B.VertexData();
  const positions=new Float32Array(max*9);
  const colors=new Float32Array(max*12);
  data.positions=positions;
  data.colors=colors;
  data.indices=Array.from({length:max*3},(_,i)=>i);
  data.applyToMesh(particles,true);
  const constants=Array.from({length:max},(_,i)=>[sample(seed,i,1),sample(seed,i,2),sample(seed,i,3)]);
  const clouds=[];
  if(!['space','ocean'].includes(style)) {
    for(let i=0;i<(compact?4:9);i++){
      const clump=new B.TransformNode('cloud',scene);
      for(let j=0;j<3;j++){
        const puff=ball(5,j*4-4,j===1?1.6:0,0,'#fffcf6',clump);
        puff.scaling.set(1.7,j===1?1:.63,1.1);
        puff.isPickable=false;
      }
      clouds.push(clump);
    }
  }
  const start=world.time==='night'?Math.PI:world.time==='dusk'?Math.PI/2:0;
  if(world.time==='day' && style==='forest') scene.fogColor.set(.68,.87,1);
  const initialFog=scene.fogColor.clone();
  const orb=ball(10,0,0,0,'#fff4c2',null,true);
  orb.isPickable=false;
  orb.applyFog=false;
  const sunGlow=new B.StandardMaterial('sunrise',scene);
  sunGlow.disableLighting=true;
  sunGlow.emissiveColor=B.Color3.FromHexString('#fff3bc');
  orb.material=sunGlow;
  const dusk=B.Color3.FromHexString('#f79b7f'),night=B.Color3.FromHexString('#454574');
  const midday=B.Color3.FromHexString('#bcdeff');
  const initial=sky.material.emissiveColor.clone();
  const shade=B.Color3.FromHexString('#464380');
  let burstAt=-5;
  let previous=0;
  const point=new B.Vector3();
  const wrap=(v,length)=>v-length*Math.floor(v/length);
  return (s,time,low) => {
    time=reduced ? 0 : s.elapsed;
    const clock=start+time*Math.PI/145;
    orb.position.set(s.x+26,26+9*Math.cos(clock),s.z-91);
    const day=.5+.5*Math.cos(clock);
    const cycle=Math.min(1,time/50);
    const storm = world.weather==='rain'||world.weather==='snow';
    const wet=storm ? .72+.28*Math.cos(time*.12) : Math.max(0,Math.sin(time*.057-2.25))**4;
    const strength=world.weather==='fog'?1:wet;
    scene.fogDensity=(low ? .012 : .009)+strength*.012;
    const skyTone=B.Color3.Lerp(night,midday,day);
    const sunset=Math.pow(Math.sin(clock),8)*.72;
    B.Color3.LerpToRef(initialFog,B.Color3.Lerp(skyTone,dusk,sunset),cycle,scene.fogColor);
    B.Color3.LerpToRef(initial,B.Color3.Lerp(shade,initial,day),cycle,sky.material.emissiveColor);
    fill.intensity=.52+day*.36;
    sun.intensity=(.58+day*.59)*(1-strength*.35);
    sun.direction.set(-.6*Math.cos(clock),-1,-.38);
    sun.position.set(s.x-22*sun.direction.x,s.y+22,s.z+8);
    if(shadow) scene.shadowsEnabled=!low;
    clouds.forEach((c,i)=>{
      const [u,v,w]=constants[i];
      c.position.set(s.x+wrap(112*u+time*.95-s.x,112)-56,24+w*10,s.z+wrap(v*106-s.z,106)-53);
      c.rotation.y=w*3;
      c.setEnabled(!low || i<4);
    });
    if(previous!==s.next){
      previous=s.next;burstAt=time;
      point.set(s.x,s.y+1,s.z);
    }
    const age=time-burstAt;
    const snow=world.weather==='snow'||(!storm && style==='snow');
    for(let i=0;i<max;i++){
      const [u,v,w]=constants[i];
      const isGrass=!plan.flight && style==='forest' && i%3!==0;
      const spark=i<18 && age<.85 && !reduced;
      let x,z,y,h,r,lean=0, color;
      if(low && i>max*.6) {positions.fill(0,i*9,i*9+9);continue;}
      if(spark) {
        x=point.x+Math.sin(7*u)*age*4;z=point.z+Math.cos(7*u)*age*4;
        y=point.y+age*(4+v*5)-6*age*age;r=.14*(1-age);h=2*r;color=[1,.85,.25];
      } else if(isGrass){
        x=Math.floor(s.x/24-u+.5)*24+u*24;
        z=Math.floor(s.z/24-v+.5)*24+v*24;
        if(plan.built?.(x,z)||Math.abs(x-plan.road(z))<3){positions.fill(0,i*9,i*9+9);continue;}
        y=plan.height(x,z)-.06;h=.32+w*.48;r=.09;lean=.2*Math.sin(time*2.7+x*.56);
        color=[.44*day,.44+.32*day,.18];
      } else {
        const falling=wet>v*.96+.02;
        x=s.x+wrap(u*27-s.x+Math.sin(time*.9+v*16),27)-13.5;
        z=s.z+wrap(v*28-s.z,28)-14;
        y=s.y+wrap(12*w-time*(falling?(snow?1.4:10):-.38),12)-3;
        r=falling?(snow?.065:.02):.04;h=falling&&!snow?.5:r*2;
        color=falling?[.8,.93,1]:[1,.89,.4];
      }
      positions.set([x-r,y,z-r*.45,x+r,y,z+r*.45,x+lean,y+h,z],i*9);
      for(let j=0;j<3;j++)colors.set([...color,1],i*12+j*4);
    }
    particles.updateVerticesData(B.VertexBuffer.PositionKind,positions);
    particles.updateVerticesData(B.VertexBuffer.ColorKind,colors);
  };
}
