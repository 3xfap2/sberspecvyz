import { lightPuzzle, toggleLights, meteorGame, dodge } from './challenge.mjs';

export function puzzleScene({ B, scene, hero, controls, status, goal, camera, box, cylinder, ball, ring, material, game, world }) {
  hero.setEnabled(false);
  controls.style.display = 'none';
  goal.textContent = 'Нажми на плитку. Она и соседи сверху, снизу, слева и справа сменят цвет. Зажги всё поле!';
  let board = world?.state.resume?.board?.slice()??lightPuzzle(game);
  let moves = world?.state.resume?.moves??0;
  let won = false;
  const mint = '#62ffbd', gold = '#ffcf62', blue = '#293365';
  box(60, .4, 60, 0, -1.2, 0, '#182345');
  box(8.15, .81, 8.15, 0, -.44, 0, '#11152f');
  box(7.78, .32, 7.78, 0, -.09, 0, '#7366b6');
  for (const x of [-3.88, 3.88]) for (const z of [-3.88, 3.88]) {
    cylinder(.47, .47, x, .1, z, gold);
    ball(.23, x, .37, z, mint, null, true);
  }
  for (let i = 0; i < 32; i++) {
    const a = i * Math.PI / 16;
    const d = 6.7 + (i * 13 % 7);
    const x = Math.sin(a) * d, z = Math.cos(a) * d;
    const h = 1 + .36 * (i % 5);
    cylinder(1.46, h, x, h / 2 - 1, z, blue, 1.15);
    cylinder(1.19, .13, x, h - 1, z, i % 2 ? '#9151be' : '#32758d');
    ball(.33, x, h - .72, z, i % 2 ? gold : mint, null, true);
  }
  const cells = board.map((_, i) => {
    const node = new B.TransformNode('cell-' + i, scene);
    node.position.set((i % 3 - 1) * 2.45, 0, (Math.floor(i / 3) - 1) * 2.45);
    const tile = box(2.28, .36, 2.28, 0, .28, 0, blue, node);
    const rim = ring(1.62, .065, 0, .5, 0, mint, node);
    const bulb = ball(.92, 0, .66, 0, gold, node, true);
    for (let j = 0; j < 8; j++) {
      const a = j * Math.PI / 4;
      const ray = box(.11, .08, .3, Math.sin(a) * .75, .52, Math.cos(a) * .75, gold, node, true);
      ray.rotation.y = a;
    }
    for (const mesh of node.getChildMeshes()) mesh.metadata = { index: i };
    return { tile, rim, bulb, node };
  });
  function paint() {
    won = board.every(Boolean);
    cells.forEach(({ tile, rim, bulb, node }, i) => {
      tile.material = material(board[i] ? '#12867e' : blue);
      bulb.material = material(board[i] ? gold : '#6574ae', board[i]);
      rim.material = material(board[i] ? mint : '#7375c1', board[i]);
      for (const ray of node.getChildMeshes().slice(3)) ray.setEnabled(board[i]);
    });
    status.textContent = won ? 'Все огоньки горят!' : moves ? 'Ходов · ' + moves : 'Зажги все огоньки';
    status.dataset.won = String(won);
  }
  paint();
  scene.onPointerObservable.add(event => {
    const index = event.pickInfo?.pickedMesh?.metadata?.index;
    if (won || !Number.isInteger(index)) return;
    moves++;
    board = toggleLights(board, index);
    world?.write('save',{progress:{board:board.slice(),moves}});
    paint();
  }, B.PointerEventTypes.POINTERPICK);
  camera.mode = B.Camera.ORTHOGRAPHIC_CAMERA;
  camera.position.set(0, 17, 7);
  camera.setTarget(B.Vector3.Zero());
  return (_held, _dt, aspect, time) => {
    const half = Math.max(4.95, 4.65 / aspect);
    camera.orthoLeft = -half * aspect;
    camera.orthoRight = half * aspect;
    camera.orthoTop = half;
    camera.orthoBottom = -half;
    cells.forEach(({ bulb }, i) => {
      bulb.position.y = board[i] ? .84 + Math.sin(time * 2 + i) * .12 : .52;
    });
  };
}

