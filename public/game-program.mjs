// Interpreter for a bounded JavaScript subset. No native execution of model code.
import { parse } from './vendor/acorn.mjs';
import { scenery } from './scenery.mjs';

const fail = reason => { throw new Error(reason); };
const ops = new Map([
  ['+', (a,b)=>a+b], ['-', (a,b)=>a-b], ['*',(a,b)=>a*b], ['/',(a,b)=>a/b], ['%',(a,b)=>a%b],
  ['<',(a,b)=>a<b], ['>',(a,b)=>a>b], ['>=',(a,b)=>a>=b], ['<=',(a,b)=>a<=b],
  ['===',(a,b)=>a===b], ['!==',(a,b)=>a!==b], ['==',(a,b)=>a===b], ['!=',(a,b)=>a!==b],
]);
function number(value) {
  if(typeof value==='boolean') return Number(value);
  if(!Number.isFinite(value)||Math.abs(value)>1e8) fail('Ожидалось конечное число');
  return value;
}
function range(n,min,max){
  if(number(n)>=min && n<=max)return n;
  throw Object.assign(new RangeError('Число вне границ '+min+'..'+max),{min,max});
}

export const primitives=['ball','box','star','coin','ring','crystal','pizza','egg','goal','lava','tree','cloud','pad','battery','beam','water','shell','key','lamp','chick','pup','buddy','rock','aquarium','traffic','robot'];

const padTimes=new WeakMap();
export const padProgress=pad=>padTimes.get(pad)||0;
const attached=new WeakSet();
// Scripted deliveries follow the hero at a positive height. Vehicles
// and props placed at their destination must remain rendered.
export function isCarried(o){
  return attached.has(o)&&o.y>0&&o.id!=='vehicle'&&!/^m[012]_taxi$/.test(o.id);
}

