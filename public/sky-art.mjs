import {ground,rim,islands,journey,buildings} from './sky-world.mjs';

let B;
const {sin,cos,PI,hypot}=Math, tau=2*PI;
const colorCache=new Map();
function rgb(hex){
  if(!colorCache.has(hex))colorCache.set(hex,B.Color3.FromHexString('#'+hex));
  return colorCache.get(hex);
}
// Bake one directional light per triangle and batch by island or moving part.
function batch(scene,name,parent){
  B=globalThis.BABYLON;
  if(!scene.getMaterialByName('paint')){
    const mat=new B.StandardMaterial('paint',scene);
    mat.disableLighting=true;mat.emissiveColor=B.Color3.White();mat.backFaceCulling=false;
  }
  const vertices=[],colors=[],indices=[];
  const root=new B.Mesh(name,scene);
  root.parent=parent||null;
  function tri(a,b,c,hex,shade){
    if(shade===undefined){
      const u=b[0]-a[0],v=b[1]-a[1],w=b[2]-a[2],x=c[0]-a[0],y=c[1]-a[1],z=c[2]-a[2];
      const nx=v*z-w*y,ny=w*x-u*z,nz=u*y-v*x;
      shade=.82+.24*(-.55*nx+.74*ny-.4*nz)/(hypot(nx,ny,nz)||1);
    }
    const col=rgb(hex);
    for(const p of [a,b,c]){
      indices.push(indices.length);vertices.push(...p);
      colors.push(col.r*shade,col.g*shade,col.b*shade+.025,1);
    }
  }
  function strip(a,b,col,shade){
    for(let i=0;i<a.length;i++){
      const j=(i+1)%a.length;
      tri(a[i],b[i],b[j],col,shade);
      tri(a[i],b[j],a[j],col,shade);
    }
  }
  function ring(x,y,z,w,d,n,turn=0){
    return Array.from({length:n},(_,i)=>[x+w*cos(i*tau/n+turn),y,z+d*sin(i*tau/n+turn)]);
  }
  function tube(x,y,z,r,h,t,col,n=8){
    const a=ring(x,y,z,r,r,n),b=ring(x,y+h,z,t,t,n);
    strip(a,b,col);
    if(t)for(let i=0;i<n;i++)tri(b[i],[x,y+h,z],b[(i+1)%n],col);
  }
  function blob(x,y,z,w,h,d,col,n=7,k=4,shade){
    let prev;
    for(let j=0;j<=k;j++){
      const a=PI*j/k;
      const pts=ring(x,y-h*cos(a),z,w*sin(a),d*sin(a),n,j%2*PI/n);
      if(prev)strip(prev,pts,col,shade);
      prev=pts;
    }
  }
  function box(x,y,z,w,h,d,col){
    const row=t=>[[x-w/2,t,z-d/2],[x+w/2,t,z-d/2],[x+w/2,t,z+d/2],[x-w/2,t,z+d/2]];
    const a=row(y-h/2),b=row(y+h/2);
    strip(a,b,col);
    tri(b[0],b[2],b[1],col);tri(b[0],b[3],b[2],col);
    tri(a[0],a[1],a[2],col);tri(a[0],a[2],a[3],col);
  }
  function beam(a,b,r,col){
    const axis=B.Vector3.FromArray(b).subtract(B.Vector3.FromArray(a)).normalize();
    const u=B.Vector3.Cross(axis,Math.abs(axis.y)>.95?B.Axis.X:B.Axis.Y).normalize();
    const v=B.Vector3.Cross(u,axis);
    const points=p=>Array.from({length:6},(_,i)=>B.Vector3.FromArray(p)
      .add(u.scale(r*cos(i*PI/3))).add(v.scale(r*sin(i*PI/3))).asArray());
    strip(points(a),points(b),col);
  }
  function finish(){
    const data=new B.VertexData();
    Object.assign(data,{positions:vertices,indices,colors});
    data.applyToMesh(root);
    root.material=scene.getMaterialByName('paint');
    root.isPickable=false;
    return root;
  }
  return {tri,strip,blob,tube,box,beam,finish};
}

