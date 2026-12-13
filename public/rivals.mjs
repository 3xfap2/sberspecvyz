import { startCourse, stepCourse, roadX, overlaps } from './course.mjs';

const settings = {
  easy:   { pace: [.79, .84], caution: 8, delay: 16 },
  normal: { pace: [.86, .91, .94], caution: 13, delay: 11 },
  hard:   { pace: [.92, .95, .97, .99], caution: 19, delay: 8 },
};

export function startingGrid(course, player) {
  const { pace, delay } = settings[course.difficulty];
  const bots = pace.map((speed, i) => {
    const z = i < 2 ? -5 : -11;
    const lane = [-3.35, 3.35, -1.6, 1.6][i];
    return { ...startCourse(), z, x: roadX(course, z) + lane, pace: speed,
      lane, item: i % 2 ? 'boost' : 'banana', decision: 2 + i * 1.3, delay: delay + i };
  });
  return { cars: [player, ...bots], bananas: [], hitNotice: 0, place: bots.length + 1 };
}

function progress(course, car) {
  return (car.lap - 1) * course.length - car.z;
}

export function useItem(grid, car) {
  if (car.cooldown || car.recovery || car.won) return false;
  if (car.item === 'boost') {
    car.started = true;
    car.slow = 0;
    car.boost = 3;
    car.item = 'banana';
  } else if (car.item === 'banana') {
    if (car.drive < 1) return false;
    grid.bananas.push({ owner: car, x: car.x + Math.sin(car.heading) * 2.7,
      z: car.z + Math.cos(car.heading) * 2.7, life: 14 });
    car.item = 'shield';
  } else {
    car.shield = 5;
    car.slow = 0;
    car.item = 'boost';
  }
  car.cooldown = 8;
  return true;
}

function steerBot(course, grid, car) {
  const ahead = car.z - 4;
  let lane = car.lane + .85 * Math.sin(car.elapsed * .6 + car.lane);
  const look = settings[course.difficulty].caution;
  for (const obstacle of course.obstacles) {
    const distance = car.z - obstacle.z;
    if (distance < -3 || distance > look) continue;
    if (lane * (obstacle.x - roadX(course, obstacle.z)) > 0) lane = 0;
  }
  // Stay to one side during an overtake instead of switching lanes inside a car.
  for (const other of grid.cars) {
    if (other === car || other.won || other.recovery) continue;
    const dz = other.z - car.z;
    if (Math.abs(dz - Math.round(dz / course.length) * course.length) > 10) continue;
    const offset = other.x - roadX(course, other.z);
    const side = Math.sign(car.x - roadX(course, car.z) - offset) || Math.sign(car.lane);
    if (Math.abs(lane - offset) < 3) lane = offset + side * 3;
  }
  lane = Math.max(2.4 - course.width, Math.min(course.width - 2.4, lane));
  if (car.elapsed >= car.decision) {
    const behind = grid.cars.some(other => {
      const gap = progress(course, car) - progress(course, other);
      return !other.won && gap > 4 && gap < 28;
    });
    const ready = car.item !== 'banana' || behind || car.elapsed > car.delay;
    car.decision = car.elapsed + (ready && useItem(grid, car) ? car.delay : 1);
  }
  return Math.max(-1, Math.min(1, (car.x - roadX(course, ahead) - lane) / 3.35));
}

export function updateGrid(course, grid, activate, dt) {
  const [player] = grid.cars;
  if (activate) useItem(grid, player);
  if (!player.started) return;
  grid.hitNotice = Math.max(0, grid.hitNotice - dt);
  for (let i = 1; i < grid.cars.length; i++) {
    const bot = grid.cars[i];
    if (!bot.won) stepCourse(course, bot, steerBot(course, grid, bot), 1, false, dt);
  }
  grid.bananas = grid.bananas.filter(item => {
    item.life -= dt;
    if (item.life <= 0) return false;
    for (const car of grid.cars) {
      if (car === item.owner || car.won || car.recovery) continue;
      const dz = item.z - car.z;
      const z = item.z - Math.round(dz / course.length) * course.length;
      if (Math.abs(z - car.z) < 3 && overlaps(car, { x: item.x, z }, .62)) {
        if (car.shield) return false;
        car.boost = 0;
        if (item.owner === player) grid.hitNotice = 2;
        car.slow = 2.5;
        car.drive *= .4;
        return false;
      }
    }
    return true;
  });
  grid.place = 1 + grid.cars.filter(other => other !== player &&
    (other.won ? !player.won || other.elapsed < player.elapsed :
      progress(course, other) > progress(course, player))).length;
}
