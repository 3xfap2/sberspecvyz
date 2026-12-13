export function toggleLights(board, index) {
  const x = index % 3, z = Math.floor(index / 3);
  return board.map((on, i) => Math.abs(i % 3 - x) + Math.abs(Math.floor(i / 3) - z) <= 1 ? !on : on);
}

// Start solved and apply reversible moves. Every starting board has a solution.
export function lightPuzzle(game) {
  let board = Array(9).fill(true);
  const cells = Array.from({ length: 9 }, (_, i) => i);
  let seed = game.world.seed;
  const moves = Math.min(7, { easy: 2, normal: 3, hard: 5 }[game.difficulty] + (game.sector || 1) - 1);
  for (let i = 0; i < moves; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    board = toggleLights(board, cells.splice(seed % cells.length, 1)[0]);
  }
  return board;
}

function warning(state) {
  state.phase = 0;
  state.targets = [{ x: state.x, z: state.z }];
  for (let i = 1; i < state.amount; i++) {
    state.seed = (Math.imul(state.seed, 1664525) + 1013904223) >>> 0;
    state.targets.push({ x: (state.seed % 90 - 45) / 10, z: ((state.seed >>> 12) % 90 - 45) / 10 });
  }
}

export function meteorGame(game) {
  const difficulty = { easy: 0, normal: 1, hard: 2 }[game.difficulty];
  const state = { started: false, x: 0, z: 0, time: 45 + difficulty * 10, seed: game.world.seed,
    lives: 3, amount: 2 + difficulty, interval: 2.1 - difficulty * .35, speed: 4 + game.speed * .6 };
  warning(state);
  return state;
}

export function dodge(state, dx, dz, dt) {
  if (state.time <= 0 || !state.lives) return;
  if (dx || dz) state.started = true;
  if (!state.started) return;
  const stride = state.speed * dt / (Math.hypot(dx, dz) || 1);
  state.x = Math.min(4.65, Math.max(-4.65, state.x + dx * stride));
  state.z = Math.min(4.65, Math.max(-4.65, state.z + dz * stride));
  state.time = Math.max(0, state.time - dt);
  state.phase += dt / state.interval;
  if (state.phase >= 1 && state.time > 0) {
    if (state.targets.some(p => Math.hypot(p.x - state.x, p.z - state.z) <= 1.4)) state.lives--;
    warning(state);
  }
}