export function dragon(scene,baby=false){
  const body=batch(scene,'dragon'),{blob,tube,beam}=body;
  const green=baby?'f48c56':'16bfab',dark=baby?'c85551':'087b83',gold='ffbe38';
  blob(0,.05,0,.54,.56,.94,green,10,6);
  blob(0,-.12,.13,.5,.49,.79,'ffe092');
  blob(0,.49,.68,.57,.53,.56,green,10,6);
  blob(0,.35,1.08,.42,.29,.43,green);
  for(const s of [-1,1]){
    blob(.455*s,.59,.9,.13,.2,.15,'fff4d8');
    blob(.52*s,.61,.92,.09,.145,.12,'202342');
    blob(.556*s,.67,.95,.04,.05,.05,'ffffff');
    beam([.32*s,.8,.58],[.49*s,1.32,.22],.108,gold);
    tube(.49*s,1.29,.22,.11,.21,0,'fff1ae');
    blob(.55*s,.69,.42,.21,.115,.22,dark);
    for(const z of [-.47,.44]){
      blob(.35*s,-.32,z,.21,.26,.23,dark);
      blob(.35*s,-.54,z+.08,.22,.14,.26,green);
      for(let j=-1;j<2;j++)blob(.35*s+.102*j,-.58,z+.29,.05,.06,.085,'ffe19d',5,3);
    }
  }
  for(let i=0;i<5;i++)tube(0,.55-i*.045,.4-i*.265,.135,.32-i*.024,0,gold,5);
  const root=body.finish(),wings=[];
  for(const s of [-1,1]){
    const wing=batch(scene,'wing',root);
    const a=[0,0,.22],b=[s*.79,.53,.46],c=[s*1.94,.76,.14],d=[s*1.67,.33,-.77],
      e=[s*.97,.18,-1.08],f=[s*.3,0,-.88],g=[0,0,-.4];
    for(const [p,q] of [[a,g],[g,f],[f,[s*.7,.21,-.74]],[[s*.7,.21,-.74],e],[e,[s*1.31,.36,-.65]],[[s*1.31,.36,-.65],d],[d,c]]){
      const mid=p.map((v,i)=>.67*v+.33*b[i]);
      wing.tri(mid,p,q,'ffac38',1);
      wing.tri(b,mid,q,'ffe26b',1.04);
    }
    for(const p of [a,c,d,e,f])wing.beam(b,p,p===a?.09:.042,green);
    wing.blob(...b,.108,.12,.1,gold);
    const mesh=wing.finish();mesh.position.set(s*.32,.23,0);
    wings.push(mesh);
  }
  const tail=[];
  let parent=root;
  for(let i=0;i<6;i++){
    const t=batch(scene,'tail',parent),r=.27-i*.035;
    t.blob(0,0,-.16,r,r,.32,green);
    t.tube(0,r*.85,-.16,r*.52,.24-i*.022,0,gold,5);
    if(i===5)t.blob(0,0,-.4,.15,.1,.25,gold,5,3);
    parent=t.finish();parent.position.set(0,i===0?-.04:0,i===0?-.61:-.32);
    tail.push(parent);
  }
  root.scaling.setAll(baby?.58:1);
  return {root,pose(t,flying,bank=0){
    root.rotation.z=bank;
    wings.forEach((w,i)=>w.rotation.z=(i?1:-1)*(flying?.48*sin(t*7)-.16:.12*sin(t*2)+.36));
    tail.forEach((m,i)=>{m.rotation.y=.095*sin(t*3-i*.55);m.rotation.x=.06*cos(t*3-i*.35);});
  }};
}

