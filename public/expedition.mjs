// Simulation shared by generation, the player and route tests. +Z points south.
export const tileSize = 48;
export const isFrontier = game => ['expedition', 'flight'].includes(game.template);

export function sample(seed, x, z, salt = 0) {
  let n = seed ^ Math.imul(x, 1597334677) ^ Math.imul(z, 3812015801) ^ Math.imul(salt, 2654435761);
  n = Math.imul(n ^ n >>> 16, 0x7feb352d);
  n = Math.imul(n ^ n >>> 15, 0x846ca68b);
  return ((n ^ n >>> 16) >>> 0) / 4294967296;
}

export function planRegion(game) {
  const {world, difficulty, template} = game;
  const flight = template === 'flight';
  const seed = world.seed;
  const phase = sample(seed, 1, 2) * Math.PI * 2;
  const curvature = world.route === 'straight' ? 0 : world.route === 'arc' ? .027 : .049;
  const width = 8 + 6 * sample(seed, 2, 1);
  const road = z => width * (Math.sin(phase + curvature*z) - Math.sin(phase));
  const relief = world.terrain === 'flat' ? .45 : world.terrain === 'peaks' ? 6 : 2.8;
  const bank = seed & 1 ? 1 : -1;
  const river = z => road(z) + bank * (16 + 4*Math.sin(z*.083 + phase));
  const height = (x,z) => {
    const dist = Math.abs(x-road(z));
    const hills = Math.sin(.104*x+phase) * Math.cos(.083*z-phase) + .55*Math.sin(.126*z+.042*x+phase);
    const depth = Math.max(0, 1 - Math.abs(x-river(z))/6);
    const ridge = Math.max(0,1-Math.abs(dist-40)/16);
    const peaks = ridge * relief * (1.72+1.6*Math.abs(Math.sin(.13*z+phase))+.35*Math.cos(.42*x));
    return peaks + 1.35 + .52*Math.sin(z*.063+phase) + Math.min(1,dist/25)*relief*(.86+.68*hills) - depth*(3.7+relief);
  };
  const challenge = {easy:0,normal:1,hard:2}[difficulty];
  const interval = (flight ? 65 : 42) + challenge*8;
  const stops = Array.from({length:game.count}, (_,i) => {
    const z = -((flight ? 29 : 18) + i*interval + Math.floor(sample(seed, i, 3)*6));
    return {x:road(z), z, y:flight ? altitude(z) : height(road(z),z)};
  });
  function altitude(z) { return 16 + relief + 2.8*Math.sin(.063*z + phase); }
  return {seed, flight, challenge, altitude, road, river, bank, height, stops, world,
    style:world.biome === 'native' ? game.theme : world.biome,
    speed:(flight ? 8 : 3.7) + game.speed*(flight ? 1.9 : .9)};
}

// Consecutive IDs remain stable when neighbouring terrain unloads.
export function activeTiles(x,z,radius) {
  const tiles=[];
  const a=Math.floor(x/tileSize), b=Math.floor(z/tileSize);
  for(let dx=-radius;dx<=radius;dx++) for(let dz=-radius;dz<=radius;dz++)
    tiles.push({a:a+dx,b:b+dz,key:(a+dx)+':'+(b+dz)});
  return tiles;
}

export function decorations(plan,a,b) {
  const points=[];
  for (let i=0;i<36;i++) {
    const rand = salt => sample(plan.seed,a,b,i*5+salt);
    const x = a*tileSize + (i%6+.22+rand(1)*.56)*8;
    const z = b*tileSize + (Math.floor(i/6)+.22+rand(2)*.56)*8;
    const reach = Math.abs(x-plan.road(z));
    if (reach < 6.4 || Math.abs(x-plan.river(z)) < 5) continue;
    const density = plan.world.layout === 'perimeter' ? .25 : plan.world.layout === 'trail' ? .7 : .49;
    const near = reach < 14;
    if (rand(3) > (near ? density+.14 : .45)) continue;
    const group = near && rand(4)<density*.63 ? 'village' : rand(4)<.72 ? 'trees' : 'rocks';
    points.push({x,z,group,roll:rand(0),scale:.74+.48*rand(3),y:plan.height(x,z)});
  }
  return points;
}

export function startJourney(plan) {
  return {x:0,z:0,y:plan.flight ? plan.altitude(0) : plan.height(0,0),yaw:0,
    speed:0, climb:0, lift:0, next:0, bank:0, landed:0, elapsed:0};
}

export function stepJourney(plan,s,turn,move,jump,dt) {
  const {flight} = plan;
  s.elapsed += dt;
  s.yaw += turn*dt*(flight ? 1.36 : 2.35);
  s.bank += (turn-s.bank)*(1-Math.exp(-7*dt));
  const desired = move*plan.speed*(move<0 ? .55 : 1);
  s.speed += (desired-s.speed)*(1-Math.exp(-(flight ? 3.8 : 10)*dt));
  s.x -= Math.sin(s.yaw)*s.speed*dt;
  s.z -= Math.cos(s.yaw)*s.speed*dt;
  if (flight) {
    const clearance = plan.height(s.x,s.z)+9;
    s.y += (Math.max(clearance,plan.altitude(s.z))-s.y)*(1-Math.exp(-6*dt));
    s.y = Math.max(s.y,clearance-1.5);
  } else {
    if(jump && s.lift===0) s.climb=7;
    s.climb -= 19*dt;
    s.lift = Math.max(0,s.lift+s.climb*dt);
    s.landed = Math.max(0,s.landed-dt);
    if(!s.lift) {
      if(s.climb < -3) s.landed=.18;
      s.climb=0;
    }
    s.y=plan.height(s.x,s.z)+s.lift;
  }
  const point=plan.stops[s.next];
  if(!point) return;
  if(flight){
    const crossed=(s.z-point.z)*(s.z+Math.cos(s.yaw)*s.speed*dt-point.z)<=0 && Math.abs(s.speed)>.01;
    if(crossed && Math.hypot(s.x-point.x,s.y-point.y)<(4.9-plan.challenge*.65)*(plan.ringRadius??1)) s.next++;
  } else if(Math.hypot(s.x-point.x,s.z-point.z)<2.8) s.next++;
}

export function validRoute(plan) {
  return plan.stops.every((stop,i,all) => Number.isFinite(stop.x+stop.y+stop.z)
    && stop.z < (all[i-1]?.z ?? 0)-12
    && Math.abs(plan.road(stop.z)-stop.x)<1
    && Math.abs(plan.river(stop.z)-stop.x)>8
    && (!plan.flight || stop.y>plan.height(stop.x,stop.z)+10));
}
