export const islands=[
  [0,-5,18,18], [3,55,22,25], [-34,29,20,16], [40,31,16,19],
  [45,86,24,31], [-37,86,20,23], [12,119,15,34],
  [-66,53,9,24], [72,53,11,14], [-21,-38,12,24], [44,-19,9,21]
];
const {hypot,cos,sin,PI}=Math;
export const clamp=(n,a,b)=>Math.max(a,Math.min(n,b));
export function rim(i,a){
  return islands[i][2]*(1+.055*sin(a*5+i)+.035*cos(7*a-2*i)+.055*cos(3*a));
}
export function ground(x,z){
  for(let i=0;i<islands.length;i++){
    const [cx,cz,r,h]=islands[i],u=(x-cx)/r,v=(z-cz)/r,d=hypot(u,v);
    if(d>1.16||d*r>rim(i,Math.atan2(v,u)))continue;
    return h+1.3*sin(3*u+i)*sin(2*v)+.55*cos(4*v+u)+
      (i===1?6:3)*Math.exp(-5*(u*u+(v-.41)**2))-1.55*d*d;
  }
  return 0;
}
const point=(x,z,title,button,speech,dy=0)=>({x,z,y:ground(x,z)+dy,title,button,speech});
export const journey=[
  point(4,8,'Поговори с совой на краю луга','Поговорить','Сова Ива · Ветер унёс малыша за водопад. В деревне знают дорогу. Лети через золотые кольца!'),
  ...[[-8,15,22],[-17,20,24],[-25,25,22]].map(([x,z,y],i)=>({x,z,y,ring:true,title:'Пролети сквозь кольцо '+(i+1)+' из 3'})),
  point(-34,29,'Найди мастера у мельницы','Поговорить','Мастер · Маяк погас. Добудь каплю света у розового дерева и осколок в ледяной роще.'),
  point(41,32,'Возьми каплю у розового дерева','Взять каплю','Капля света теперь у тебя. Найди синий кристалл на снежном острове.'),
  point(44,81,'Найди кристалл в ледяной роще','Взять кристалл','Соедини кристалл и каплю у подножия маяка.'),
  point(3,60,'Зажги маяк над водопадом','Зажечь маяк','Луч осветил старую арку на западе! За ней прячется малыш.'),
  point(-37,83,'Позови малыша у каменной арки','Позвать','Малыш · Я боялся лететь один. Покажи мне дорогу домой!'),
  point(0,3,'Верни малыша на родной луг','Завершить','Вы дома! Маяк снова горит, а малыш летит за тобой. Теперь можно исследовать острова.')
];
export function newFlight(){
  return {x:0,z:0,y:ground(0,0),yaw:0,vx:0,vz:0,vy:0,stage:0,landed:true,speech:'',time:0};
}
export function distance(s,p){
  return hypot(s.x-p.x,s.z-p.z,s.y+1-p.y);
}
export function advance(s,flight=false){
  const p=journey[s.stage];
  if(!p||!!p.ring!==flight||distance(s,p)>(p.ring?3.5:5))return false;
  s.stage++;
  s.speech=p.speech||'';
  s.time=p.speech?7:0;
  return true;
}
export const buildings=[
  [-4,56,1.05,'ef6450'],[10,56,1.05,'3977ad'],
  [-44,26,1.12,'3d76b0'],[-27,33,1.12,'ec5245'],[-22,26,1.12,'ec5245'],[-40,36,1.12,'3d76b0']
];
const walls=[...buildings.map(([x,z,k])=>[x,z,2*k,3.6*k]),[3,64,3,16],[-37,40,3,11]];
export function fly(s,input,dt){
  s.time=Math.max(0,s.time-dt);
  s.yaw+=input.turn*dt*1.65;
  const speed=s.landed&&!input.up?8:15;
  const blend=1-Math.exp(-dt*5);
  s.vx+=(sin(s.yaw)*input.forward*speed-s.vx)*blend;
  s.vz+=(cos(s.yaw)*input.forward*speed-s.vz)*blend;
  s.vy+=((input.up?10:input.down?-11:0)-s.vy)*blend;
  const x=s.x+s.vx*dt,z=s.z+s.vz*dt;
  const y=ground(x,z);
  if(y<=s.y+1&&!walls.some(([cx,cz,r,h])=>hypot(x-cx,z-cz)<r&&s.y<ground(cx,cz)+h)){
    s.x=x;s.z=z;
    s.blocked=false;
  }else{s.vx=s.vz=0;s.blocked=true;}
  let floor=Math.max(2,ground(s.x,s.z));
  for(const [cx,cz,r,h] of walls)if(hypot(s.x-cx,s.z-cz)<r)floor=ground(cx,cz)+h;
  const walking=s.landed&&!input.up&&s.y-floor<1;
  const next=walking?floor:clamp(s.y+s.vy*dt,floor,57);
  s.landed=next===floor&&floor>2;
  s.y=next;
  if(next===floor||next===57)s.vy=0;
  if(journey[s.stage]?.ring)advance(s,true);
}
