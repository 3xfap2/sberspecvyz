// Coordinates are relative to midfield. The same simulation runs on the server and in Babylon.
const clamp=(v,limit)=>Math.max(-limit,Math.min(limit,v));
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const clock=t=>Math.floor(t/60)+':'+String(t%60).padStart(2,'0');
export function football(difficulty,seed){
  const level=['easy','normal','hard'].indexOf(difficulty);
  const state={x:0,z:-1.8,y:0,t:0,dx:0,dz:0,action:0,dt:0};
  const objects=new Map();
  function add(id,model,x,z,size,team){
    const o={id,model,x,z,y:0,size,team,visible:true,angle:team===-1?Math.PI:0};
    objects.set(id,o);return o;
  }
  const ball=add('m0_ball','ball',0,0,.92,0);
  add('m0_net','goal',0,16,6.6,-1);
  add('home','goal',0,-16,6.6,1);
  const mate=add('wing','buddy',-6,-3,1.8,1);
  const striker=add('striker','buddy',2,6,1.8,-1);
  const defender=add('defender','buddy',-5,10,1.8,-1);
  const keepers=[add('blue','buddy',0,-14,2,1),add('red','buddy',0,14,2,-1)];
  const game={state,objects,radius:24,assets:new Set(),focus:ball,inReach:null,score:0,ended:'',
    match:true,hint:'Веди мяч к красным воротам',blue:0,red:0};
  let elapsed=0,half=1,delay=0,vx=0,vz=0,cool=0,shot=0,notice='',started=false;
  const lane=seed%2?-1:1;
  function reset(redServe){
    state.x=0;state.z=redServe?-6:-1.8;
    ball.x=ball.z=vx=vz=shot=0;
    mate.x=-6*lane;mate.z=-3;striker.x=redServe?0:2*lane;striker.z=redServe ? .65 : 6;defender.x=-5*lane;defender.z=10;
    if(redServe){
      ball.x=((game.blue+game.red)%2?1:-1)*lane*4.5;
      striker.x=ball.x;
    }
    cool=redServe?0:.18;
  }
  function move(o,x,z,speed,dt){
    const dx=x-o.x,dz=z-o.z,k=Math.min(1,speed*dt/Math.max(.001,Math.hypot(dx,dz)));
    o.x+=dx*k;o.z+=dz*k;
    o.angle=Math.atan2(ball.x-o.x,ball.z-o.z);
  }
  function kick(x,z,speed,side){
    const dx=x-ball.x,dz=z-ball.z,k=speed/Math.max(.01,Math.hypot(dx,dz));
    vx=dx*k;vz=dz*k;shot=side;cool=.24;
  }
  function score(){
    const blue=ball.z>0;
    if(blue)game.blue++;else game.red++;
    game.score=game.blue;
    notice=blue?'Гол синих!':'Красные забили!';
    delay=2;reset(blue);
  }
  game.step=(dx,dz,action,dt)=>{
    if(game.ended)return;
    Object.assign(state,{dx,dz,dt,action:Number(action),t:state.t+dt});
    if(!started&&!(dx||dz||action))return;
    started=true;
    if(delay>0){delay-=dt;game.hint=notice;return;}
    elapsed+=dt;
    if(elapsed>=60-1e-8){
      elapsed=Math.max(60,elapsed);
      if(half===1){reset(true);half=2;elapsed=0;delay=2;notice='Перерыв! Начинается второй тайм';game.hint=notice;return;}
      if(game.blue===game.red&&elapsed>=90){game.ended='draw';game.hint='Ничья! Сыграем ещё?';return;}
      if(game.blue!==game.red){
        game.ended=game.blue>game.red?'win':'lose';
        game.hint=game.ended==='win'?'Финальный свисток! Победа!':'Матч окончен. Сыграем ещё?';
        return;
      }
    }
    const speed=6.65*dt/Math.max(1,Math.hypot(dx,dz));
    state.x=clamp(state.x+speed*dx,10.6);state.z=clamp(state.z+speed*dz,15.6);
    cool-=dt;
    const free=Math.hypot(vx,vz)<7;
    const chase=distance(striker,ball)<distance(defender,ball)||ball.z<1?striker:defender;
    for(const bot of [striker,defender]){
      if(bot===chase)move(bot,ball.x,ball.z,3.38+level*.33,dt);
      else move(bot,clamp(-ball.x*.58,8),Math.min(12,ball.z+6),3.6,dt);
    }
    if(free&&distance(state,ball)>5&&ball.z<6)move(mate,ball.x,ball.z,4.35,dt);
    else move(mate,ball.x>0?-6:6,clamp(ball.z+4,12),4,dt);
    for(const keeper of keepers){
      const rally=shot===-keeper.team&&Math.abs(vz)>1;
      const offset=rally?ball.x+vx*(keeper.z-ball.z)/vz:Math.sin(elapsed*1.83+seed%9)*1.95;
      move(keeper,clamp((rally?0:ball.x*.42)+offset,2.85),-keeper.team*14,keeper.team===1?3.85-level*.15:3.05+level*.22,dt);
      if(distance(keeper,ball)<1.17&&cool<=0&&shot!==keeper.team){
        kick(-keeper.x*2,0,14,keeper.team);
      }
    }
    const close=distance(state,ball)<1.95;
    game.inReach=close?ball:null;
    if(close&&action&&cool<=0&&(free||shot!==1)){
      const aim=Math.abs(dx)>.15?Math.sign(dx):keepers[1].x>0?-1:1;
      if(dz<-.5)kick(mate.x,mate.z,14,1);
      else kick(aim*2.7,16,ball.z<3?9:17,1);
    }else if(cool<=0&&distance(chase,ball)<1.12&&(free||shot===1)){
      const aim=2.85*Math.sin(seed%13+elapsed*1.7);
      if(ball.z>-4)kick(clamp(ball.x*.65+aim*.65,8),ball.z-6,5,-1);
      else kick(aim,-16,14+level,-1);
    }else if(close&&free&&cool<=0&&(dx||dz)){
      const d=Math.hypot(dx,dz);
      ball.x=clamp(state.x+dx/d,10.75);ball.z=clamp(state.z+dz/d,15.2);vx=vz=shot=0;
    }else if(cool<=0&&distance(mate,ball)<1.25&&(free||shot===-1)){
      if(mate.z>6)kick(keepers[1].x>0?-2.4:2.4,16,18,1);
      else kick(state.x,state.z,11,1);
    }
    ball.x+=vx*dt;ball.z+=vz*dt;
    const drag=Math.exp(-.59*dt);
    vx*=drag;vz*=drag;
    if(Math.abs(ball.x)>10.8){ball.x=clamp(ball.x,10.8);vx*=-.75;}
    if(Math.abs(ball.z)>=16){
      if(shot&&Math.abs(ball.x)<3.15)score();
      else{ball.z=clamp(ball.z,15.85);vz*=-.78;}
    }
    game.hint=delay>0?notice:close?ball.z<3?'Веди мяч к красным воротам':'Удар по воротам · Назад + удар — пас':shot===-1?'Защищай синие ворота!':'Догони мяч и пробей по воротам';
    if(!delay&&half===2&&elapsed>=60)game.hint='До решающего гола!';
  };
  Object.defineProperty(game,'board',{get:()=> 'Синие '+game.blue+' : '+game.red+' Красные · '+(half===2&&elapsed>=60&&game.blue===game.red?'Доп. время · '+clock(Math.max(0,Math.ceil(90-elapsed))):half+' тайм · '+clock(Math.max(0,Math.ceil(60-elapsed))))});
  return game;
}