function tree(m,x,z,s,kind,base=ground(x,z)){
  const y=base-.23;
  m.tube(x,y,z,.17*s,1.66*s,.11*s,'915438',6);
  if(kind==='pink'){
    for(let j=0;j<5;j++){
      const a=j*2.4;
      m.blob(x+.68*s*cos(a),y+(1.95+j*.2)*s,z+.7*s*sin(a),1.02*s,.91*s,1.1*s,['fc7397','ff9caa','ffb59d'][j%3]);
    }
  }else{
    const palette=kind==='ice'?['328590','9bcfd5','f5ffff']:kind==='teal'?['106064','14836b','58bc72']:['217253','59af53','a7d84f'];
    for(let j=0;j<3;j++)m.tube(x,y+(.62+j*.72)*s,z,(1.04-j*.17)*s,(1.68-j*.12)*s,0,palette[j],7);
  }
}
function home(m,x,z,s,roof,y=ground(x,z)){
  m.box(x,y+.92*s,z,3*s,2.4*s,2.6*s,'fff0c8');
  for(const sign of [-1,1]){
    m.box(x+sign*s,y+1.23*s,z-1.325*s,.55*s,.64*s,.08*s,'345079');
    m.box(x+sign*s,y+1.23*s,z-1.38*s,.36*s,.46*s,.06*s,'ffd66b');
    m.box(x+sign*1.47*s,y+.97*s,z-1.34*s,.15*s,2.25*s,.15*s,'9b6244');
    const a=[x+sign*1.96*s,y+1.93*s,z-1.68*s],b=[x,y+3.51*s,z-1.68*s],c=[x,y+3.51*s,z+1.68*s],d=[a[0],a[1],c[2]];
    m.tri(a,b,c,roof,sign>0?.83:1);m.tri(a,d,c,roof,sign>0?.83:1);
    m.beam(a,b,.12*s,'733f43');m.tri(a,b,[x,a[1],a[2]],'fbe7b2',.95);
  }
  m.box(x,y+.8*s,z-1.34*s,.86*s,1.65*s,.13*s,'90493c');
  m.box(x+.96*s,y+3*s,z+.51*s,.48*s,1.6*s,.48*s,'a96657');
}
function tower(m,x,z,s,y=ground(x,z)){
  for(let i=0;i<4;i++)m.tube(x,y+(i*2.3-.6)*s,z,(2.3-i*.24)*s,2.35*s,(2.06-i*.24)*s,i%2?'f25744':'fff4d5',12);
  for(const h of [8.6,11.3])m.tube(x,y+h*s,z,2.13*s,.34*s,2.13*s,'2e4765',12);
  m.tube(x,y+8.9*s,z,1.45*s,2.4*s,1.45*s,'ffe365');
  for(let i=0;i<8;i++)m.tube(x+1.46*s*sin(i*PI/4),y+8.9*s,z+1.46*s*cos(i*PI/4),.088*s,2.4*s,.088*s,'3d4259',5);
  m.tube(x,y+11.6*s,z,2.28*s,2.42*s,.1*s,'ec493f',12);
  m.tube(x,y+14*s,z,.06*s,1.7*s,.06*s,'563c42');
  m.tri([x,y+15.7*s,z],[x+2.2*s,y+15.1*s,z],[x,y+14.6*s,z],'ffba32',1);
}