export function survivalScene({ B, scene, game, hero, heroMotion, camera, box, cylinder, ball, ring, status, goal, world }) {
  const state = meteorGame(game);
  if(world?.state.resume)Object.assign(state,world.state.resume);
  const interval=state.interval;
  let savedAt=state.time;
  const orange = '#ff772b', stone = '#37334d';
  goal.textContent = 'Двигайся стрелками или WASD. Уходи из красных кругов до удара метеорита!';
  box(80, .28, 80, 0, -1.66, 0, '#d33929', null, true);
  box(11, 1.5, 11, 0, -.82, 0, stone);
  for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) {
    box(2.13, .14, 2.13, i * 2.2, -.07, j * 2.2, (i + j) % 2 ? '#605979' : '#554b68');
  }
  for (const side of [-1, 1]) {
    box(.11, .09, 10.9, side * 5.41, .02, 0, orange, null, true);
    box(10.9, .09, .11, 0, .02, side * 5.41, orange, null, true);
  }
  for (let i = 0; i < 30; i++) {
    const angle = i * Math.PI / 15;
    const radius = 9 + (i * 7 % 6);
    const x = Math.sin(angle) * radius, z = Math.cos(angle) * radius;
    const h = z > 0 ? 1 : 2 + (i % 5);
    cylinder(2.45, h, x, h / 2 - 1.6, z, stone, 1.85);
    cylinder(1.91, .21, x, h - 1.6, z, orange);
    ball(.26, x, h - 1, z, '#ffb331', null, true);
  }
  const meteors = state.targets.map(() => {
    const zone = ring(2.8, .14, 0, .09, 0, '#ff283d');
    const danger = cylinder(2.68, .035, 0, .035, 0, '#c92842');
    const rock = new B.TransformNode('meteor', scene);
    ball(1.24, 0, 0, 0, '#692437', rock);
    ring(1.29, .14, 0, 0, 0, orange, rock).rotation.x = .55;
    ring(1.31, .09, 0, 0, 0, '#ffde44', rock).rotation.z = 1.24;
    cylinder(.88, 1.87, 0, 1.1, 0, orange, 0, rock);
    return { zone, danger, rock };
  });
  camera.position.set(0, 14, 10);
  camera.setTarget(B.Vector3.Zero());
  return (held, dt, aspect, time) => {
    const x = Number(held.has('left')) - Number(held.has('right'));
    const z = Number(held.has('down')) - Number(held.has('up'));
    const lives=state.lives;
    if(world?.state.settings)state.interval=interval/world.state.parameters.spawnRate;
    dodge(state, x, z, dt);
    if(world&&state.lives>0&&state.time>0&&(lives!==state.lives||savedAt-state.time>=5)){
      world.write('save',{progress:{lives:state.lives,time:state.time}});
      if(lives!==state.lives)world.event({op:'sample',seconds:Math.max(1,Math.round(savedAt-state.time)),errors:0,falls:1,cleared:false});
      savedAt=state.time;
    }
    heroMotion?.(!!(x || z),5);
    camera.fov = Math.max(.94, 2 * Math.atan(.47 / aspect));
    hero.position.set(state.x, 0, state.z);
    if (x || z) hero.rotation.y = Math.atan2(x, z);
    meteors.forEach(({ zone, danger, rock }, i) => {
      const p = state.targets[i];
      zone.position.set(p.x, .09, p.z);
      danger.position.set(p.x, .035, p.z);
      danger.scaling.x = danger.scaling.z = .4 + state.phase * .6;
      const h = state.started ? 6.6 - 6 * state.phase : 3.8 + .2 * Math.sin(time);
      rock.position.set(p.x + h * .3, h, p.z - h * .27);
      rock.rotation.z = -.26;
      rock.rotation.y = time * 1.4;
      rock.setEnabled(state.time > 0 && state.lives > 0);
    });
    const text = !state.lives ? 'Попробуй ещё раз!' : !state.time ? 'Ты пережил дождь!' :
      '♥'.repeat(state.lives) + ' · ' + Math.ceil(state.time) + ' с' + (state.started ? '' : ' · Двигайся!');
    if (status.textContent !== text) {
      status.textContent = text;
      status.dataset.won = String(!state.time);
    }
  };
}
