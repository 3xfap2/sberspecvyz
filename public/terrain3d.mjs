import {activeTiles, decorations, sample, tileSize} from './expedition.mjs';

const treeSets = {
  forest: ['tree_single_A','tree_single_B','trees_A_medium','trees_B_small'],
  snow:['tree_single_A','trees_A_small','mountain_B'],
  desert:['rock_single_C','rock_single_D','rock_single_A'],
  volcano:['mountain_B','rock_single_D','mountain_C'],
  city:['city_building_c','city_building_d','city_building_h'],
  space:['rock_single_C','rock_single_A','mountain_A'],
  ocean:['waterplant_A','waterplant_B','waterplant_C'],
  candy:['tree_single_B','trees_B_small','tree_single_A'],
};
const tint = {
  forest:['#75ba67','#a8cc66','#ffcd88','#36c6d6'],snow:['#c2e6ff','#f3ffff','#8cbae5','#37c9ef'],
  desert:['#e89953','#ffcd77','#ffdf99','#28c4c9'],volcano:['#504564','#964340','#cc8962','#ff5614'],
  city:['#648887','#889c9c','#515573','#4ca8db'],space:['#525485','#b680d0','#86ddff','#5341ef'],
  ocean:['#48a1ac','#96eece','#f7da95','#226ab8'],candy:['#da91d8','#ffacb4','#fff4ba','#7766da'],
};

export function sceneKit(plan, compact) {
  const {world,style,seed} = plan;
  const color=seed%2?'red':'blue';
  const landmark = {castle:'building_castle_'+color, tower:'building_tower_B_'+color,
    ruins:'building_destroyed', pyramid:'mountain_C', none:'building_windmill_'+color}[world.landmark];
  const village = [landmark,'building_home_A_'+color,'building_market_'+color,'building_watermill_'+color,'building_tavern_'+color];
  if(style==='space') village.splice(1,4,'space_basemodule_e','space_lander_a','space_solarpanel');
  if(style==='city') village.splice(1,4,'city_building_a','city_building_b','city_building_g');
  if(['volcano','ocean'].includes(style)) village.splice(1,4,'rock_single_B','rock_single_E');
  const groups = {village, trees:treeSets[style], rocks:['rock_single_A','rock_single_E','rock_single_C']};
  if(compact) for(const [key,ids] of Object.entries(groups)) groups[key]=ids.slice(0,2);
  return groups;
}

// Integer grid coordinates give neighbouring patches identical vertices at their seams.
function landMesh(B,scene,plan,a,b,palette,ground,compact) {
  const positions=[], indices=[], colors=[], normals=[], uvs=[];
  const n=compact ? 24 : 32;
  const stride=n+1;
  for(let row=0;row<=n;row++) for(let col=0;col<=n;col++) {
    const x=(a+col/n)*tileSize, z=(b+row/n)*tileSize;
    const y=plan.height(x,z);
    positions.push(x,y,z);
    uvs.push(col*3/n,row*3/n);
    const road=Math.abs(x-plan.road(z));
    const grain=sample(plan.seed,a*n+col,b*n+row);
    const shade=.91+grain*.13;
    const grass=B.Color3.Lerp(palette[0],palette[1],.48+.3*Math.sin(x*.17+z*.23)+grain*.19);
    const c=B.Color3.Lerp(grass,palette[2],Math.max(0,Math.min(1,3.4-road+grain*.4)));
    if(y>7) B.Color3.LerpToRef(c,palette[1],Math.min(1,(y-7)*.09),c);
    colors.push(c.r*shade,c.g*shade,c.b*shade,1);
    const i=row*stride+col;
    if(col<n && row<n) indices.push(i,i+1,i+stride,i+1,i+stride+1,i+stride);
  }
  B.VertexData.ComputeNormals(positions,indices,normals);
  const mesh=new B.Mesh('country',scene);
  const data=new B.VertexData();
  Object.assign(data,{positions,indices,normals,colors,uvs});
  data.applyToMesh(mesh);
  mesh.material=ground;
  mesh.isPickable=false;
  mesh.receiveShadows=true;
  mesh.freezeWorldMatrix();
  return mesh;
}