function landscape(scene,i,compact,rand){
  const [x,z,r,h]=islands[i],m=batch(scene,'island-'+i);
  const N=compact?30:42,K=compact?8:12;
  const ice=i===4,grass=ice?['e4faff','cfedf8','f5ffff']:i===3?['bddd64','c9e661','afdc5c']:['93d952','98db56','a0df5d'];
  let last;
  for(let k=0;k<=K;k++){
    const row=Array.from({length:N},(_,j)=>{
      const a=j*tau/N,d=rim(i,a)*k/K*.99999;
      const X=x+d*cos(a),Z=z+d*sin(a);
      return [X,ground(X,Z),Z];
    });
    if(last)for(let j=0;j<N;j++){
      const n=(j+1)%N,c=grass[Math.floor(rand()*3)];
      m.tri(last[j],row[n],row[j],c);m.tri(last[j],last[n],row[n],c);
    }
    last=row;
  }
  for(const [w,depth,col] of [[1,-.8,ice?'abdaeb':'66b85a'],[.99,-1.45,'d8a56a'],[.95,-3.6,'97715e'],[.8,-6.8,'635875'],[.47,-10,'424260'],[.03,-13,'34374f']]){
    const row=last.map(([X,Y,Z],j)=>{
      const a=j*tau/N,d=rim(i,a)*w;
      return [x+d*cos(a),depth>=-1.45?Y+depth:h+depth-.06*r-rand()*1.8,z+d*sin(a)];
    });
    m.strip(row,last,col);last=row;
  }
  const details=batch(scene,'flowers-'+i);
  for(let j=0;j<(compact?85:150);j++){
    const a=rand()*tau,d=Math.sqrt(rand())*r*.93,X=x+d*sin(a),Z=z+d*cos(a),Y=ground(X,Z);
    if(!Y||Math.abs(X-x)<2.7||i===1&&Math.abs(X-x)<4.5&&Z<z)continue;
    if(j<(compact?19:31)&&d>r*.46){
      if(i===0&&Math.abs(X)<6||i===1&&Z<z&&Math.abs(X-x)<9||i===2&&Z>z-7||journey.some(p=>hypot(X-p.x,Z-p.z)<4))continue;
      tree(m,X,Z,.59+rand()*1.22,ice?'ice':i===3||j%9===1?'pink':j%2?'teal':'lime');
      m.blob(X,Y+.02,Z,.93,.12,.95,ice?'a4d5dc':'69ae51',6,2);
    }else if(j%7===0){
      const size=.28+rand()*.83;
      m.blob(X,Y,Z,size,size*.8,size*.8,'84849a',6,3);
    }else if(!ice){
      for(let f=0;f<3;f++){
        const X1=X+f*.23,Z1=Z+rand()*.42,Y1=ground(X1,Z1);
        details.tri([X1-.11,Y1-.05,Z1],[X1+.11,Y1-.05,Z1],[X1+.08,Y1+.38,Z1],'469449',1);
        if(j%2) details.blob(X1,Y1+.34,Z1,.135,.13,.14,['fff6d8','ffab32','ff746a'][j%3],5,2,1.08);
      }
    }
  }
  if(i===0||i===2){
    for(let j=-10;j<=11;j++){
      const X=x+1.35*sin(.26*j),Z=z+j;
      m.blob(X,ground(X,Z)+.04,Z,.94,.13,.73,'efd492',7,2,1);
    }
  }
  if(i===1){
    tower(m,x,z+9,1.08);
    for(const sign of [-1,1]){
      const X=x+sign*7;
      for(let j=0;j<5;j++)m.blob(X+sign*j,ground(X+sign*j,z-9),z-9,1.92,1.4+rand()*2,2,'807798');
    }
    // A continuous stream drapes down the cliff into a foaming pool.
    for(let j=0;j<8;j++){
      const X=x-3.2+j*.8,col=['53deed','87edf1','32c8ec','adfaff'][j%4];
      let p,q;
      for(let k=0;k<=19;k++){
        const Z=z-2-k;
        const a=[X,ground(X,Z)+.45,Z],b=[X+.8,ground(X+.8,Z)+.45,Z];
        if(p){m.tri(p,q,a,col,1);m.tri(a,b,q,col,1);}
        p=a;q=b;
      }
      const u=[X,p[1]-.08,31],v=[X+.8,q[1]-.08,31];
      m.tri(p,q,u,col,1);m.tri(u,v,q,col,1);
      const a=[X,.3,28],b=[X+.81,.3,28];
      m.tri(u,v,a,col,1);m.tri(a,b,v,col,1);
      m.blob(X,.4,a[2],1.53,.85+rand(),1.7,'ebffff',6,4,1);
    }
  }
  if(i===2){
    m.tube(x-3,ground(x-3,z+11)-1,z+11,2.7,9,1.67,'ffe7bb',10);
    m.tube(x-3,ground(x-3,z+11)+8,z+11,2.65,3,0,'da483d',10);
  }
  if(i===3)tree(m,x+4,z+3,2.85,'pink');
  if(i===4)for(let j=0;j<9;j++){
    const X=x+rand()*22-11;
    m.tube(X,h-2,z+9,3+rand()*3,7+rand()*10,0,j%2?'85c5ef':'dbfaff',5);
  }
  if(i===5||i===6){
    for(let j=0;j<=12;j++){
      const a=j*PI/12;
      m.blob(x+cos(a)*7,h+sin(a)*10,z+2,2.6,2.45,2.8,j%2?'86768e':'a09098',6,3);
    }
    tree(m,x-2,z+2,1.5,'pink');
    for(let j=0;j<6;j++)m.blob(x+3*cos(j),h+9+sin(j),z+2,1.7,1.4,1.8,'73bd50');
  }
  for(const b of buildings)if(hypot(b[0]-x,b[1]-z)<r)home(m,...b);
  const root=m.finish();root.freezeWorldMatrix();
  const near=details.finish();near.freezeWorldMatrix();
  return near;
}

