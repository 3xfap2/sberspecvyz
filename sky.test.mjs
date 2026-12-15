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