export function streamTerrain({B,scene,plan,kit,model,box,cylinder,compact,shadows}) {
  const palette=tint[plan.style].map(c=>B.Color3.FromHexString(c));
  const ground=new B.StandardMaterial('meadow',scene);
  ground.specularColor=B.Color3.Black();
  const grain=new B.DynamicTexture('flecks',512,scene,true);
  const ctx=grain.getContext();
  ctx.fillStyle='#f9fff9';
  ctx.fillRect(0,0,512,512);
  for(let i=0;i<2700;i++) {
    ctx.fillStyle=i%3?'#1a23551b':'#76561a23';
    ctx.fillRect(sample(plan.seed,0,i)*512,sample(plan.seed,1,i)*512,i%11+2,i%5+1);
  }
  grain.wrapU=grain.wrapV=B.Texture.WRAP_ADDRESSMODE;
  grain.update();
  ground.diffuseTexture=grain;
  const water=B.MeshBuilder.CreateGround('water',{width:320,height:320},scene);
  const lake=new B.StandardMaterial('ripples',scene);
  lake.diffuseColor=palette[3];
  lake.specularColor=new B.Color3(.38,.6,.81);
  lake.emissiveColor=palette[3].scale(plan.style==='volcano'?.8:.21);
  const foam=new B.DynamicTexture('water-lines',256,scene,true);
  const texture=foam.getContext();
  texture.fillStyle='#badbeb'; texture.fillRect(0,0,256,256);
  for(let i=0;i<75;i++){
    texture.fillStyle=i%4?'#5eaacf55':'#ffffffd0';
    texture.fillRect(sample(plan.seed,3,i)*256,sample(plan.seed,4,i)*256,8+i%22,1+i%3);
  }
  foam.wrapU=foam.wrapV=B.Texture.WRAP_ADDRESSMODE;
  foam.uScale=foam.vScale=22;
  foam.update();
  lake.diffuseTexture=foam;
  lake.specularColor.set(.08,.14,.18);
  water.material=lake;
  water.isPickable=false;
  const patches = new Map();
  let cell='',quality;
  const hills=plan.world.terrain==='peaks';
  function create(tile) {
    const {a,b,key}=tile;
    const land=landMesh(B,scene,plan,a,b,palette,ground,compact);
    const nodes=[];
    const blocks=[];
    const points=decorations(plan,a,b);
    // Keep an unmistakable landmark near the first bend even in sparse layouts.
    if(a===Math.floor((plan.road(-24)-plan.bank*10)/tileSize) && b===-1){
      const x=plan.road(-24)-plan.bank*10, z=-24;
      points.unshift({x,z,y:plan.height(x,z),scale:1.55,group:'village',roll:0});
    }
    if(plan.style==='forest'||plan.style==='snow') {
      for(let j=0;j<5;j++)for(const side of [-1,1]){
        const z=b*tileSize+5+9*j;
        const roll=sample(plan.seed,b,j,side);
        const x=plan.road(z)+side*(5.6+roll*1.6);
        if(Math.floor(x/tileSize)!==a || Math.abs(x-plan.river(z))<5 || roll<.18)continue;
        points.push({x,z,group:'trees',scale:.7+roll*.48,roll:roll*.49,y:plan.height(x,z)});
      }
    }
    for (const point of points) {
      const {x,y,z,group,roll,scale}=point;
      if(blocks.some(p=>Math.hypot(p.x-x,p.z-z)<p.radius+1.6))continue;
      const selection=kit[group];
      const id=selection[Math.floor(roll*selection.length)];
      const size=(group==='trees'?5.4:group==='village'?6.4:hills?4:1.8)*scale;
      const radius=group==='village'?2.4:group==='trees'?.75:1;
      const angle=group==='village'?Math.sign(plan.road(z)-x)*Math.PI/2:roll*6;
      let node;
      if(group==='village' && plan.world.landmark==='pyramid' && id===kit.village[0]) {
        node=cylinder(size*1.1,size,x,y+size*.46,z,'#ffb642',0);
      } else {
        node=model(id,x,y-.14,z,size,angle)?.root;
      }
      if(!node) node=group==='trees'?cylinder(2.7,size,x,y+size*.44,z,'#318767',.15)
        :box(2.2,size,2.2,x,y+size*.45,z,'#c79878');
      nodes.push(node);
      blocks.push({x,z,radius});
      if(shadows && Math.abs(x-plan.road(z))<14) {
        for(const mesh of node.getChildMeshes()) shadows.addShadowCaster(mesh,false);
      }
    }
    patches.set(key,{land,nodes,blocks});
  }
  function update(s,time,low) {
    water.position.set(s.x,.04+.055*Math.sin(time*1.6),s.z);
    foam.uOffset=s.x*22/320+time*.02;
    foam.vOffset=s.z*22/320+time*.09;
    const radius=low ? 1 : 2;
    const key=Math.floor(s.x/tileSize)+':'+Math.floor(s.z/tileSize);
    if(key===cell && low===quality) return;
    cell=key;quality=low;
    const wanted=activeTiles(s.x,s.z,radius);
    const keep=new Set(wanted.map(t=>t.key));
    for(const [k,p] of patches) if(!keep.has(k)) {
      p.land.dispose();
      for(const node of p.nodes) {
        if(shadows) for(const mesh of node.getChildMeshes()) shadows.removeShadowCaster(mesh,false);
        node.dispose();
      }
      patches.delete(k);
    }
    for(const tile of wanted) if(!patches.has(tile.key))create(tile);
    for(const p of patches.values()) for(const node of p.nodes) {
      const dist=Math.hypot(node.position.x-s.x,node.position.z-s.z);
      node.setEnabled(dist<(low?76:114));
    }
  }
  function collide(s) {
    if(plan.flight || s.lift>1.5) return;
    const p=patches.get(Math.floor(s.x/tileSize)+':'+Math.floor(s.z/tileSize));
    for(const prop of p?.blocks || []) {
      const dx=s.x-prop.x,dz=s.z-prop.z,dist=Math.hypot(dx,dz);
      if(dist && dist<prop.radius) {
        s.x=prop.x+dx*prop.radius/dist;
        s.z=prop.z+dz*prop.radius/dist;
      }
    }
    s.y=Math.max(-.34,plan.height(s.x,s.z))+s.lift;
  }
  return {update,collide};
}