export function paintWorld(scene,camera,compact){
  B=globalThis.BABYLON;
  const paint=new B.StandardMaterial('paint',scene);
  paint.disableLighting=true;paint.emissiveColor=B.Color3.White();paint.backFaceCulling=false;paint.freeze();
  let seed=812;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  scene.fogMode=B.Scene.FOGMODE_LINEAR;
  scene.fogStart=38;scene.fogEnd=165;scene.fogColor=rgb('ffebce');scene.clearColor=new B.Color4(.59,.86,1,1);
  const sky=B.MeshBuilder.CreateSphere('sky',{diameter:480,segments:16,sideOrientation:B.Mesh.BACKSIDE},scene);
  const skyColors=[];
  for(let i=1,pos=sky.getVerticesData('position');i<pos.length;i+=3){
    const c=B.Color3.Lerp(rgb('ffe5ba'),rgb('62c9ff'),Math.min(1,Math.max(0,(pos[i]+12)/118)));
    skyColors.push(c.r,c.g,c.b,1);
  }
  sky.setVerticesData('color',skyColors);sky.material=paint;sky.applyFog=false;sky.infiniteDistance=true;
  const sea=batch(scene,'sea');
  sea.box(0,-.6,45,460,1,460,'40cdd5');
  for(let j=0;j<(compact?340:760);j++){
    const x=rand()*215-108,z=rand()*210-70;
    sea.tri([x,0,z],[x+.7+rand()*2,0,z],[x+.8,0,z+.19],'a8f3ee',1);
  }
  for(let j=0;j<32;j++){
    const a=j*2.4,r=89+rand()*35,x=r*cos(a),z=50+r*sin(a),h=19+rand()*42;
    sea.tube(x,-1,z,8+rand()*9,h,2,'558fab',6);
    sea.tube(x,h-2,z,3,3,0,'d6f1ee',6);
  }
  sea.finish().freezeWorldMatrix();
  const clouds=batch(scene,'clouds');
  for(let j=0;j<42;j++){
    const X=rand()*200-100,Y=37+rand()*23,Z=rand()*200-60;
    for(let i=0;i<4;i++)clouds.blob(X+i*3,Y,Z,5,1.5+rand()*3,3.8,'fff7e6',6,4,.99);
  }
  const cloud=clouds.finish();
  const details=islands.map((_,i)=>landscape(scene,i,compact,rand));
  const blades=batch(scene,'mill');
  for(let i=0;i<4;i++){
    const a=i*PI/2,b=[6*sin(a),6*cos(a),0];
    blades.beam([0,0,0],b,.17,'834736');
    blades.tri([1.3*sin(a),1.3*cos(a),0],b,[b[0]+1.6*cos(a),b[1]-1.6*sin(a),0],'ffefce',1);
  }
  blades.blob(0,0,0,.52,.52,.52,'814236');
  const mill=blades.finish();mill.position.set(-37,ground(-37,40)+6.4,37.65);
  const falls=batch(scene,'spray');
  for(let i=0;i<32;i++)falls.blob(rand()*6-3,rand()*17,rand()*1.25,.09,.43,.09,'edffff',4,2,1);
  const mist=falls.finish();
  const rings=journey.filter(p=>p.ring).map(p=>{
    const mesh=B.MeshBuilder.CreateTorus('gate',{diameter:7,thickness:.31,tessellation:40},scene);
    const mat=new B.StandardMaterial('gold',scene);mat.emissiveColor=rgb('ffc33d');mat.disableLighting=true;
    mesh.material=mat;mesh.position.set(p.x,p.y,p.z);mesh.rotation.set(PI/2,-1.02,0);
    return mesh;
  });
  const gems=journey.slice(5,7).map((p,i)=>{
    const g=batch(scene,'prism');g.blob(0,0,0,.82,1.6,.82,i?'378fff':'ffae0a',6,2);
    const gem=g.finish();gem.position.set(p.x,p.y+2,p.z);return gem;
  });
  const owls=[journey[0],journey[4]].map((p,i)=>{
    const owl=batch(scene,'owl');
    owl.blob(0,0,0,.81,.94,.7,i?'b04c33':'733b66');
    owl.blob(0,-.2,-.37,.64,.65,.45,'ffdda0');
    for(const s of [-1,1]){
      owl.tube(s*.45,.45,0,.32,.78,0,'773555',5);
      owl.blob(s*.35,.27,-.54,.39,.39,.26,'fff5ca');
      owl.blob(s*.35,.27,-.77,.18,.21,.08,'24213e');
      owl.blob(s*.35+.05,.34,-.846,.06,.062,.025,'ffffff');
    }
    owl.blob(0,.01,-.84,.13,.18,.18,'ffa600',5,2);
    const mesh=owl.finish();mesh.position.set(p.x,p.y+1.25,p.z);return mesh;
  });
  const light=batch(scene,'beacon');
  light.blob(0,0,0,2.34,2,2.34,'fff895',10,5,1.3);
  const lamp=light.finish();lamp.position.set(3,ground(3,64)+10.8,64);
  const baby=dragon(scene,true),p=journey[8];
  baby.root.position.set(p.x,p.y+1,p.z);
  const marker=batch(scene,'marker');
  marker.blob(0,0,0,.6,1,.6,'ffbe1d',4,2,1.15);
  const tip=marker.finish();
  const shade=B.MeshBuilder.CreateDisc('shadow',{radius:1.04,tessellation:16},scene);
  shade.rotation.x=PI/2;
  const shadow=new B.StandardMaterial('shade',scene);shadow.disableLighting=true;shadow.emissiveColor=rgb('274151');shadow.alpha=.29;shadow.backFaceCulling=false;shade.material=shadow;
  return (s,t,dt)=>{
    const next=journey[s.stage];
    tip.setEnabled(!!next&&!next.ring);
    if(next)tip.position.set(next.x,next.y+4.4+.28*sin(3*t),next.z);
    tip.rotation.y=t*1.6;
    lamp.setEnabled(s.stage>=8);
    owls.forEach((o,i)=>{o.rotation.y=Math.atan2(o.position.x-s.x,o.position.z-s.z);o.position.y=journey[i*4].y+1.36+.14*sin(t*3);});
    cloud.position.x=sin(t*.033)*8;
    mill.rotation.z=t*.55;
    mist.position.set(3,3-2*((t*3)%1),27.9);
    mist.rotation.x=.14;
    rings.forEach((r,i)=>r.setEnabled(s.stage<=i+1));
    gems.forEach((g,i)=>{g.setEnabled(s.stage<=i+5);g.rotation.y=t*2;});
    const y=ground(s.x,s.z);
    shade.position.set(s.x,y+.18,s.z);
    shade.setEnabled(s.y-y<7&&y>0);
    baby.pose(t,true);
    if(s.stage>=9){
      const target=new B.Vector3(s.x+2.6*cos(s.yaw),s.y+1.5+.4*sin(t*3),s.z-2.6*sin(s.yaw));
      B.Vector3.LerpToRef(baby.root.position,target,1-Math.exp(-dt*3),baby.root.position);
      baby.root.rotation.y=s.yaw;
    }else baby.root.rotation.y=PI;
    details.forEach((d,i)=>d.setEnabled(hypot(s.x-islands[i][0],s.z-islands[i][1])<(compact?36:68)));
  };
}

