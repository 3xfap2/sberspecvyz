// Equal spacing bounds the longest required jump. World seed bends the track.
export function makeCourse(game) {
  const race = game.template === 'race';
  const gap = race ? 29 : 6.3;
  const circuit = race && game.sector >= 2;
  const count = circuit ? 42 : game.count;
  const width = (race ? { easy: 8.6, normal: 8, hard: 7.6 } :
    { easy: 2.25, normal: 1.9, hard: 1.55 })[game.difficulty];
  const phase = game.world.seed % 628 / 100;
  const points = Array.from({ length: count + 1 }, (_, i) => ({
    x: (race ? 7.5 : 1.6) * (Math.sin(phase + i * (circuit ? Math.PI * 10 / count : .97)) - Math.sin(phase)),
    z: -gap * i,
  }));
  const speed = circuit ? 14 + game.speed * .6 :
    (race ? 9 : 4.7) + game.speed * (race ? 2 : .35);
  const obstacles = [];
  if (circuit && game.difficulty !== 'easy') {
    const interval = game.difficulty === 'hard' ? 3 : 6;
    for (let i = 2; i < count; i += interval) {
      const side = (game.world.seed + obstacles.length) % 2 ? 1 : -1;
      obstacles.push({ x: (points[i].x + points[i + 1].x) / 2 + side * 3.65, z: -(i + .5) * gap });
    }
  }
  const course={ race, points, width, gap, speed, obstacles, difficulty: game.difficulty, laps: circuit ? 2 : 1, length: count * gap };
  return checkCourse(course);
}

// Drive the centre line or jump towards each landing with the actual collision code.
// Only change a layout that failed at the lowest supported simulation rate.
export function checkCourse(course){
  function finish(){
    const s=startCourse();
    for(let i=0;i<4800&&!s.won&&!s.misses;i++){
      const target=course.points[s.next];
      const delta=s.x-(course.race?roadX(course,s.z-2):target.x);
      stepCourse(course,s,Math.abs(delta)<.12?0:Math.sign(delta),course.race||s.z>target.z?1:0,s.y===0&&s.z<=course.points[s.next-1].z+.01,.05);
    }
    return s.won;
  }
  if(finish())return course;
  const start=course.points[0].x;
  for(let i=1;i<course.points.length;i++){
    const p=course.points[i],last=course.points[i-1];
    const maxShift=course.race?course.gap*.2:course.width*.55;
    p.x=last.x+Math.max(-maxShift,Math.min(maxShift,p.x-last.x));
    if(!course.race)p.z=last.z-course.gap;
  }
  if(course.laps>1)course.points.at(-1).x=start;
  if(course.race)course.obstacles=course.obstacles.filter(o=>Math.abs(o.x-roadX(course,o.z))>3);
  if(!finish()){
    for(const point of course.points)point.x=start;
    course.obstacles=[];
    if(!finish())throw Error('Не удалось проложить безопасный маршрут.');
  }
  return course;
}

export function startCourse() {
  return { x: 0, z: 0, y: 0, velocity: 0, next: 1, lap: 1, split: 0, recovery: 0, elapsed: 0, won: false, drive: 0, steer: 0, heading: 0, misses: 0, started: false, item: 'boost', cooldown: 0, slow: 0, boost: 0, shield: 0, pace: 1 };
}

export function roadX(course, z) {
  if (course.laps > 1) z = -((-z % course.length + course.length) % course.length);
  const index = Math.max(0, Math.min(course.points.length - 1, -z / course.gap));
  const left = Math.floor(index);
  const a = course.points[left].x;
  return a + (course.points[Math.ceil(index)].x - a) * (index - left);
}

// Physics stays in track coordinates. Bend the same strip into a ring for rendering.
export function trackPose(course, x, z) {
  if (course.laps === 1) return { x, z, yaw: 0 };
  const radius = course.length / (2 * Math.PI);
  const yaw = z / radius;
  return { x: radius + (x - radius) * Math.cos(yaw), z: (radius - x) * Math.sin(yaw), yaw };
}

