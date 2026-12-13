import { valleyBlocks, valleyScale, secret } from './valley.mjs';
import { populate } from './procedural.mjs';

export const radius = 9;
export const themes = {
  forest: { name: 'Лесная тропа', sky: '#b7dec6', ground: '#6f9e69', tile: '#a8bd79', edge: '#416d53', prop: '#468168', accent: '#ffd27b', fog: '#d8e8a9' },
  space: { name: 'Звёздная станция', sky: '#23274d', ground: '#555b90', tile: '#747baa', edge: '#333954', prop: '#8274ca', accent: '#8ff4ff', fog: '#514c86' },
  ocean: { name: 'Подводный замок', sky: '#326f91', ground: '#428e8e', tile: '#80bbb1', edge: '#265b72', prop: '#fb8a87', accent: '#fff3a2', fog: '#63adb8' },
  candy: { name: 'Сладкий остров', sky: '#e5c4ec', ground: '#bb72a5', tile: '#eca6bb', edge: '#875682', prop: '#fea2ae', accent: '#fff1aa', fog: '#f5cee1' },
};

export const modeLabels = { quest: 'Квест', patrol: 'Патруль' };
export const difficultyLabels = { easy: 'Лёгкая', normal: 'Обычная', hard: 'Сложная' };
export const patrolSettings = {
  easy: { speed: 1.65, range: 2.75, halfAngle: .46, bodyRadius: .56 },
  normal: { speed: 2.45, range: 3.45, halfAngle: .58, bodyRadius: .6 },
  hard: { speed: 3.35, range: 4.15, halfAngle: .7, bodyRadius: .64 },
};

const itemSpots = [
  [-5.5, 5], [5.5, 4], [-4.5, -1.5], [5, -2],
  [-5.5, -6.5], [5, -6], [0, 0], [1.5, 5],
];
const obstacleSpots = [[-2.8, 2.4], [2.4, -0.5], [-2.4, -4], [3, 5.4], [2.4, -4.8], [-4, 6.4]];
const patrolLanes = [
  { id: 'patrol-0', z: 3.8, minX: -6, maxX: 6, phase: 0, tiltZ: .22 },
  { id: 'patrol-1', z: -3.1, minX: -6, maxX: 6, phase: 1, tiltZ: .22 },
];

export const itemLabels = { egg: 'Яйцо', key: 'Ключ', crystal: 'Кристалл', shell: 'Ракушка', candy: 'Конфета', star: 'Звезда' };
export const obstacleLabels = { tree: 'Дерево', rock: 'Камень', crystal: 'Кристалл' };
export const boat = { x: -9.9, z: 1.8 };
export const destinations = {
  boat: [[-7, 1.8], [-7, -.5], [-7, 4.1]],
  exit: [[-2.6, -7.3], [2.6, -7.3], [0, -4.8]],
  center: [[0, 0], [0, 2.4], [0, -2.4], [2.4, 2.4], [-2.4, -2.4]],
  left: [[7, 0], [7, -3.2], [7, 5.7]],
  right: [[-7, 0], [-7, -3.2], [-7, 5.7]],
};

export function hasBoat(theme, world) {
  return (!world || world.biome === 'native') && (theme === 'forest' || theme === 'ocean');
}

export function makeLevel(game) {
  const mode = game.mode === 'patrol' ? 'patrol' : 'quest';
  const difficulty = Object.hasOwn(patrolSettings, game.difficulty) ? game.difficulty : 'normal';
  const mirror = ['ocean', 'candy'].includes(game.theme) ? -1 : 1;
  const shift = ['space', 'candy'].includes(game.theme) ? 2 : 0;
  const tuning = patrolSettings[difficulty];
  const level = {
    mode,
    difficulty,
    start: { x: 0, z: 7.5 },
    exit: { x: 0, z: -7.5 },
    items: Array.from({ length: game.count }, (_, index) => {
      const [x, z] = itemSpots[(index + shift) % itemSpots.length];
      return { x: x * mirror, z, id: index, objectId: `item-${index}`, kind: game.item };
    }),
    obstacles: obstacleSpots.slice(0, game.obstacles * 2).map(([x, z], index) => ({
      x: x * mirror, z, radius: .72, objectId: `obstacle-${index}`,
      kind: game.theme === 'forest' ? 'tree' : 'crystal',
    })),
    patrols: mode === 'patrol' ? patrolLanes.map(lane => ({
      ...lane,
      ...tuning,
    })) : [],
  };
  if (game.adventure) {
    level.adventure = true;
    level.obstacles = [];
    game.adventure.items.forEach(([x,z],i) => Object.assign(level.items[i], {x,z}));
  } else if (game.world) populate(level, game.world);
  for (const group of ['items', 'obstacles']) {
    level[group] = level[group].flatMap(point => {
      const edit = game.objectEdits?.[point.objectId];
      if (edit?.removed) return [];
      return [{ ...point, ...edit }];
    });
  }
  return level;
}

