import { grove } from './sky-art.mjs';
import {districts} from './adventures.mjs';
import {sample} from './expedition.mjs';
import {savedMissions} from './missions.mjs';

const families=['arena','mill','grove','fair','orbit','coast','spire','town'];
const themes=Object.fromEntries(districts.flatMap(([,list],i)=>list.split(' ').map(key=>[key,families[i]])));
export function sceneryFor(task,style,world){
  if(world.landmark!=='none'&&world.landmark)return world.landmark;
  if(task==='lighthouse')return 'coast';
  if(['frost','giant','storm'].includes(task))return 'spire';
  return themes[task]||({city:'town',candy:'fair',space:'orbit',ocean:'coast',snow:'spire',desert:'pyramid',volcano:'ruins'})[style]||'grove';
}

// One backdrop and up to two near landmarks that can disappear behind the camera.
export function scenic({B,scene,game,program,compact,elevation=()=>0},extent){
  const world=game.world||{},seed=world.seed||1;
  const rand=(i,k)=>sample(seed,i,k);
  const style=world.biome&&world.biome!=='native'?world.biome:game.theme;
  const ice=style==='snow',sea=style==='ocean',space=style==='space',hot=['desert','volcano'].includes(style);
  const rock=ice?'#6085b3':hot?'#974652':space?'#594d92':'#437778';
  const turf=ice?'#f2ffff':hot?'#ffb863':space?'#9386e4':sea?'#98db62':'#97d85f';
  const leaf=ice?'#207e97':hot?'#dd6635':space?'#7853c6':style==='candy'?'#ff789d':'#258360';
  const honey='#ffba36',ivory='#fff1cc',ink='#303956',red='#f35340',mint='#55e8d9',wood='#92503a';
  let positions=[],colors=[],indices=[];
  const paints=new Map();
  const material=new B.StandardMaterial('facet-light',scene);
  material.disableLighting=true;material.backFaceCulling=false;
  material.emissiveColor=B.Color3.FromHexString(world.time==='night'?'#8f89d6':world.time==='dusk'?'#ffc9a9':'#ffffff');
  function flush(name){
    const mesh=new B.Mesh(name,scene);
    const data=new B.VertexData();
    data.positions=positions;data.colors=colors;data.indices=indices;
    data.applyToMesh(mesh);
    mesh.material=material;mesh.isPickable=false;
    positions=[];colors=[];indices=[];
    return mesh;
  }
  function face(a,b,c,color,shade){
    if(!paints.has(color))paints.set(color,B.Color3.FromHexString(color));
    const {r,g,b:blue}=paints.get(color);
    for(const v of [a,b,c]){
      indices.push(indices.length);positions.push(...v);
      colors.push(r*shade,g*shade,blue*shade,1);
    }
  }
  function tier(x,y,z,r,top,h,color,n=7,depth=1,angle=0){
    const point=(i,r,y)=>[x+r*Math.cos(i*2*Math.PI/n+angle),y,z+depth*r*Math.sin(i*2*Math.PI/n+angle)];
    for(let i=0;i<n;i++){
      const a=point(i,r,y),b=point(i+1,r,y),c=point(i,top,y+h),d=point(i+1,top,y+h);
      const light=.82+.17*Math.cos((i+.5)*2*Math.PI/n+angle+1.9);
      if(r)face(a,b,c,color,light);
      if(top){
        face(c,b,d,color,light);
        face(c,d,[x,y+h,z],color,1.08);
      }
    }
  }
  const slab=(x,y,z,w,h,d,c)=>tier(x,y,z,w*.707,w*.707,h,c,4,d/w,Math.PI/4);
  function pine(x,y,z,s){
    tier(x,y,z,s*.08,s*.05,s*.5,wood,5);
    tier(x,y+s*.19,z,.32*s,.05*s,.56*s,leaf,7);
    tier(x,y+s*.46,z,.245*s,0,.54*s,ice?ivory:hot?honey:space?mint:'#5cbd6c',7,1,.26);
  }
  const generated=game.program?.code?.startsWith('let roamingV2=1,');
  function crystal(x,y,z,s,col){
    // Leave collectible silhouettes to the authored world.
    if(generated){
      tier(x,y,z,.32*s,.14*s,.28*s,rock,6,.76);
      return;
    }
    tier(x,y,z,s*.12,s*.16,s*.68,col,5);
    tier(x,y+s*.68,z,s*.16,0,s*.32,ivory,5);
  }
  function tower(x,y,z,s,color){
    tier(x,y,z,1.35*s,.85*s,4*s,ivory,8);
    tier(x,y+s*1.6,z,1.18*s,1.1*s,.7*s,color,8);
    tier(x,y+4*s,z,1.36*s,1.36*s,.27*s,ink,8);
    tier(x,y+4.27*s,z,.8*s,.8*s,1.1*s,honey,8);
    tier(x,y+5.37*s,z,1.38*s,0,1.28*s,color,8);
    tier(x,y+6.6*s,z,.07*s,.07*s,.77*s,ink,5);
    slab(x+.41*s,y+7*s,z,s,.45*s,s*.1,color);
  }
  function landmark(type,x,y,z,s){
    if(type==='coast'||type==='tower')tower(x,y,z,s,red);
    else if(type==='grove'){
      tier(x,y,z,s,s*.48,4.6*s,wood);
      for(let j=0;j<5;j++){
        const a=j*2.4,r=j?2:0,b=y+(j?2.8+j*.23:5)*s;
        const px=x+r*s*Math.cos(a),pz=z+r*s*Math.sin(a);
        tier(px,b,pz,1.3*s,2.25*s,1.4*s,leaf);
        tier(px,b+1.4*s,pz,2.25*s,.65*s,2.15*s,j%2?'#50b97b':turf);
      }
    }else if(type==='mill'||type==='fair'){
      tier(x,y,z,2*s,1.4*s,3.8*s,ivory,8);
      for(let i=0;i<10;i++){
        const p=j=>[x+2.55*s*Math.cos(j*.62832),y+3.8*s,z+2.55*s*Math.sin(j*.62832)];
        face(p(i),p(i+1),[x,y+s*6.6,z],i%2?(type==='mill'?red:'#eb507f'):ivory,1);
      }
      slab(x,y,z-1.72*s,s,2*s,.5*s,wood);
      for(const sign of [-1,1])slab(x+sign*s,y+2*s,z-1.32*s,.55*s,.88*s,.3*s,ink);
      if(type==='mill')for(let j=0;j<4;j++){
        const p=(a,b)=>[x+s*(a*Math.cos(j*1.571+.52)-b*Math.sin(j*1.571+.52)),y+s*(4+a*Math.sin(j*1.571+.52)+b*Math.cos(j*1.571+.52)),z-2.6*s];
        face(p(0,0),p(3,0),p(3,.8),honey,1);face(p(0,0),p(3,.8),p(.8,.8),ivory,1);
      }
    }else if(type==='pyramid'){
      for(let j=0;j<5;j++)tier(x,y+j*s,z,(6-j)*s,(5-j)*s,s,j===4?honey:'#ed9155',4,1,.78);
    }else if(type==='town'||type==='castle'){
      for(let j=-1;j<2;j++){
        const a=x+j*s*2.6,h=s*(j?4.8:7);
        slab(a,y,z,2.6*s,h,2.5*s,j?red:'#528ec5');
        for(let k=1;k<h/s;k++)slab(a,y+k*s,z-1.3*s,1.6*s,.45*s,.2*s,ivory);
        tier(a,y+h,z,2*s,type==='castle'?0:2*s,s*1.9,ink,4,1,.785);
      }
    }else if(type==='orbit'||type==='spire'){
      for(let j=-1;j<2;j++)crystal(x+j*1.65*s,y,z,j?3.5*s:6.5*s,j?'#8a6dee':mint);
      for(let j=0;j<16;j++)tier(x+s*3.4*Math.cos(j*.393),y+s*(5.6+Math.cos(j*.393)*.8),z+s*3.4*Math.sin(j*.393),.25*s,0,.48*s,j%2?honey:ivory,4);
    }else{
      for(const sign of [-1,1])slab(x+sign*2*s,y,z,.82*s,4*s,s,ink);
      slab(x,y+4*s,z,5.3*s,.65*s,1.3*s,honey);
      for(let j=-2;j<=2;j++)tier(x+j*s,y+4.65*s,z,.45*s,0,s,j%2?red:ivory,4);
    }
  }
  const keys=program?.match?['football']:savedMissions(game);
  const type=sceneryFor(keys[0],style,world);
  const r=extent;
  const orbit=space||type==='orbit';
  const urban=type==='arena'||type==='town'||style==='city';
  const coast=sea||type==='coast'||type==='tower';
  function planet(x,y,z,s){
    for(let i=0;i<8;i++){
      const a=i*Math.PI/8,b=a+Math.PI/8;
      tier(x,y-s*Math.cos(a),z,s*Math.sin(a),s*Math.sin(b),s*(Math.cos(a)-Math.cos(b)),
        ['#7943af','#a461d0','#fd99ac','#ffb984','#ffe6a3','#feac97','#e7749e','#cb60a7'][i],12);
    }
    const point=(i,k)=>[x+Math.cos(i*.19635)*s*k,y+Math.cos(i*.19635)*s*k*.24,z+Math.sin(i*.19635)*s*k];
    for(let i=0;i<32;i++){
      const a=point(i,1.22),b=point(i+1,1.22),c=point(i,1.74),d=point(i+1,1.74);
      face(a,b,c,ivory,.93);face(b,c,d,ivory,.93);
    }
  }
  if(orbit)planet(-r*.55,6,r+14,r*.16);
  for(let i=0;i<(compact?14:22);i++){
    const a=2*Math.PI*(i+rand(i,88)*.62)/(compact?14:22),d=r*1.46+8+rand(i,5)*12;
    const x=d*Math.sin(a),z=d*Math.cos(a),size=5+rand(i,8)*10;
    const h=(7+rand(i,17)*13)*(world.terrain==='peaks'?1.36:world.terrain==='flat'?.55:1);
    if(orbit){
      const u=size*.22,b=rand(i,51)*13;
      tier(x,b,z,.1,u,u,rock,5);tier(x,b+u,z,u,.2,u*.74,'#b3a5da',5);
    }else if(urban){
      for(let j=0;j<3;j++){
        const height=(h+3)*(.5+rand(i,j+21)*.58),px=x+(j-1)*6;
        const paint=['#466490','#6695ac','#785990','#ef8472'][(i+j)%4];
        slab(px,-4,z,5.6,height+4,6,paint);
        for(let l=2;l<height;l+=2)slab(px,l,z,4.7,.74,6.1,l%6?mint:ivory);
      }
    }else{
      const low=coast?.54:1;
      tier(x,-5,z,size,size*.37,h*low,rock,6,.86,a);
      tier(x,h*low-5,z,size*.37,size*.07,h*.22,hot?honey:ice||h>17?ivory:turf,6,.86,a);
    }
  }
  for(const sign of [-1,1]){
    const x=sign*r*(.32+rand(sign+1,32)*.46),z=r+10,y=1+rand(sign+1,4)*2;
    if(orbit){
      if(sign>0)for(let k=-1;k<2;k++)crystal(x+k*3,0,z,6+rand(k+1,6)*6,k?mint:ivory);
      continue;
    }
    if(urban){
      for(let i=0;i<3;i++)landmark('town',x+i*sign*7,-1,z+i*3,.83+rand(i,3));
      continue;
    }
    if(coast&&sign<0){
      for(let j=0;j<3;j++){
        const a=x+j*7,b=z+rand(j,6)*6,h=4+rand(j,8)*4;
        tier(a,-1,b,1.8,2.4,1.6,wood,6,.5);
        slab(a,.6,b,.13,h,.15,ink);
        face([a,.9,b],[a,h,b],[a+3,1,b],ivory,1);
        face([a-.25,1,b],[a-.25,h*.8,b],[a-2,1,b],j===1?red:honey,1);
      }
      continue;
    }
    tier(x,-3,z,6,9,y+3,rock,9);
    tier(x,y,z,9,8,.75,turf,9);
    const far=keys[sign<0?1:2];
    const accents={mill:'town',fair:'mill',grove:'mill',spire:'castle',coast:'coast',tower:'tower',castle:'tower',pyramid:'ruins'};
    landmark(far?sceneryFor(far,style,world):sign<0?accents[type]||'ruins':coast?'coast':ice?'spire':'grove',x,y+.75,z,.84);
    for(let i=0;i<3;i++)pine(x+sign*(4+i),y+.65,z+i-3,3+i);
  }
  const near=[];
  if(program){
    const objects=[...program.objects.values()];
    const zones=new Map();
    for(const {to} of game.program.test){
      const key=to.match(/^m\d_/)?.[0]||'';
      const o=program.objects.get(to);
      if(!o)continue;
      const bounds=zones.get(key)||[o.x,o.z,o.x,o.z];
      zones.set(key,[Math.min(bounds[0],o.x),Math.min(bounds[1],o.z),Math.max(bounds[2],o.x),Math.max(bounds[3],o.z)]);
    }
    const clear=(x,z,gap)=>Math.hypot(x,z)>4&&!near.some(p=>Math.hypot(p.x-x,p.z-z)<3)&&
      objects.every(o=>Math.hypot(o.x-x,o.z-z)>o.size*.55+gap)&&
      ![...zones.values()].some(([a,b,c,d])=>x>a-gap&&x<c+gap&&z>b-gap&&z<d+gap);
    if(program.match){
      for(const side of [-1,1]){
        for(let i=0;i<(compact?42:66);i++){
          const x=side*(13+1.35*(i%3)),z=(Math.floor(i/3)+.5)*(compact?2.1:1.35)-14.8,y=.7+(i%3)*.55;
          tier(x,y,z,.38,.32,.61,[red,ivory,honey,mint][Math.floor(rand(i,44)*4)],5);
          tier(x,y+.61,z,.27,.25,.42,'#ffb789',5);
          tier(x,y+1.03,z,.31,.16,.17,side>0?red:ink,5);
        }
        for(const z of [-17,17]){
          slab(side*12,0,z,.23,6,.23,ink);
          slab(side*12,5,z,3,1.45,.4,ink);
          for(let j=0;j<8;j++)slab(side*12+(j%4-1.5)*.68,5.1+Math.floor(j/4)*.64,z,.53,.53,.46,ivory);
        }
      }
    }else{
      flush('scenic-skyline').freezeWorldMatrix();
      for(const sign of [-1,1]){
        for(let j=0;j<8;j++){
          const x=sign*(10+rand(j,13)*5),z=8+j*2;
          if(!clear(x,z,2.8))continue;
          if(r<=18&&z>16)break;
          tier(x,.01,z,2.55,2.3,.24,rock);
          tier(x,.25,z,2.32,2.2,.18,turf);
          if(sign<0||orbit||urban)landmark(type,x,.43,z,.78);
          else if(!hot&&!sea&&world.time!=='night'){
            const trees=grove(scene,x,.41,z,ice,compact);
            near.push({x,z,prop:trees});
            trees.position.y=elevation(x,z);
            trees.freezeWorldMatrix();
          }else for(let i=-1;i<2;i++)pine(x+i*1.3,.41,z+i,i?3:5);
          const prop=flush('scenic-landmark');
          prop.position.y=elevation(x,z);
          prop.freezeWorldMatrix();
          near.push({x,z,prop});
          break;
        }
      }
      scene.onBeforeRenderObservable.add(()=>{
        const {x,z}=program.state;
        const dx=scene.activeCamera.position.x-x,dz=scene.activeCamera.position.z-z;
        for(const p of near){
          const t=Math.max(0,Math.min(1,((p.x-x)*dx+(p.z-z)*dz)/(dx*dx+dz*dz||1)));
          p.prop.setEnabled((p.x-x-t*dx)**2+(p.z-z-t*dz)**2>9);
        }
      });
      for(let i=0;i<(compact?45:90);i++){
        const x=(rand(i,98)-.5)*32,z=rand(i,74)*26-4,y=elevation(x,z);
        if(coast){
          if(clear(x,z,2))slab(x,y+.018,z,.28+rand(i,77)*1.5,.008,.075,'#84f4df');
          continue;
        }
        if(!clear(x,z,2.25))continue;
        if(i%4===0){
          tier(x,y,z,.65,.36,.38,rock,5,.65);
          tier(x+.43,y,z+.31,.38,.13,.21,ice?ivory:rock,5);
        }else if(orbit||ice||hot){
          crystal(x,y,z,.44+rand(i,27)*.73,i%2?mint:ice?'#90bde7':honey);
          crystal(x+.21,y,z-.12,.33+rand(i,13)*.32,orbit?'#cf89ff':mint);
        }else if(urban&&generated){
          slab(x,y+.01,z,.44,.015,.44,ink);
        }else if(urban){
          tier(x,y,z,.23,.06,.65,'#ef6d29',6);
          tier(x,y+.22,z,.19,.16,.13,ivory,6);
        }else{
          tier(x,y,z,.5,.38,.08,leaf,6,.65);
          for(let k=-1;k<=(i%3);k++){
            const h=.23+rand(i+k+1,6)*.36;
            tier(x+k*.25,y,z,.04,.04,h,leaf,4);
            tier(x+k*.25,y+h,z,.16,.08,.19,[red,honey,ivory][(i+k+1)%3],5);
          }
        }
      }
    }
  }
  if(!positions.length)return;
  const mesh=flush('scenic-relief');
  if(!program&&['race','islands','explore'].includes(game.template)){
    const origin=scene.activeCamera.position;
    scene.onBeforeRenderObservable.add(()=>mesh.position.set(origin.x,0,origin.z));
  }else mesh.freezeWorldMatrix();
}