export function grove(scene,x,y,z,ice,compact){
  const m=batch(scene,'orchard');
  tree(m,x,z,1.1,ice?'ice':'teal',y);
  tree(m,x-1.3,z-1,.73,ice?'ice':'pink',y);
  tree(m,x+1.3,z+.86,.81,ice?'ice':'lime',y);
  for(let i=0;i<(compact?6:14);i++){
    const a=2.4*i;
    m.blob(x+1.7*cos(a),y+.08,z+1.7*sin(a),.21,.2,.24,ice?'f4ffff':i%2?'ffae38':'fffaaa',5,2);
  }
  return m.finish();
}

export function panorama(scene,game,compact){
  const world=game.world||{};
  const style=world.biome&&world.biome!=='native'?world.biome:game.theme;
  const ice=style==='snow',hot=style==='volcano',sand=style==='desert',space=style==='space';
  const town=style==='city'||game.template==='race';
  const night=world.time==='night'||space;
  let seed=world.seed||783;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const m=batch(scene,'painted-horizon');
  const cap=ice?'e0f9ff':hot?'fc7652':sand?'f8cd7d':space?'9088dc':style==='candy'?'ffabc8':'a6d974';
  const stone=ice?'75abcd':hot?'764964':sand?'d99765':space?'554988':'64979c';
  // Keep the decorative layer behind playable routes but inside the sky sphere.
  const radius=scene.getMeshByName('sky').scaling.x*75;
  const count=compact?18:28;
  for(let i=0;i<count;i++){
    const a=tau*(i+rand()*.45)/count,d=radius*(.72+rand()*.08);
    const x=d*sin(a),z=d*cos(a),r=4+rand()*6;
    const top=(world.terrain==='peaks'?13:7)*rand()-(game.template==='flight'?6:1);
    if(town){
      m.box(x,top/2-9,z,r,top+18,r,i%2?'66759c':'779abb');
      m.box(x,top,z,r+1,.65,r+1,'b7d7e3');
      for(let j=0;j<4;j++)m.box(x,top-2-j*2,z,r+.1,.44,r+.1,night?'ffcc78':'a0daee');
    }else if(space){
      m.blob(x,top-3,z,r*.57,r*.45,r*.63,stone,6,3);
      m.tube(x,top,z,1.9,4,0,cap,5);
    }else{
      const floating=game.template==='islands'||game.hero==='dragon'||style==='candy'||style==='ocean'&&i%5===1;
      const base=floating?top-6:-30;
      m.tube(x,base,z,floating?1:r*1.35,top-base,r*.76,stone,8);
      m.tube(x,top,z,r*.78,1.5,hot?r*.46:r*.71,cap,8);
      if(!hot&&!sand){
        if(i%6===0&&world.landmark!=='none')tower(m,x,z,.56,top+1.5);
        else if(i%4===0)home(m,x,z,1.24,ice?'6982ae':'e56952',top+1.5);
        else for(let j=0;j<3;j++)tree(m,x+(j-1)*r*.39,z,1+rand(),ice?'ice':style==='candy'?'pink':'teal',top+1.45);
        if(floating&&i%2){
          const k=1-r*.68/d,X=x*k,Z=z*k;
          m.beam([X,top+1.51,Z],[X,-22,Z],.96,'77e5f3');
        }
      }
    }
    if(!space&&i%3===0)for(let j=0;j<3;j++)m.blob(x+j*3,top+9,z,5,1.7+rand()*2,4,night?'867ba5':'fff4de',6,3);
  }
  const mesh=m.finish();mesh.infiniteDistance=true;
  mesh.applyFog=false;
  mesh.material.emissiveColor=rgb(night?'8076ae':world.time==='dusk'?'ffc1a8':'ffffff');
}