export function createProgram(code, allowedText = () => true) {
  if(typeof code!=='string'||!code.length||code.length>9000||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\x60\\]/u.test(code)) fail('Формат кода');
  // Upgrade only the old timed maze rules at load time, without rewriting saved games.
  if(code.includes('route_')&&code.includes('maze')){
    code=code.replace(/lift\("(m[012]_)door([012])",3\*\(1-floor\(t\/5\)%2\)\);/g,'')
      .replace(/near\("(m[012]_step[012])",1\.5\)&&floor\(t\/5\)%2==0/g,'heldPad("$1")');
  }
  const ast=parse(code,{ecmaVersion:2020,onComment:()=>fail('Пиши без комментариев')});
  const vars=new Map(), objects=new Map(), assets=new Set();
  const state={x:0,z:0,y:0,t:0,dt:0,action:0,dx:0,dz:0};
  const game={state,objects,assets,radius:18,hint:'',score:0,ended:'',focus:null};
  const clamp=n=>Math.max(-game.radius,Math.min(game.radius,number(n)));
  const object=id=>objects.get(id) || fail('Нет объекта '+id);
  const text=s=>typeof s==='string' && s.trim() && s.length<=90 && allowedText(s,90) ? s : fail('Текст подсказки');
  let setup=true,velocity=0,budget=1300;
  const impulses=new Map();
  const lanes=new Map();
  const spans=[];
  const solids=new Set();
  let held=null,seconds=0,checked=false;
  const mazeRows=[];
  let forwardX=0,forwardZ=1;
  const calls=new Map(Object.entries({
    flight(){if(!setup)fail('Полёт включается в setup');game.flight=true;},
    arena(r) {
      if(!setup||objects.size)fail('Задай размер до первого spawn');
      game.radius=range(r,18,60);
    },
    resize(id,scale){object(id).scale=range(scale,.08,3);},
    seek(id,x,z,speed){
      const o=object(id),dx=number(x)-o.x,dz=number(z)-o.z;
      const k=Math.min(1,range(speed,0,20)*state.dt/Math.max(.001,Math.hypot(dx,dz)));
      o.x=clamp(o.x+k*dx);o.z=clamp(o.z+k*dz);
      if(dx||dz)o.angle=Math.atan2(dx,dz);
    },
    escort(id,side){
      const o=object(id);
      if(!o.visible)return;
      const offset=range(side,-2,2);
      const x=state.x-1.25*forwardX+offset*forwardZ;
      const z=state.z-1.25*forwardZ-offset*forwardX;
      const d=Math.hypot(x-o.x,z-o.z);
      if(d>.12)calls.get('seek')(id,x,z,Math.min(9,2+d*4));
      else if(!state.dx&&!state.dz)o.angle=Math.atan2(state.x-o.x,state.z-o.z);
    },
    span(a,b,c){
      if(!setup||spans.length>=3)fail('До трёх мостов в setup');
      spans.push([object(a),object(b),object(c)]);
    },
    follow(id,gap,speed){
      const o=object(id);
      const distance=Math.hypot(state.x-o.x,state.z-o.z);
      const delta=distance-range(gap,.4,10);
      if(o.visible&&delta>0&&state.dt)calls.get('seek')(id,state.x,state.z,Math.min(range(speed,0,12),delta/state.dt));
    },
    patrol(id,ax,az,bx,bz,speed){
      const o=object(id);
      if(!o.visible)return;
      const back=lanes.get(id);
      const x=back?ax:bx,z=back?az:bz;
      calls.get('seek')(id,x,z,speed);
      if(Math.hypot(o.x-x,o.z-z)<.05)lanes.set(id,!back);
    },
    guard(id,x,z,r,speed){
      const o=object(id);
      if(!o.visible)return;
      const chase=Math.hypot(state.x-number(x),state.z-number(z))<=range(r,1,30);
      calls.get('seek')(id,chase?state.x:x,chase?state.z:z,speed);
    },
    kick(id,x,z,speed){
      const o=object(id),dx=number(x)-o.x,dz=number(z)-o.z;
      const k=range(speed,1,20)/Math.max(.01,Math.hypot(dx,dz));
      if(o.visible&&state.action&&Math.hypot(o.x-state.x,o.z-state.z)<=2.5)impulses.set(id,{vx:dx*k,vz:dz*k});
    },
    touch(a,b,r){
      const p=object(a),q=object(b);
      return p.visible && q.visible && Math.hypot(p.x-q.x,p.z-q.z)<=range(r,.1,8);
    },
    spawn(id,model,x,z,size) {
      if(!setup||objects.size>=80||objects.has(id)||typeof id!=='string'||!/^[a-z][a-z0-9_]{0,23}$/.test(id)) fail('До 80 уникальных объектов в setup');
      if(typeof model!=='string'||(!Object.hasOwn(scenery,model)&&!primitives.includes(model)))fail('Нет модели '+model);
      if(!primitives.includes(model)) assets.add(model);
      if(assets.size>20)fail('Не более 20 разных моделей');
      objects.set(id,{id,model,x:range(x,-game.radius,game.radius),z:range(z,-game.radius,game.radius),size:range(size,.3,7),y:0,visible:true,angle:0});
    },
    solid(id,r){
      const o=object(id);
      o.radius=range(r,0,4);
      if(r)solids.add(o);else solids.delete(o);
    },
    heldPad(id){
      const o=object(id);
      if(o.model!=='pad'||!o.visible||game.focus!==o||state.y>0||state.dx||state.dz||
          Math.max(Math.abs(state.x-o.x),Math.abs(state.z-o.z))>o.size/2)return false;
      if(held!==o){held=o;seconds=0;}
      if(!checked)seconds+=state.dt;
      padTimes.set(o,Math.min(1,seconds));
      checked=true;
      game.inReach=o;
      return seconds>=1-1e-9;
    },
    near(id,r){
      const o=object(id);
      const close=o.visible && Math.hypot(state.x-o.x,state.z-o.z)<=range(r,.1,8);
      if(close && o===game.focus)game.inReach=o;
      return close;
    },
    visible(id){return object(id).visible;},
    ox(id){return object(id).x;}, oz(id){return object(id).z;},
    move(id,x,z){
      const o=object(id);
      Object.assign(o,{x:clamp(x),z:clamp(z)});
      attached.delete(o);
    },
    lift(id,h){object(id).y=range(h,-1,12);}, turn(id,a){object(id).angle=number(a);},
    hide(id){const o=object(id);o.visible=false;attached.delete(o);}, show(id){object(id).visible=true;},
    focus(id){game.focus=object(id);},
    hint(s){game.hint=text(s);}, score(n){game.score=Math.round(number(n));},
    teleport(x,z){state.x=clamp(x);state.z=clamp(z);},
    jump(v){if(state.y===0) velocity=range(v,1,14);},
    win(s){if(!setup && !game.ended){game.hint=text(s);game.ended='win';}},
    lose(s){if(!setup && !game.ended){game.hint=text(s);game.ended='lose';}},
    sin(a){return Math.sin(number(a));}, cos(a){return Math.cos(number(a));},
    abs(a){return Math.abs(number(a));},floor(a){return Math.floor(number(a));},
    min(a,b){return Math.min(number(a),number(b));},max(a,b){return Math.max(number(a),number(b));},
  }));
  function compile(n,depth=0){
    if(!n || --budget<0 || depth>24)fail('Слишком сложная программа');
    const sub=v=>compile(v,depth+1);
    switch(n.type){
      case 'BlockStatement': {
        const run=n.body.map(sub);
        return ()=>{for(const f of run){if(game.ended)break;f();}};
      }
      case 'ExpressionStatement':return sub(n.expression);
      case 'Literal': {
        if(typeof n.value==='string')text(n.value);
        else number(n.value);
        return ()=>n.value;
      }
      case 'Identifier':
        if(vars.has(n.name))return ()=>vars.get(n.name);
        if(Object.hasOwn(state,n.name))return ()=>state[n.name];
        fail('Неизвестная переменная '+n.name);
        break;
      case 'AssignmentExpression': {
        const name=n.left.name, expr=sub(n.right), op=ops.get(n.operator[0]);
        if(n.left.type!=='Identifier'||!vars.has(name)||!['=','+=','-=','*='].includes(n.operator))fail('Присваивай только переменным let');
        return ()=>{const v=number(expr());vars.set(name,op?number(op(vars.get(name),v)):v);};
      }
      case 'UpdateExpression':{
        const name=n.argument.name;
        if(!vars.has(name))fail('Нужна переменная');
        return ()=>vars.set(name,number(vars.get(name)+(n.operator==='++'?1:-1)));
      }
      case 'UnaryExpression':{
        const v=sub(n.argument);
        if(n.operator==='!')return ()=>!v();
        if(n.operator==='-')return ()=>-number(v());
        break;
      }
      case 'BinaryExpression':{
        const op=ops.get(n.operator),a=sub(n.left),b=sub(n.right);
        if(op)return ()=>number(op(number(a()),number(b())));
        break;
      }
      case 'LogicalExpression':{
        const a=sub(n.left),b=sub(n.right);
        if(n.operator==='&&')return ()=>a()&&b();
        if(n.operator==='||')return ()=>a()||b();
        break;
      }
      case 'ConditionalExpression':
      case 'IfStatement': {
        const cond=sub(n.test),yes=sub(n.consequent),no=n.alternate?sub(n.alternate):()=>{};
        return ()=>cond()?yes():no();
      }
      case 'CallExpression': {
        const call=calls.get(n.callee.name);
        if(n.callee.type!=='Identifier'||!call||call.length!==n.arguments.length)fail('Проверь команду '+(n.callee.name||'и аргументы'));
        const args=n.arguments.map(sub);
        // Only explicit move(id,x,z) attaches a prop. Delivery coordinates
        // can coincide with the player without making the placed item disappear.
        if(n.callee.name==='move'&&n.arguments[1].name==='x'&&n.arguments[2].name==='z'){
          return ()=>{
            const id=args[0]();
            call(id,args[1](),args[2]());
            attached.add(object(id));
          };
        }
        // Keep runtime checks strict. Only visual parameters can suggest a source edit.
        if(n.callee.name==='lift'||n.callee.name==='resize'){
          const {start,end}=n.arguments[1];
          return ()=>{
            const id=args[0](),value=args[1]();
            try{return call(id,value);}
            catch(error){
              if(error instanceof RangeError && Number.isFinite(value))error.visualArgument={start,end};
              throw error;
            }
          };
        }
        return ()=>call(...args.map(arg=>arg()));
      }
    }
    fail('Запрещённая конструкция '+n.type);
  }
  const functions=new Map();
  for(const node of ast.body){
    if(node.type==='VariableDeclaration' && node.kind==='let'){
      for(const d of node.declarations){
        const name=d.id.name;
        if(!name||vars.has(name)||Object.hasOwn(state,name)||(calls.has(name)&&!['follow','patrol','guard','kick','escort','span'].includes(name))||d.init?.type!=='Literal')fail('Нужно let имя = число');
        vars.set(name,number(d.init.value));
      }
    } else if(node.type==='FunctionDeclaration' && ['setup','tick'].includes(node.id.name) && !node.async && !node.generator && !node.params.length && !functions.has(node.id.name)){
      functions.set(node.id.name,compile(node.body));
    } else fail('Только let, function setup() и function tick()');
  }
  if(functions.size!==2)fail('Нужны setup и tick');
  functions.get('setup')();
  if(!objects.size||!game.hint)fail('Установи объекты и hint в setup');
  for(const o of solids){
    if(/^m[012]_door[012]$/.test(o.id)&&o.model==='beam'){
      const wall=objects.get(o.id.replace('door','wall')+'x2');
      if(wall)mazeRows.push({door:o,center:wall.x});
    }
  }
  setup=false;
  const tick=functions.get('tick');
  game.step=(dx,dz,action,dt,jump=false)=>{
    if(game.ended)return;
    const length=Math.max(1,Math.hypot(dx,dz));
    if(dx||dz){forwardX=dx/length;forwardZ=dz/length;}
    const k=6*dt/length;
    let x=clamp(state.x+dx*k),z=clamp(state.z+dz*k);
    for(const o of solids){
      if(!o.visible||state.y>o.y+o.size)continue;
      const d=Math.hypot(x-o.x,z-o.z);
      if(d<o.radius && d>0){
        x=clamp(o.x+(x-o.x)*o.radius/d);
        z=clamp(o.z+(z-o.z)*o.radius/d);
      }
    }
    // Round collision bounds leave gaps between adjacent wall segments.
    for(const {door,center} of mazeRows){
      if((state.z<door.z)===(z<door.z)||Math.abs(x-center)>7.5)continue;
      if(door.visible||Math.abs(x-door.x)>1.45)z=state.z;
    }
    // Only the built part of a crossing supports the player. Slide along its edges.
    for(const beams of spans){
      const a=beams[0],start=a.z-2.45,end=a.z+10.45;
      if(z<=start||z>=end||Math.abs(x-a.x)>=12)continue;
      if(Math.abs(x-a.x)>1.65){
        if(state.z<=start||state.z>=end)z=state.z;
        else x=state.x;
      }
      if(z>start&&z<end&&Math.abs(x-a.x)<=1.65){
        for(const beam of beams)if(!beam.visible&&z>beam.z-2.45&&z<beam.z+2.45){z=state.z;break;}
      }
    }
    Object.assign(state,{dt,action:Number(action),dx,dz,t:state.t+dt,x,z});
    if(game.flight){
      if(jump)velocity=8;
      velocity=Math.max(-3,velocity-7*dt);
    }else{
      if(jump&&state.y===0&&velocity===0)velocity=10;
      velocity-=22*dt;
    }
    state.y=Math.max(0,state.y+velocity*dt);
    if(game.flight&&state.y>12){state.y=12;velocity=0;}
    if(state.y===0)velocity=0;
    for(const [id,v] of impulses){
      const o=object(id);
      if(!o.visible||Math.hypot(v.vx,v.vz)<.12){impulses.delete(id);continue;}
      // Resolve short substeps along the contact normal, retaining tangential speed.
      const count=Math.min(8,Math.max(1,Math.ceil(Math.hypot(v.vx,v.vz)*dt/.25)));
      for(let j=0;j<count;j++){
        o.x=clamp(o.x+v.vx*dt/count);o.z=clamp(o.z+v.vz*dt/count);
        for(const wall of solids){
          if(wall===o||!wall.visible||o.y>wall.y+wall.size||wall.y>o.y+o.size)continue;
          const x=o.x-wall.x,z=o.z-wall.z,r=wall.radius+o.size*.5,d=Math.hypot(x,z);
          if(d>=r||!d)continue;
          const nx=x/d,nz=z/d,impact=v.vx*nx+v.vz*nz;
          o.x=clamp(wall.x+r*nx);o.z=clamp(wall.z+r*nz);
          if(impact<0){v.vx-=1.62*impact*nx;v.vz-=1.62*impact*nz;}
        }
      }
      const drag=Math.exp(-.6*dt);
      v.vx*=Math.abs(o.x)===game.radius?-.65*drag:drag;
      v.vz*=Math.abs(o.z)===game.radius?-.65*drag:drag;
    }
    game.inReach=null;
    checked=false;
    tick();
    if(!checked&&held){padTimes.delete(held);held=null;seconds=0;}
  };
  return game;
}