const halfWidth = 1.12, halfLength = 1.84;
// Project a round obstacle into the rotated footprint of the car.
export function overlaps(state, object, radius) {
  const c = Math.cos(state.heading), s = Math.sin(state.heading);
  const x = object.x - state.x, z = object.z - state.z;
  return Math.hypot(Math.max(0, Math.abs(x * c - z * s) - halfWidth),
    Math.max(0, Math.abs(x * s + z * c) - halfLength)) <= radius;
}

export function carTouches(course, state) {
  const c = Math.cos(state.heading), s = Math.sin(state.heading);
  for (const obstacle of course.obstacles) {
    if (Math.abs(state.z - obstacle.z) < 3 && overlaps(state, obstacle, .76)) return true;
  }
  for (const w of [-halfWidth, halfWidth]) {
    for (const l of [-halfLength, halfLength]) {
      const x = state.x + w * c + l * s;
      const z = state.z - w * s + l * c;
      if (Math.abs(x - roadX(course, z)) >= course.width) return true;
    }
  }
  return false;
}

export function stepCourse(course, state, side, forward, jump, seconds) {
  if (state.won) return;
  if (forward || side || jump) state.started = true;
  if (!state.started) return;
  const dt = Math.min(.05, seconds);
  state.elapsed += dt;
  const previous = course.points[state.next - 1];
  const target = course.points[state.next];
  function reset() {
    Object.assign(state, previous, { y: 0, velocity: 0, drive: 0, steer: 0, heading: 0, misses: state.misses + 1 });
  }
  if (course.race) {
    state.slow = Math.max(0, state.slow - dt);
    state.boost = Math.max(0, state.boost - dt);
    state.shield = Math.max(0, state.shield - dt);
    state.cooldown = Math.max(0, state.cooldown - dt);
    if (state.recovery > 0) {
      state.recovery = Math.max(0, state.recovery - dt);
      return;
    }
    const throttle = forward < 0 ? 0 : forward > 0 || state.boost ? 1 : .46;
    const power = state.slow ? .4 : state.boost ? 1.4 : 1;
    const acceleration = forward < 0 ? 24 : state.boost ? 16 : 9;
    state.drive += Math.max(-acceleration * dt, Math.min(acceleration * dt, course.speed * state.pace * power * throttle - state.drive));
    state.steer += (side - state.steer) * (1 - Math.exp(-10 * dt));
    const distance = state.drive * dt;
    state.z -= distance;
    state.x -= state.steer * distance * .84;
    state.heading = Math.atan(state.steer * .84);
    if (carTouches(course, state)) {
      reset();
      // Respawn past the stripe, clear of the previous section.
      if (state.next > 1 || course.laps > 1) state.z -= 3;
      state.x = roadX(course, state.z);
      state.boost = 0;
      state.recovery = .75;
      return;
    }
    if (state.z > target.z - 2.4) return;
    if (state.next === course.points.length - 1 && state.lap < course.laps) {
      state.split = state.elapsed;
      state.lap++;
      state.z += course.length;
      state.next = 1;
      return;
    }
  } else {
    const stride = dt * course.speed / (Math.hypot(side, forward) || 1);
    const on = point => Math.abs(state.x - point.x) <= course.width && Math.abs(state.z - point.z) <= course.width;
    // A small grace window lets a late tap still launch from the edge.
    if (state.y === 0 && on(previous)) state.grace = .1;
    else state.grace = Math.max(0,(state.grace || 0)-dt);
    // With gravity 20, a jump lasts one platform spacing at full speed.
    if (jump && state.grace>0) {
      state.y=0;
      state.grace=0;
      state.velocity = 10 * course.gap / course.speed;
    }
    state.x -= side * stride;
    state.z -= forward * stride;
    const wasAbove = state.y >= 0;
    state.velocity -= 20 * dt;
    state.y += state.velocity * dt;
    if (state.y < -3) return reset();
    if (state.y > 0 || !wasAbove || (!on(target) && !on(previous))) return;
    state.y = state.velocity = 0;
    if (!on(target)) return;
  }
  state.next++;
  state.won = state.next === course.points.length;
}
