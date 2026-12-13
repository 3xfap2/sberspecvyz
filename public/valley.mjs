// Coordinates use the editor grid, scaled to metres by playableLevel.
export const valleyScale = 4;
export const crossings = { bridge: 10, cave: -10 };
export const keeper = { x: 1.65, z: -20 };
export const secret = { x: crossings.cave, z: 0 };
export const gateZ = -29;
export const gateSlots = { bridge: [[2.5, 1.5], [2.5, -1.5]], exit: [[0, -6.2]], center: [[0, 3.2]] };

export function planValley(game) {
  const { seed, route } = game.world;
  const bend = route === 'straight' ? 0 : (seed % 2 ? 1 : -1) * (route === 'arc' ? .85 : 1.4);
  const items = Array.from({ length: game.count }, (_, i) => {
    // All mandatory pickups are on shared ground, both crossings are viable.
    const before = Math.ceil(game.count / 2);
    const z = i < before ? 5.95 - 3.05 * i / Math.max(1,before - 1)
      : -2.85 - 1.55 * (i-before) / Math.max(1,game.count-before-1);
    // Beyond the river keep the corridor between the house and the mill clear.
    const span = z < -3.2 ? Math.min(.54,Math.abs(bend)) * Math.sign(bend) : bend;
    const x = i === 0 ? .2 : span * Math.sin((i + (seed % 47) / 9) * 1.7);
    return [Math.round(x*100)/100,Math.round(z*100)/100];
  });
  return { version: 'valley-1', items, goals: ['collect', 'talk', 'unlock'] };
}

export function validPlan(game, plan) {
  if (!plan || game.mode !== 'quest' || game.template !== 'explore' || !game.world ||
    game.theme !== 'forest' || !['native','snow'].includes(game.world.biome)) return false;
  const original = planValley(game);
  return plan.version === original.version && JSON.stringify(plan.goals) === JSON.stringify(original.goals)
    && JSON.stringify(plan.items) === JSON.stringify(original.items);
}

export function valleyBlocks(x,z,open) {
  if (Math.abs(x) > 15.5 || z > 32 || z < -32) return true;
  if (z < gateZ + .42 && (!open || Math.abs(x) > 1.6)) return true;
  if (Math.abs(z) < 4.35 && Math.abs(Math.abs(x)-10) > 1.75) return true;
  return Math.hypot(x-keeper.x,z-keeper.z) < 1.04 || Math.hypot(x-6,z+19) < 3.3 || Math.hypot(x+8,z+22) < 3.4;
}

export function valleyAction(level, state) {
  if (state.won) return '';
  if (state.key) return state.z < -25 && Math.abs(state.x) < 2.7 ? 'Открыть ворота' : '';
  return Math.hypot(state.x-keeper.x,state.z-keeper.z) < 3.4
    ? state.found.size === level.items.length ? 'Взять ключ' : 'Спросить хранителя' : '';
}

export function talkOrUnlock(level, state) {
  const action = valleyAction(level,state);
  if (!action) return;
  if (state.key) state.won = true;
  else if (state.found.size === level.items.length) state.key = true;
  else state.hintUntil = state.elapsed + 4;
}

export function valleyTarget(level, state) {
  const pending = level.items.filter(i => !state.found.has(i.id));
  const dist = p => Math.hypot(p.x-state.x,p.z-state.z);
  const target = state.key ? {x:0,z:gateZ} : pending.sort((a,b)=>dist(a)-dist(b))[0] || keeper;
  if (Math.abs(state.z) <= 4.5 && Math.abs(state.x)>8) {
    return { x:state.x<0 ? crossings.cave : crossings.bridge, z: Math.sign(target.z)*5.3 };
  }
  if (state.z * target.z < 0) {
    const x = state.x < 0 ? crossings.cave : crossings.bridge;
    return { x, z: Math.sign(state.z) * (Math.abs(state.x-x)>1.5 ? 5.3 : -5.3) };
  }
  return target;
}