// Generation, demo playback and server assessment use the same bounded navigation.
export function walkTo(game,goal,run,analog=false){
  // Cross the last unlocked doorway before turning toward the next plate.
  const next=/^(m[012]_)(step1|step2|exit)$/.exec(goal.id);
  if(next){
    const door=game.objects.get(next[1]+'door'+({step1:0,step2:1,exit:2}[next[2]]));
    if(door&&!door.visible&&game.state.z<door.z+.5){
      walkTo(game,{x:door.x,z:door.z+.7},run,analog);
    }
  }
  let best=Infinity,stuck=0,side=0,sx=0,sz=0;
  for(let i=0;i<Math.ceil(game.radius*10)+10&&!game.ended&&!game.waiting;i++){
    const dx=goal.x-game.state.x,dz=goal.z-game.state.z,d=Math.hypot(dx,dz);
    if(d<(goal.radius||0)+.22)return true;
    if(!side){
      if(d<best-.04){best=d;stuck=0;}
      else if(++stuck>=4){
        side=9;sx=Math.round(-dz/d);sz=Math.round(dx/d);
        stuck=0;best=Infinity;
      }
    }
    if(side){run(sx,sz,false);side--;}
    else run(analog?dx/d:Math.round(dx/d),analog?dz/d:Math.round(dz/d),false);
  }
  return !!game.ended||!!game.waiting;
}

