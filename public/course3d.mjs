import { makeCourse, startCourse, stepCourse, roadX, trackPose } from './course.mjs';

import { startingGrid, updateGrid } from './rivals.mjs';

export function courseScene({ B, scene, game, cue, hero, model, heroMotion, box, cylinder, ball, ring, camera, status, goal, controls, signal, compact, limbs, world }) {
  const course = makeCourse(game);
  const state = startCourse();
  const { race, points, width, gap } = course;
  const ice = !race && game.world.biome === 'snow';
  const sunset = race && game.world.time === 'dusk';
  const circuit = course.laps > 1;
  const grid = circuit ? startingGrid(course, state) : null;
  const resume=world?.state.resume;
  const sector=game.sector??1;
  if(resume?.sector===sector&&points[resume.next-1]){
    Object.assign(state,points[resume.next-1],{next:resume.next,lap:resume.lap});
    for(const bot of grid?.cars.slice(1)??[]){
      bot.z+=state.z;bot.x=roadX(course,bot.z)+bot.lane;
      bot.next=state.next;bot.lap=state.lap;
    }
  }
  const pace=grid?.cars.map(car=>car.pace);
  let checkpointTime=0;
  const root = new B.TransformNode('course', scene);
  const block = (w, h, d, x, y, z, color, glow = false) => box(w, h, d, x, y, z, color, root, glow);
  const post = (d, h, x, y, z, color, top = d) => cylinder(d, h, x, y, z, color, top, root);
  const orb = (d, x, y, z, color) => ball(d, x, y, z, color, root);
  const pink = '#ff387a', gold = '#ffba24', mint = '#47ffe0', navy = '#182347';
  const end = points.at(-1);
  const movers = [];
  const brakeLights = [];
  let seed = game.world.seed;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  scene.fogDensity = race ? .019 : .029;
  if (race) {
    if (sunset) {
      const sun=ball(14,0,9,-62,'#ffb540',null,true);
      sun.applyFog=false;
      scene.fogColor=B.Color3.FromHexString('#f59983');
      movers.push(() => {
        const pose=trackPose(course,state.x,state.z-62);
        sun.position.set(pose.x,9,pose.z);
      });
    }
    hero.scaling.setAll(.68);
    const car = new B.TransformNode('rally', scene);
    const paint = { cat: gold, fox: '#f45328', robot: '#188aff', crab: pink }[game.hero] || '#12b8bb';
    const part = (w, h, d, x, y, z, color, glow = false) => box(w, h, d, x, y, z, color, car, glow);
    part(1.86, .4, 3.2, 0, .56, 0, paint);
    part(1.98, .17, 3.34, 0, .28, 0, navy);
    part(1.54, .32, 1.48, 0, .84, -.32, paint);
    part(1.26, .36, .34, 0, 1, -.71, navy).rotation.x = -.35;
    part(1.2, .14, .94, 0, 1, .14, navy);
    part(1.91, .12, .36, 0, 1.17, 1.35, navy);
    const wheels = [];
    for (const side of [-1, 1]) {
      part(.47, .28, 1.56, side * .76, .86, .16, paint);
      part(.09, .04, 1.41, side * .76, 1.02, .16, '#fff8c8');
      part(.12, .49, .16, side * .65, .93, 1.35, navy);
      brakeLights.push(part(.57, .16, .08, side * .57, .59, 1.61, '#ff203a', true));
      part(.13, .04, 3.16, side * .28, .77, 0, '#fff8c8');
      part(.22, .11, .26, side * .41, .26, 1.7, mint, true);
      for (const z of [-1, 1]) {
        const pivot = new B.TransformNode('wheel', scene);
        pivot.parent = car;
        pivot.position.set(side * .91, .4, z);
        cylinder(.79, .37, 0, 0, 0, '#141729', .79, pivot).rotation.z = Math.PI / 2;
        cylinder(.44, .39, 0, 0, 0, '#8999af', .44, pivot).rotation.z = Math.PI / 2;
        box(.03, .38, .07, side * .2, 0, 0, navy, pivot);
        wheels.push(pivot);
      }
    }
    movers.push(() => {
      const pose = trackPose(course, state.x, state.z);
      car.position.set(pose.x, 0, pose.z);
      car.rotation.y = pose.yaw + state.heading;
      car.rotation.z = -.07 * state.steer * state.drive / course.speed;
      for (const wheel of wheels) {
        wheel.rotation.x = state.z / .395;
        if (wheel.position.z < 0) wheel.rotation.y = state.steer * .5;
      }
    });
    if (grid) {
      for (const driver of grid.cars) {
        const aura = new B.TransformNode('item-effect', scene);
        const guard = ring(4.14, .14, 0, .35, 0, '#56ddff', aura, true);
        const trails = [-1, 1].map(side => box(.27, .14, 1.9, side * .56, .34, 2.52, '#55ffff', aura, true));
        movers.push(() => {
          aura.setEnabled(!driver.won && Boolean(driver.boost || driver.shield));
          if (!aura.isEnabled()) return;
          const pose = trackPose(course, driver.x, driver.z);
          aura.position.set(pose.x, 0, pose.z);
          aura.rotation.y = pose.yaw + driver.heading;
          guard.setEnabled(driver.shield > 0);
          for (const trail of trails) trail.setEnabled(driver.boost > 0);
        });
      }
      const colors = ['#10dbd0', '#ff427b', '#a97aff', '#ffc432'];
      grid.cars.slice(1).forEach((bot, index) => {
        const node = new B.TransformNode('opponent-' + index, scene);
        const paint = colors[index];
        const panel = (w, h, d, x, y, z, color, glow) => box(w, h, d, x, y, z, color, node, glow);
        panel(2.12, .035, 3.54, 0, .046, 0, '#171b33');
        panel(2, .5, 3.45, 0, .54, 0, paint);
        panel(1.68, .58, 1.65, 0, .96, .08, '#182743');
        panel(1.74, .11, 1.7, 0, 1.29, .08, paint);
        panel(2, .17, .3, 0, .26, 1.64, navy);
        panel(2.1, .1, .38, 0, 1.04, 1.5, paint);
        for (const sign of [-1, 1]) {
          panel(.13, .3, .15, sign * .76, .9, 1.48, navy);
          panel(.56, .17, .08, sign * .58, .62, 1.73, '#ff2844', true);
          panel(.55, .13, .08, sign * .64, .62, -1.73, '#fff3ad', true);
          panel(.16, .04, 3.45, sign * .24, .8, 0, '#fff5c3');
          for (const z of [-1, 1]) cylinder(.8, .36, sign * .94, .4, z, '#141729', .8, node).rotation.z = Math.PI / 2;
        }
        const slip = ball(.45, 0, 1.77, 0, gold, node, true);
        movers.push(() => {
          slip.setEnabled(bot.slow > 0);
          const pose = trackPose(course, bot.x, bot.z);
          node.setEnabled(!bot.won && Math.hypot(pose.x - camera.position.x, pose.z - camera.position.z) < 90);
          node.position.set(pose.x, 0, pose.z);
          node.rotation.y = pose.yaw + bot.heading;
          node.rotation.z = -.1 * bot.steer;
        });
      });

      // Reuse peel meshes instead of creating a new set every time a car drops one.
      const peels = [];
      function peel() {
        const node = new B.TransformNode('banana', scene);
        cylinder(.46, .74, 0, .51, 0, '#ffce20', .16, node);
        ball(.21, 0, .94, 0, '#654317', node);
        for (let i = 0; i < 3; i++) {
          const a = i * 2 * Math.PI / 3;
          const skin = ball(.45, .48 * Math.sin(a), .21, .48 * Math.cos(a), '#ffdf17', node, true);
          skin.scaling.set(.76, .54, 2.1);
          skin.rotation.y = a;
          skin.rotation.x = .33;
        }
        return node;
      }
      movers.push(() => {
        while (peels.length < grid.bananas.length) peels.push(peel());
        peels.forEach((node, i) => {
          const item = grid.bananas[i];
          node.setEnabled(Boolean(item));
          if (!item) return;
          const pose = trackPose(course, item.x, item.z);
          node.position.set(pose.x, .03, pose.z);
          node.rotation.y = item.life;
        });
      });
    }

    for (let i = circuit ? 0 : -1; i < points.length - Number(circuit); i++) {
      const z = -(i + .5) * gap;
      const x = roadX(course, z);
      const delta = roadX(course, z + gap / 2) - roadX(course, z - gap / 2);
      const yaw = Math.atan(delta / gap);
      const length = Math.hypot(gap, delta);
      const pieces = circuit ? 5 : 1;
      for (let j = 0; j < pieces; j++) {
        const offset = ((j + .5) / pieces - .5) * gap;
        const mid = x + delta * offset / gap;
        block(width * 2 + .6, .42, length / pieces + 1.15, mid, -.22, z + offset, '#323556').rotation.y = yaw;
        for (const side of [-1, 1]) {
          block(.2, .4, length / pieces + .49, mid + side * (width + .1), .12, z + offset, navy).rotation.y = yaw;
          block(.18, .07, length / pieces + .49, mid + side * (width + .1), .35, z + offset, side > 0 ? pink : mint, true).rotation.y = yaw;
        }
      }
      for (const side of [-1, 1]) {
        for (let k = -2; k < 3; k++) {
          const offset = k * gap / 5;
          block(.1, .02, 2.45, x + side * width / 3 + delta * offset / gap, .015, z + offset, '#cee5ff').rotation.y = yaw;
        }
      }
    }
    // Checkpoints are flush with the road. Only the striped barrels have a hitbox.
    for (let i = 1; i < points.length; i++) {
      const { x, z } = points[i];
      if (i === points.length - 1) {
        for (let j = 0; j < 20; j++) {
          for (let row = 0; row < 2; row++) block(width / 10, .025, .8,
            x + (j - 9.5) * width / 10, .018, z + row * .8, (j + row) % 2 ? '#f5ffff' : '#12162f');
        }
      } else {
        for (const side of [-1, 1]) {
          block(width * .32, .03, .37, x + side * width * .84, .012, z, mint, true);
          block(.26, 1.15, .35, x + side * (width + .1), .6, z, mint, true);
        }
      }
    }
    for (const {x, z} of course.obstacles) {
      post(1.52, 1.45, x, .72, z, '#ff541b', 1.25);
      for (const y of [.42, 1.06]) post(1.54 - y * .18, .24, x, y, z, '#fff2c5');
      orb(.32, x, 1.58, z, gold);
    }
    for (let z = 4; z > end.z - (circuit ? -4 : 27); z -= circuit ? (compact ? 14 : 9) : compact ? 7 : 5) {
      for (const side of [-1, 1]) {
        const x = roadX(course, z) + side * (width + 4 + random() * 8);
        const height = 5 + random() * 19;
        block(5, height + 4, 4, x, height / 2 - 4, z, sunset ? (random()>.5?'#4f456c':'#824566') : random() > .5 ? '#28355e' : '#532c6c');
        const neon = sunset ? '#ffb058' : random() > .5 ? mint : pink;
        for (let y = 1; y < height - 2; y += circuit ? 4 : compact ? 2 : 1.3) {
          block(5.04, .11, 4.04, x, y, z, neon);
          const edge = x - side * 2.54;
          for (let j = -1; j <= 1; j++) {
            if (!circuit && random() < .5) block(.08, .45, .57, edge, y + .54, z + j, random() > .5 ? '#ffbd58' : '#58c0ff', true);
          }
        }
        block(5.12, .14, 4.12, x, height - 2, z, neon, true);
        block(.18, height, .26, x - side * 2.53, height / 2 - 2, z, neon, true);
      }
    }
    for (let i = 0; i < points.length - Number(circuit); i++) {
      const z = -i * gap - 5;
      for (const side of [-1, 1]) {
        const x = roadX(course, z) + side * (width + .8);
        post(.12, 4.6, x, 2.1, z, navy);
        block(1.65, .13, .22, x - side * .64, 4.43, z, '#ffe599', true);
        for (let j = 0; j < 3; j++) block(.92, .13, .25, roadX(course, z) + side * .39, .037, z + j * .7, mint, true).rotation.y = -side * .57;
      }
    }
    block(160, .2, 220, 0, -4, -62, '#101635');
  } else {
    const shadow = B.MeshBuilder.CreateDisc('landing', { radius: .46, tessellation: 18 }, scene);
    shadow.material = new B.StandardMaterial('landing-shadow', scene);
    shadow.material.diffuseColor = B.Color3.FromHexString('#243869');
    shadow.material.alpha = .42;
    shadow.rotation.x = Math.PI / 2;
    movers.push(() => {
      shadow.position.set(state.x, .065, state.z);
      shadow.setEnabled(points.some(p => Math.abs(p.x - state.x) < width && Math.abs(p.z - state.z) < width));
    });
    for (const [i, point] of points.entries()) {
      const { x, z } = point;
      const grass = ice ? '#efffff' : game.world.biome === 'volcano' ? '#ff8044' : '#7bdb68';
      block(width * 2, .42, width * 2, x, -.21, z, grass);
      block(width * 1.94, .64, width * 1.94, x, -.74, z, ice ? '#4acade' : '#ae644b');
      post(width * 1.95, 2.2, x, -2.13, z, ice ? '#3774aa' : '#794361', .44).rotation.x = Math.PI;
      for (const sign of [-1, 1]) {
        const edge = x + sign * (width - .15);
        block(.16, .08, .93, edge, .035, z + width - .53, gold, true);
        for (let j = 0; j < 3; j++) {
          const length = .5 + random() * 1.3;
          block(.18, length, .22, edge - sign * j * .25, -.25 - length / 2, z + width, ice ? '#93eeff' : '#388865');
        }
        for (let j = 0; j < 4; j++) {
          const b = z - width + .22 + random() * .74;
          const a = edge - sign * random() * .28;
          if(ice) {
            post(.23,.66-j*.1,a,.18,b,j%2?'#2d8ebe':'#a6efff',0);
            continue;
          }
          post(.053, .36, a, .18, b, '#318454');
          orb(.22, a, .37, b, j % 2 ? '#f54a73' : '#ffdc37');
        }
      }
      for (let j = 0; j < 5; j++) {
        const size = .16 + random() * .28;
        orb(size, x + (random() - .5) * 2.4, .04, z + width - .17, j % 2 ? '#ffe669' : '#fff8d5');
      }
      if (ice) {
        const seal = ring(1.7,.095,x,.025,z,mint);
        movers.push(time=>{
          seal.setEnabled(state.next>i);
          seal.scaling.setAll(1+.12*Math.sin(time*3));
        });
      }
      if (i === points.length - 1) {
        post(.12, 3.3, x, 1.65, z, navy);
        block(1.6, .9, .1, x + .8, 2.75, z, pink);
        orb(.3, x, 3.4, z, gold);
      } else {
        for (const dir of [-1, 1]) block(.85, .035, .22, x + dir * .3, .03, z - .65, '#fffde3').rotation.y = -dir * .64;
      }
    }
    for (let i = 0; i < 13; i++) {
      const x = (random() - .5) * 55;
      const y = 3 + random() * 6;
      const z = end.z - 10 - random() * 16;
      for (let j = -1; j <= 1; j++) orb(j ? 3.4 : 5, x + j * 2, y, z, '#fffcf2').scaling.y = .48;
    }
    for (let i = 0; i < (compact ? 12 : 24); i++) {
      const side = i % 2 ? 1 : -1;
      const x = side * (7 + random() * 15), z = 4 + random() * (end.z - 16), y = -2 - random() * 6;
      for (let j = -1; j <= 1; j++) orb(j ? 3.6 : 5, x + j * 2, y, z, '#fffcf2').scaling.y = .63;
      if (i % 3 === 0) {
        post(.58, .48, x, y + 6, z, '#965837');
        orb(2.4, x, y + 8, z, i % 2 ? pink : gold).scaling.y = 1.25;
        post(1.55, .4, x, y + 6.93, z, '#fff4bd');
      }
    }
    for (const side of [-1, 1]) {
      const x = side * 7, z = -10 - side * 4;
      if (ice && model('peak',x+side*2,-8,z,.61,side)) {
        for(let i=0;i<5;i++) post(3,8+i,x+side*(4+i),-1,z-i*5,'#c7ffff',0);
        continue;
      }
      post(5, 6, x, -3.4, z, '#93637a', .8).rotation.x = Math.PI;
      post(5.2, .52, x, -.22, z, '#78cd66');
      post(1.65, 3.44, x, 1.7, z, '#fff2cc', 1.13);
      post(2.04, 1.5, x, 4, z, '#e65843', 0);
      const rotor = new B.TransformNode('rotor', scene);
      rotor.position.set(x, 2.8, z + .93);
      for (let j = 0; j < 4; j++) {
        const angle = j * Math.PI / 2;
        box(.37, 1.8, .1, Math.sin(angle), Math.cos(angle), 0, j % 2 ? '#ffad42' : '#fff3ba', rotor).rotation.z = -angle;
      }
      movers.push(time => { rotor.rotation.z = time * side * .7; });
    }
  }
  // One static draw group per material, independent of track length.
  const groups = new Map();
  for (const mesh of root.getChildMeshes()) {
    if (circuit) {
      const pose = trackPose(course, mesh.position.x, mesh.position.z);
      mesh.position.set(pose.x, mesh.position.y, pose.z);
      mesh.rotation.y += pose.yaw;
    }
    if (!groups.has(mesh.material)) groups.set(mesh.material, []);
    groups.get(mesh.material).push(mesh);
  }
  for (const meshes of groups.values()) {
    const mesh = meshes.length === 1 ? meshes[0] : B.Mesh.MergeMeshes(meshes, true, true);
    mesh.isPickable = false;
    mesh.freezeWorldMatrix();
  }
  const action = document.createElement('button');
  action.textContent = 'Прыжок';
  action.className = 'btn btn--primary';
  action.style.cssText = 'position:absolute;right:14px;bottom:18px;z-index:4;touch-action:none';
  let queued = false;
  if (!race || circuit) {
    if (circuit) {
      action.id = 'raceItem';
      action.setAttribute('aria-label', 'Использовать предмет');
      action.textContent = '⚡ Энергия';
      action.style.cssText += ';background:#ffd450;color:#352336;border:2px solid #e08b14;border-radius:16px;min-height:48px;min-width:120px';
    }
    const touch = matchMedia('(any-pointer: coarse)');
    function placeAction() {
      const show = !circuit || touch.matches || navigator.maxTouchPoints > 0;
      if (show && !action.isConnected) controls.parentElement.append(action);
      if (!show) action.remove();
    }
    placeAction();
    touch.addEventListener('change', placeAction, {signal});
    window.addEventListener('resize', placeAction, {signal});
    action.addEventListener('pointerdown', event => {
      event.preventDefault();
      if (!action.disabled) queued = true;
    }, { signal });
    action.addEventListener('click', event => {
      if (event.detail === 0) queued = true;
    }, { signal });
    window.addEventListener('keydown', event => {
      if (event.code === 'Space' && !state.won && !event.repeat && !/INPUT|TEXTAREA|SELECT/.test(event.target.tagName)) {
        event.preventDefault();
        queued = true;
      }
    }, { signal });
    signal.addEventListener('abort', () => action.remove(), { once: true });
  }
  goal.textContent = race ? 'Тренировка. W — газ, S — тормоз. Рули стрелками или A и D. Следуй за стрелками. Бирюзовые полосы — точки возврата.'
    : 'Иди к флагу. Для прыжка удерживай направление и нажми пробел или «Прыжок».';
  const items = {boost: '⚡ Энергия', banana: '🍌 Банан', shield: '🛡 Щит'};
  const target = new B.Vector3();
  let landing=0;
  return (held, dt, aspect, time) => {
    const side = Number(held.has('right')) - Number(held.has('left'));
    const forward = Number(held.has('up')) - Number(held.has('down'));
    const before = state.next, misses = state.misses;
    const airborne=state.y>0;
    const wasRacing = !state.won;
    stepCourse(course, state, side, forward, !race && queued, dt);
    if(world&&(before!==state.next||state.misses!==misses)&&!state.won){
      if(before!==state.next&&sector<= (race?2:1)){
        world.write('save',{progress:{sector,lap:state.lap,next:state.next}});
      }
      if(!world.state.offer&&(state.misses!==misses||state.next%5===0))world.event({op:'sample',seconds:Math.max(1,Math.round(state.elapsed-checkpointTime)),errors:0,
        falls:state.misses!==misses?1:0,cleared:state.next!==before});
      checkpointTime=state.elapsed;
    }
    if (grid && wasRacing) {
      if(world?.state.settings)for(let i=1;i<grid.cars.length;i++)grid.cars[i].pace=pace[i]*world.state.parameters.opponentSpeed;
      updateGrid(course, grid, queued, Math.min(.05, dt));
      action.hidden = state.won;
      action.disabled = state.cooldown > 0 || state.recovery > 0 || (state.item === 'banana' && state.drive < 1);
      const title = items[state.item] + (state.cooldown ? ' · ' + Math.ceil(state.cooldown) + ' с' : '');
      if (title !== action.textContent) action.textContent = title;
      const hint = state.won ? 'Заезд завершён!' : action.isConnected ?
        'Обгони соперников! Нажми на предмет справа внизу.' :
        'Обгони соперников!  Пробел — ' + title;
      if (goal.textContent !== hint) goal.textContent = hint;
      if (state.slow && !status.hasAttribute('data-slip')) cue?.('bump');
      status.toggleAttribute('data-slip', state.slow > 0);
    }
    if (state.misses !== misses) cue?.('bump');
    else if (state.next !== before) cue?.('pass');
    queued = false;
    for (const light of brakeLights) light.scaling.y = forward < 0 ? 1.9 : 1;
    for (const move of movers) move(time);
    const pose = trackPose(course, state.x, state.z);
    if (!race && time) {
      landing=airborne && state.y===0 ? .16 : Math.max(0,landing-dt);
      hero.scaling.y=1-landing*.82;
      hero.rotation.x=-state.velocity*.014;
      const stride=state.won || !(side || forward)?0:Math.sin(time*14);
      for(const {arm,leg,side:sign} of limbs) {
        arm.rotation.x=airborne?1.26:stride*sign*.61;
        leg.rotation.x=airborne?-.54:-stride*sign*.58;
      }
    }
    if (heroMotion) heroMotion(!race && time && (side || forward) && !state.won && !airborne,5);
    hero.position.set(pose.x, race ? .54 : state.y, pose.z);
    hero.rotation.y = race ? Math.PI + pose.yaw + state.heading : Math.atan2(-side, -forward || -.01);
    camera.fov = aspect < 1 ? 1.24 : 1.02;
    const eye = trackPose(course, state.x + (race ? state.steer * 1.25 : 0), state.z + (race ? 6 : 5));
    const aim = trackPose(course, state.x - (race ? state.steer * 1.15 : 0), state.z - (race ? 6 : 2));
    camera.position.set(eye.x, race ? 4.05 : 4.2 + state.y * .32, eye.z);
    camera.setTarget(target.set(aim.x, race ? 1.2 : .2, aim.z));
    const clock = ' · ' + state.elapsed.toFixed(1) + ' с';
    const lap = circuit ? 'Круг ' + state.lap + '/2' : 'Секундомер';
    const place = grid ? ' · Место ' + grid.place + '/' + grid.cars.length : '';
    const split = state.split ? ' · 1-й круг ' + state.split.toFixed(1) + ' с' : '';
    const label = state.recovery > 0 ? 'Столкновение · Возврат к точке ' + (state.next - 1) :
      state.won ? (ice ? 'Все льдины зажглись!' : 'Финиш!') + place + clock + split + (circuit ? ' · 2-й круг ' + (state.elapsed - state.split).toFixed(1) + ' с' : '') :
      race ? lap + place + clock + ' · ' + Math.round(state.drive * 3.6) + ' км/ч' +
        (state.slow ? ' · Замедление!' : state.boost ? ' · Ускорение!' : state.shield ? ' · Щит!' : grid?.hitNotice ? ' · Соперник замедлен!' : '') :
      state.next === points.length - 1 ? 'Прыгай к флагу!' : 'Доберись до флага · Прыгай через разрывы!';
    if (status.textContent !== label) status.textContent = label;
    if (status.dataset.won !== String(state.won)) status.dataset.won = String(state.won);
  };
}
