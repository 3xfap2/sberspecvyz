import test from 'node:test';
import assert from 'node:assert/strict';
import {newFlight,advance,fly,journey,distance,ground,clamp} from './public/sky-world.mjs';

test('Спуск по лугу сохраняет контакт с землёй и позволяет заговорить с совой',()=>{
  const s=newFlight();
  assert.equal(advance(s),false);
  for(let i=0;i<70;i++){
    fly(s,{turn:0,forward:1},1/60);
    assert.equal(s.y,ground(s.x,s.z));
  }
  assert.ok(advance(s));
  assert.equal(advance(s),false);
});

for(const hz of [30,60])test('Полный полёт при '+hz+' кадрах в секунду',()=>{
  const s=newFlight();
  for(const [index,p] of journey.entries()){
    // Cross the archipelago above roofs, descend to the destination.
    for(let i=0;i<hz*40&&s.stage===index;i++){
      const dx=p.x-s.x,dz=p.z-s.z;
      const angle=Math.atan2(dx,dz)-s.yaw;
      const turn=clamp(Math.atan2(Math.sin(angle),Math.cos(angle))*3,-1,1);
      const far=Math.hypot(dx,dz)>2;
      const height=far&&!p.ring?49:p.y;
      fly(s,{turn,forward:far&&Math.abs(turn)<.5&&s.y>height-2?clamp(Math.hypot(dx,dz)/10,0,1):0,
        up:s.y<height-1,down:s.y>height+1},1/hz);
      if(!p.ring&&distance(s,p)<4)advance(s);
      assert.ok(s.y>=ground(s.x,s.z)&&s.y<=57);
    }
    assert.equal(s.stage,index+1,p.title);
  }
  assert.equal(advance(s),false);
});

import {createProgram} from './public/game-program.mjs';
import {districtHeight} from './public/districts.mjs';

test('Взмах в полёте, потолок и посадка, обычный прыжок остаётся одиночным',()=>{
  const make=command=>createProgram('function setup(){arena(30);'+command+'spawn("a","star",5,0,1);hint("К звезде");}function tick(){}');
  const flight=make('flight();'),walk=make('');
  for(let i=0;i<120;i++){
    flight.step(0,0,false,1/60,true);
    walk.step(0,0,false,1/60,true);
    assert.ok(walk.state.y<2.4);
  }
  assert.equal(flight.state.y,12);
  for(let i=0;i<300;i++)flight.step(0,0,false,1/60);
  assert.equal(flight.state.y,0);
  assert.throws(()=>createProgram('function setup(){spawn("a","star",5,0,1);hint("К звезде");}function tick(){flight();}').step(0,0,false,1/60),/setup/);
});

test('Рельеф воспроизводим и выравнивается по краям, на стадионе и у моста',()=>{
  const world={terrain:'peaks',seed:42},program={radius:30,objects:new Map()};
  const height=districtHeight(world,program,false);
  assert.notEqual(height(3,4),height(-5,12));
  assert.equal(height(3,4),districtHeight(world,program,false)(3,4));
  assert.equal(height(30,0)+0,0);
  assert.equal(districtHeight(world,program,true)(3,4),0);
  for(const model of ['ball','beam','goal']){
    program.objects.set('a',{model});
    assert.equal(districtHeight(world,program,false)(3,4),0);
  }
});