export function verifyProgram(program,allowedText,delay=0) {
  if(!program || program.v!==1 || !Array.isArray(program.test)||!program.test.length||program.test.length>36)fail('Нужен маршрут проверки');
  const game=createProgram(program.code,allowedText);
  const idle=createProgram(program.code,allowedText);
  let frames=0, steps=0, moving=0, changes=0;
  const targets=new Set();
  let focus=game.focus,score=game.score;
  for(const step of program.test){
    if(!step||typeof step.to!=='string'||typeof step.press!=='boolean'||typeof step.wait!=='number')fail('Шаг проверки');
    const goal=game.objects.get(step.to);
    if(!goal)fail('Неизвестная цель проверки');
    const wait=Math.round(range(step.wait,0,15)*20);
    const run=(dx,dz,action)=>{
      if(++frames>3600)fail('Слишком длинная проверка');
      const {x,z}=game.state;
      game.step(dx,dz,action,.05);
      if(action||((dx||dz)&&Math.hypot(game.state.x-x,game.state.z-z)>.01))moving++;
      if(game.focus!==focus||game.score!==score){
        focus=game.focus;score=game.score;changes++;
      }
    };
    if(game.ended) continue;
    const before=moving;
    walkTo(game,goal,run);
    for(let i=0;i<delay&&step.press&&!game.ended;i++)run(0,0,false);
    if(!game.ended && step.press)run(0,0,true);
    for(let i=0;i<wait&&!game.ended;i++)run(0,0,false);
    if(moving>before)targets.add(step.to);
    steps++;
  }
  if(game.ended!=='win'||frames<6)fail('Маршрут не привёл к победе. Последняя цель: '+game.hint);
  for(let i=0;i<frames&&!idle.ended;i++)idle.step(0,0,false,.05);
  if(idle.ended==='win')fail('Игрок должен влиять на исход игры');
  return {frames,steps,objects:game.objects.size,moving,changes,targets:targets.size};
}