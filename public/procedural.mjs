// Persist only bounded scene parameters. Geometry is rebuilt locally on replay.
const choices = {
  biome: { snow: /снеж|(?<!без )снег|ледян|зим|мороз/iu,
    desert: /пустын|песоч|бархан|егип/iu, volcano: /лав[аеуы]|вулкан|огнен/iu, city: /город|небоскр|мегапол/iu, native: /лес|космос|океан|сладк/iu },
  landmark: { castle: /замок|замк|крепост/iu, pyramid: /пирамид/iu, tower: /башн|маяк/iu,
    ruins: /руин|развалин|храм/iu, none: /без построек/iu },
  time: { night: /ноч|лунн/iu, dusk: /закат|вечер|рассвет/iu, day: /дн[её]м|днев|утр[оа]|солнеч/iu },
  weather: { clear: /ясн|без (дождя|снега|тумана)/iu, rain: /дожд|лив[ен]/iu, snow: /снегопад|метел|падает снег/iu, fog: /туман/iu },
  route: { winding: /извил|змейк|петля/iu, straight: /прям[аоу]/iu, arc: /дуг|обход/iu },
  layout: { trail: /троп|дорог|путь/iu, perimeter: /краям|периметр|кругу/iu, scattered: /разброс|спряч|по всей/iu },
  terrain: { peaks: /горн|гор(?:ы|ах|ами|ам|у)(?!\p{L})|скал/iu, flat: /равнин|плоск/iu, hills: /холм/iu },
};

export const worldSchema = {
  type: 'object', additionalProperties: false, required: Object.keys(choices),
  properties: Object.fromEntries(Object.entries(choices).map(([field, variants]) =>
    [field, { type: 'string', enum: Object.keys(variants) }])),
};

export function parseWorld(value) {
  if (!value || !Number.isInteger(value.seed) || value.seed < 0 || value.seed > 0xffffffff) return null;
  const world = { seed: value.seed };
  for (const field of worldSchema.required) {
    if (!worldSchema.properties[field].enum.includes(value[field])) return null;
    world[field] = value[field];
  }
  return world;
}

export function promptSeed(prompt) {
  let seed = 2166136261;
  for (const char of prompt.trim().toLowerCase().replace(/\s+/gu, ' ')) {
    seed = Math.imul(seed ^ char.codePointAt(0), 16777619);
  }
  return seed >>> 0;
}

export function demoWorld(prompt, current) {
  const seed = current?.seed ?? promptSeed(prompt);
  const world = current ? { ...current } : {
    seed, biome: 'native', landmark: 'none', time: 'day', weather: 'clear',
    route: ['winding', 'arc', 'straight'][seed % 3],
    layout: ['scattered', 'trail', 'perimeter'][(seed >>> 6) % 3], terrain: 'hills',
  };
  for (const [field, variants] of Object.entries(choices)) {
    const match = Object.keys(variants).find(key => variants[key].test(prompt));
    if (match) world[field] = match;
  }
  if (/без снега/iu.test(prompt) && world.biome === 'snow') world.biome = 'native';
  return world;
}

export function pathX(world, z) {
  const direction = world.seed % 2 ? 1 : -1;
  const t = Math.PI * Math.max(-1, Math.min(1, z / 7.5));
  if (world.route === 'straight') return 0;
  return direction * (world.route === 'arc' ? 3.2 * Math.cos(t / 2) : 2.5 * Math.sin(t));
}

export function populate(level, world) {
  let state = world.seed;
  const random = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  // Disjoint cells leave a walkable gap even at maximum density.
  const cells = [];
  for (const z of [-5, -2.5, 0, 2.5, 5]) {
    for (const x of [-6, -3, 0, 3, 6]) {
      const distance = Math.abs(x - pathX(world, z));
      const bias = world.layout === 'trail' ? distance :
        world.layout === 'perimeter' ? 8 - Math.hypot(x, z) : 0;
      cells.push({ x: x + random() * .52 - .26, z: z + random() * .2 - .1,
        score: bias + random() * 3, block: distance + random() * 5 });
    }
  }
  const assign = (target, cell) => Object.assign(target, { x: cell.x, z: cell.z });
  // Keep the editor's boat, portal, centre and side drop zones free.
  const available = cells.filter(cell => ![[-7, 1.8], [2.6, -7.3], [0, 0], [7, 0], [-7, -3.2]]
    .some(([x, z]) => Math.hypot(cell.x - x, cell.z - z) < 2.2));
  const blocks = available.filter(cell => !level.patrols.length || Math.abs(cell.z) < .2 || Math.abs(cell.z) > 4.8)
    .sort((a, b) => b.block - a.block).slice(0, 6);
  const finds = available.filter(cell => !blocks.includes(cell)).sort((a, b) => a.score - b.score);
  level.items.forEach((item, i) => assign(item, finds[i]));
  level.obstacles.forEach((obstacle, i) => {
    assign(obstacle, blocks[i]);
    if (world.biome !== 'native') obstacle.kind = world.biome === 'snow' ? 'crystal' : 'rock';
  });
  level.patrols.forEach((lane, i) => {
    lane.z = (i ? -1 : 1) * (3.15 + random() * .35);
    lane.phase = random() * 2;
  });
}