// Editor coordinates stay in the original grid. Scale after applying saved edits.
export function playableLevel(game) {
  const level = makeLevel(game);
  level.scale = level.adventure ? valleyScale : game.template === 'explore' ? 2.3 : 1;
  for (const point of [level.start, level.exit, ...level.items, ...level.obstacles]) {
    point.x *= level.scale;
    point.z *= level.scale;
  }
  for (const lane of level.patrols) {
    lane.minX *= level.scale;
    lane.maxX *= level.scale;
    lane.z *= level.scale;
  }
  return level;
}

export function guardStateAt(guard, elapsed = 0) {
  const span = guard.maxX - guard.minX;
  const travel = Math.max(0, elapsed) * guard.speed + guard.phase * span;
  const cycle = span * 2;
  const wrapped = ((travel % cycle) + cycle) % cycle;
  const forward = wrapped <= span;
  const x = forward ? guard.minX + wrapped : guard.maxX - (wrapped - span);
  const rawX = forward ? 1 : -1;
  const rawZ = guard.tiltZ ?? 0;
  const norm = Math.hypot(rawX, rawZ) || 1;
  return {
    id: guard.id,
    x,
    z: guard.z,
    dirX: rawX / norm,
    dirZ: rawZ / norm,
    range: guard.range,
    halfAngle: guard.halfAngle,
    bodyRadius: guard.bodyRadius,
  };
}

export function isHiddenBehindObstacle(obstacles, from, target) {
  const dx = target.x - from.x;
  const dz = target.z - from.z;
  const distSq = dx * dx + dz * dz;
  if (distSq < 1e-6) return false;
  for (const rock of obstacles) {
    const ox = rock.x - from.x;
    const oz = rock.z - from.z;
    const proj = (ox * dx + oz * dz) / distSq;
    if (proj <= 0 || proj >= 1) continue;
    const perpX = proj * dx - ox;
    const perpZ = proj * dz - oz;
    if (Math.hypot(perpX, perpZ) <= rock.radius + .2) return true;
  }
  return false;
}

export function spotsHero(level, guardState, point) {
  const dx = point.x - guardState.x;
  const dz = point.z - guardState.z;
  const dist = Math.hypot(dx, dz);
  if (dist <= guardState.bodyRadius) return !isHiddenBehindObstacle(level.obstacles, guardState, point);
  if (dist > guardState.range) return false;
  const cosine = (dx * guardState.dirX + dz * guardState.dirZ) / dist;
  if (cosine < Math.cos(guardState.halfAngle)) return false;
  return !isHiddenBehindObstacle(level.obstacles, guardState, point);
}

export function beginLevel(level) {
  return { ...level.start, found: new Set(), won: false, elapsed: 0, spottedCount: 0, hintUntil: 0, hint: '' };
}

const distance = (x, z, point) => Math.hypot(x - point.x, z - point.z);


export function advance(level, state, game, direction, seconds) {
  if (state.won) return;
  const dt = Math.max(0, Math.min(.05, seconds));
  state.elapsed = (state.elapsed ?? 0) + dt;
  const length = Math.hypot(direction.x, direction.z) || 1;
  const stride = game.speed * dt / length;
  const bound = radius * (level.scale || 1) - .35;
  const clamp = value => Math.max(-bound, Math.min(bound, value));
  const nextX = clamp(state.x + direction.x * stride);
  const nextZ = clamp(state.z + direction.z * stride);
  const blocked = (x, z) => level.adventure ? valleyBlocks(x,z,state.won) : level.obstacles.some(rock => distance(x, z, rock) < rock.radius + .32);
  if (!blocked(nextX, state.z)) state.x = nextX;
  if (!blocked(state.x, nextZ)) state.z = nextZ;
  for (const item of level.items) {
    if (distance(state.x, state.z, item) <= (level.adventure ? 1.15 : .63)) state.found.add(item.id);
  }
  const mode = game.mode === 'patrol' ? 'patrol' : 'quest';
  if (level.adventure) {
    if (distance(state.x,state.z,secret) < 1.8) state.secret = true;
    return;
  }
  if (mode === 'patrol') {
    if (distance(state.x, state.z, level.exit) <= 1.12) {
      state.won = true;
      return;
    }
    for (const guard of level.patrols ?? []) {
      if (spotsHero(level, guardStateAt(guard, state.elapsed), state)) {
        state.x = level.start.x;
        state.z = level.start.z;
        state.spottedCount = (state.spottedCount ?? 0) + 1;
        state.hint = 'Патруль заметил тебя! Прячься за препятствиями и обходи луч зрения.';
        state.hintUntil = state.elapsed + 3.2;
        return;
      }
    }
    return;
  }
  if (state.found.size === level.items.length) {
    if (game.escort) {
      if (distance(state.x,state.z,level.exit) <= 1.5) state.companion = true;
      state.won = !!state.companion && distance(state.x,state.z,level.start) <= 1.65;
      return;
    }
    state.won = game.mission === 'collect' || distance(state.x, state.z, level.exit) <= 1.12;
  }
}
