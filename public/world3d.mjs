import { pathX } from './procedural.mjs';

export const landscapes = {
  snow: { name: 'Ледяная долина', ground: '#95b6d5', tile: '#6c9ac9', edge: '#5776ac', path: '#c4e3fa', sky: '#cdeeff', far: '#7795be', light: '#fff8d3' },
  desert: { name: 'Пески', ground: '#edb76b', tile: '#ffc876', edge: '#a65b38', path: '#ffe2a0', sky: '#ffe2af', far: '#cf874f', light: '#ffeb96' },
  volcano: { name: 'Вулкан', ground: '#57445d', tile: '#ad5a51', edge: '#372837', path: '#83424a', sky: '#ff9565', far: '#e45528', light: '#ffc45b' },
  city: { name: 'Мегаполис', ground: '#445071', tile: '#7d90b5', edge: '#262f56', path: '#63769c', sky: '#91d3ef', far: '#435488', light: '#7affed' },
};

function landscape(world, colors, random, slab, column, star) {
  const { biome, landmark, terrain } = world;
  const ice = biome === 'snow';
  const lava = biome === 'volcano';
  const urban = biome === 'city';
  const stone = colors.edge;
  const trim = ice ? '#efffff' : lava ? '#ff772a' : colors.tile;
  for (let i = 0; i < 32; i++) {
    const angle = i * Math.PI / 16;
    const distance = 19 + random() * 6;
    const x = Math.sin(angle) * distance;
    const z = Math.cos(angle) * distance;
    const h = (terrain === 'peaks' ? 13 : terrain === 'flat' ? 1.4 : 6) * (.5 + random());
    if (urban) {
      const height = 4 + random() * 10;
      slab(3, height, 3, x, height / 2 - .3, z, i % 2 ? stone : colors.far);
      for (let y = 1; y < height; y += 1.65) slab(3.05, .26, 3.05, x, y, z, i % 3 ? colors.light : '#ffae77');
      slab(1.7, .8, 1.7, x, height, z, stone);
    } else {
      if (biome === 'desert' && terrain !== 'peaks') {
        column(13, h * .5, x, h * .25 - .45, z, i % 2 ? stone : colors.far, 5);
        column(5, h * .19, x, h * .595 - .45, z, trim, 4.5);
      } else {
        column(12, h, x, h / 2 - .4, z, i % 2 ? stone : colors.far, lava ? 2 : 0);
      }
      if (ice || lava) column(lava ? 3.4 : 4.3, h * .33, x, h * .84 - .32, z, trim, lava ? 2.1 : 0);
    }
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 7; i++) {
      const x = side * (11.7 + random() * 2);
      const z = i * 3.5 - 11;
      const h = 1.8 + random() * 3;
      if (ice) {
        column(.4, h, x, h / 2, z, '#694955');
        for (let j = 0; j < 3; j++) {
          const y = h * (.52 + j * .23);
          column(h * (.65 - .1 * j), h * .61, x, y, z, '#32617d', 0);
          column(h * (.58 - .1 * j), h * .58, x, y + .22, z, trim, 0);
        }
      } else if (biome === 'desert') {
        column(.53, h * .7, x, h * .35, z, '#508567');
        for (const dir of [-1, 1]) {
          slab(.61, .32, .32, x + dir * .3, h * .31, z, '#508567');
          column(.33, .72, x + dir * .55, h * .31 + .28, z, '#508567');
        }
      } else if (lava || urban) {
        column(1.4, h, x, h / 2, z, stone, .88);
        column(.93, .24, x, h, z, trim);
        star(x, h + .28, z, .33, colors.light);
      }
    }
  }
  const z = -14;
  if (landmark === 'pyramid') {
    for (let i = 0; i < 11; i++) {
      const w = 9 - i * .78;
      slab(w, .66, w, 0, i * .64, z, i === 10 ? colors.light : i % 2 ? trim : colors.path);
    }
    slab(1.4, 2.8, .2, 0, 1, z + 4.5, stone);
  } else if (landmark === 'ruins') {
    for (const x of [-5, -3, -1, 1, 3, 5]) {
      const h = Math.abs(x) === 1 ? 5 : 1 + random() * 3;
      column(1, h, x, h / 2, z, trim);
      slab(1.35, .45, 1.35, x, h, z, stone);
    }
    slab(4, .65, 1.4, 0, 5.4, z, trim);
  } else if (landmark === 'castle' || landmark === 'tower') {
    if (landmark === 'castle') {
      slab(10, 3.8, 2, 0, 1.6, z, trim);
      for (let x = -4; x <= 4; x++) slab(.57, .7, 2, x, 3.7, z, trim);
      slab(1.8, 3, .25, 0, 1.4, z + 1, stone);
    }
    for (const x of landmark === 'tower' ? [0] : [-5, 0, 5]) {
      const height = x ? 5 + random() : 7.5;
      const depth = x ? z + 1 : z - 1;
      column(3, height, x, height / 2, depth, trim, 2.5);
      column(3.7, 3, x, height + 1.5, depth, ice ? '#5068c4' : '#be4542', 0);
      for (let y = height - 1; y > 1; y -= 1.65) slab(.45, .87, .4, x, y, depth + 1.36, colors.light);
      column(.09, 1.3, x, height + 3.45, depth, stone);
      slab(1.15, .66, .1, x + .56, height + 3.8, depth, '#ff6242');
    }
  }
}

const scenery = {
  forest: { far: '#536c58', light: '#fff0c2', path: '#d49c59', sky: '#baf4ec', fogDensity: .026 },
  space: { far: '#141937', light: '#78dfec', path: '#192c56', sky: '#704bbc', fogDensity: .013 },
  ocean: { far: '#345d64', light: '#d8f6cd', path: '#80cbbb', sky: '#19b8ca', fogDensity: .034 },
  candy: { far: '#b080aa', light: '#fff1aa', path: '#ffba92', sky: '#ffdfb1', fogDensity: .024 },
};

export function buildWorld({ B, scene, world, skyOnly, open, scale = 1, theme, title, palette, box, ball, cylinder, ring, place, compact }) {
  const custom = landscapes[world?.biome];
  const colors = { ...palette, ...scenery[theme], ...custom };
  if (open && theme==='forest' && !custom) {
    colors.sky='#8ad9ff';
    colors.far='#9ec6e7';
  }
  if (world?.time === 'night') colors.sky = '#464980';
  if (world?.time === 'dusk') colors.sky = '#ffa075';
  if (world?.weather === 'fog') colors.fogDensity = .058;
  if (custom) {
    colors.fogDensity = world.weather === 'fog' ? .058 : .024;
    theme = 'terrain';
  }
  scene.clearColor = B.Color4.FromHexString(colors.sky + 'ff');
  scene.fogMode = B.Scene.FOGMODE_EXP2;
  scene.fogColor = B.Color3.FromHexString(colors.sky);
  scene.fogDensity = colors.fogDensity / (scale > 1 ? 1.35 : 1);

  let seed = 5381;
  for (const char of title) seed = (Math.imul(seed, 31) + char.codePointAt(0)) >>> 0;
  if (world) seed = world.seed;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  // A camera-centred sky keeps the horizon continuous during a full turn.
  const sky = B.MeshBuilder.CreateSphere('sky', {
    diameter: 150, segments: 32, sideOrientation: B.Mesh.BACKSIDE,
  }, scene);
  sky.infiniteDistance = true;
  sky.isPickable = false;
  sky.applyFog = false;
  const skyMat = new B.StandardMaterial('sky-gradient', scene);
  skyMat.disableLighting = true;
  const texture = new B.DynamicTexture('atmosphere', { width: compact ? 1024 : 2048, height: compact ? 512 : 1024 }, scene, false);
  const ctx = texture.getContext();
  if (compact) ctx.scale(.5, .5);
  const gradient = ctx.createLinearGradient(0, 0, 0, 1024);
  const zenith = { space: '#080d38', forest: '#42bdf8', ocean: '#86fff4', candy: '#9e83ff' };
  if (world?.time === 'night') zenith[theme] = '#090f3b';
  else if (world?.time === 'dusk') zenith[theme] = '#67469a';
  else if (custom) zenith[theme] = '#4294dc';
  gradient.addColorStop(0, zenith[theme]);
  gradient.addColorStop(.4, zenith[theme]);
  const sunset=skyOnly&&!custom&&world?.time==='day'&&(theme==='ocean'||theme==='forest');
  gradient.addColorStop(.49,sunset?'#ffdfaf':colors.sky);
  gradient.addColorStop(.525, colors.sky);
  gradient.addColorStop(.64, world?.time === 'night' ? '#161b40' : colors.far);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 2048, 1024);
  if (theme === 'space' || world?.time === 'night') {
    for (let i = 0; i < 2600; i++) {
      const x = random() * 2048;
      const y = random() * 580;
      ctx.fillStyle = i % 4 ? '#eefaff' : '#ffe5ae';
      ctx.globalAlpha = .35 + random() * .65;
      ctx.fillRect(x, y, 1.2, 1.2);
      if (i % 19 === 0) {
        ctx.fillRect(x - 2, y, 5, 1);
        ctx.fillRect(x, y - 2, 1, 5);
      }
    }
  }
  texture.update();
  skyMat.emissiveTexture = texture;
  sky.material = skyMat;

  if (skyOnly) return;
  const sceneryRoot = new B.TransformNode('world-scenery', scene);
  const slab = (w, h, d, x, y, z, color) => box(w, h, d, x, y, z, color, sceneryRoot);
  const column = (d, h, x, y, z, color, top = d) => cylinder(d, h, x, y, z, color, top, sceneryRoot);
  const sphere = (d, x, y, z, color, glow = false) => ball(d, x, y, z, color, sceneryRoot, glow);
  const circle = (d, t, x, y, z, color) => ring(d, t, x, y, z, color, sceneryRoot);
  const star = (x, y, z, size, color) => sphere(size, x, y, z, color, true);

  if (theme !== 'space') slab(78, .24, 78, 0, -.46, 0, colors.far);
  slab(19.15, .55, 19.15, 0, -.32, 0, palette.edge);
  slab(18.5, .15, 18.5, 0, -.08, 0, palette.ground);

  if (theme === 'space') {
    for (const x of [-7, -3.2, 0, 3.2, 7]) {
      for (let section = 0; section < 5; section++) {
        slab(x === 0 ? 2.44 : 2.7, .016, 3.37, x, .005, section * 3.55 - 7.1,
          x === 0 ? colors.path : '#384775');
      }
    }
    for (const side of [-1, 1]) {
      for (const x of [1.32, 8.7]) {
        slab(.065, .018, 17.8, x * side, .013, 0, colors.light);
      }
      for (let z = -13; z <= 5; z += 4.5) {
        const x = side * 11.1;
        const height = 3.1 + random() * 2.45;
        slab(2.15, height, 2.9, x, height / 2 - .25, z, '#333d63');
        slab(2.3, .24, 3.05, x, height - .22, z, '#536283');
        for (const windowZ of [-.8, .15, 1.1]) {
          slab(.06, .48, .48, x - side * 1.085, height * .71, z + windowZ, colors.light);
          slab(.06, .16, .48, x - side * 1.085, height * .48, z + windowZ, '#ffae49');
        }
        slab(2.23, .09, 3, x, height - .44, z, '#5cdbff');
        if (height > 4) {
          column(.09, 1.2, x, height + .5, z, '#536283');
          star(x, height + 1.1, z, .19, '#ff9254');
        }
      }
    }
    // Tilt the clouds and the rings around the same planetary axis.
    const planet = sphere(7.6, -9, 6.35, -25, '#ec794c');
    planet.rotation.z = -.29;
    for (const [y, color] of [[-.95, '#ffb65c'], [.55, '#ffcf80'], [1.32, '#ff9954']]) {
      const band = circle(2 * Math.sqrt(3.8 ** 2 - y ** 2), .18, -9 + .286 * y, 6.35 + .958 * y, -25, color);
      band.rotation.z = -.29;
    }
    for (const d of [10.1, 10.6, 11.5]) {
      const orbit = circle(d, d === 10.6 ? .42 : .12, -9, 6.35, -25, '#ffdfa1');
      orbit.rotation.set(.16, 0, -.29);
    }
    sphere(3.6, 12, 5, -25, '#49cfff');
    sphere(1.05, 9.6, 6.3, -25, '#eccbff');
    for (let z = -7; z <= 8; z += 3.55) {
      for (const side of [-1, 1]) {
        slab(.63, .008, .11, (world ? pathX(world, z) : 0) + side * .25, .02, z, '#76dfff').rotation.y = -side * .55;
        for (const x of [1.55, 5, 8.44]) {
          slab(.1, .012, 2.98, x * side, .013, z, '#182443');
          for (let i = 0; i < 3; i++) {
            slab(.17, .01, .07, x * side, .02, z - 1 + .18 * i, '#ffae49');
          }
        }
      }
    }
  } else {
    for (let step = 0; step < 13; step++) {
      const z = 8.1 - step * 1.35;
      const x = world ? pathX(world, z) : .75 * Math.sin(step * .46);
      const tile = slab(2.4 + random() * .8, .024, 1.19, x, .009, z,
        step % 3 === 0 ? palette.tile : colors.path);
      tile.rotation.y = world ? Math.atan(pathX(world, z + .5) - pathX(world, z - .5)) : (random() - .5) * .28;
    }
    for (let step = 0; step < 32; step++) {
      const x = (random() - .5) * 17;
      if (Math.abs(x) < 1.9) continue;
      const chip = slab(.15 + random() * .27, .019, .13 + random() * .37,
        x, .006, (random() - .5) * 17, step % 2 ? palette.tile : palette.edge);
      chip.rotation.y = random() * Math.PI;
    }
  }

  for (const side of [-1, 1]) {
    for (const z of [-8, -3, 3, 8]) {
      const x = side * 8.95;
      column(.26, .76, x, .37, z, palette.edge);
      sphere(.27, x, .83, z, colors.light, true);
    }
  }

  if (theme === 'forest') {
    for (let index = 0; index < 24; index++) {
      const side = index % 2 ? 1 : -1;
      const x = side * (11.4 + random() * 14);
      const z = -23 + random() * 32;
      const height = 2.8 + random() * 4.6;
      column(.42, height * .63, x, height * .27, z, '#79544b');
      column(height * .53, height * .8, x, height * .72, z, '#467c68', 0);
      column(height * .37, height * .72, x, height * .95, z, '#639772', 0);
    }
    for (const x of [-3.1, 3.1]) {
      const block = slab(1.15, 3.4, 1.1, x, 1.45, -11.2, '#4e7165');
      block.rotation.z = Math.sign(x) * .08;
      slab(1.55, .28, 1.4, x, 3.18, -11.2, '#7b9b68');
    }
    slab(7.5, .45, .94, 0, 3.38, -11.25, '#6d8270');
    star(-1.3, 2.84, -10.95, .18, colors.light);
    star(1.3, 2.84, -10.95, .18, colors.light);
  } else if (theme === 'ocean') {
    const corals = ['#da827a', '#b26b93', '#daac88', '#8caeb7'];
    for (let index = 0; index < 18; index++) {
      const x = (index % 2 ? 1 : -1) * (10.4 + random() * 10);
      const z = -20 + random() * 27;
      const height = 1.4 + random() * 3.2;
      const color = corals[index % corals.length];
      column(.62, height, x, height / 2 - .22, z, color, .34);
      for (const side of [-1, 1]) {
        column(.36, height * .59, x + .59 * side, height * .55, z, color, .16).rotation.z = side * -.62;
      }
      const bubble = sphere(.2 + random() * .24, x + .5, height * 1.36, z, '#82c7d0', true);
      bubble.scaling.y = 1.12;
    }
  } else if (theme === 'candy') {
    const sweets = ['#eb747b', '#a887d2', '#f2b681', '#8bc6b6'];
    for (let index = 0; index < 14; index++) {
      const x = (index % 2 ? 1 : -1) * (10.2 + random() * 10);
      const z = -22 + random() * 29;
      const height = 2.1 + random() * 3.2;
      column(.25, height, x, height / 2, z, '#fff0d9');
      const sweet = sphere(1.4 + random() * .7, x, height, z, sweets[index % sweets.length]);
      sweet.scaling.z = .47;
      circle(1.02, .11, x, height, z + .37, '#fff0d9').rotation.x = Math.PI / 2;
    }
  }

  if (!world) for (let index = 0; index < 7; index++) {
    const x = (index - 3) * 8.8;
    const height = 3 + random() * 6.5;
    if (theme === 'space') {
      if (index === 3) continue;
      slab(3.5, height, 4.2, x, -1 + height * .3, -18, '#2e3457');
    } else {
      place(B.MeshBuilder.CreatePolyhedron('skyline', { type: 1, size: 2.8 }, scene),
        x, 0, -21 - random() * 4, colors.far, sceneryRoot).scaling.set(2.4, height * .27, 1.7);
    }
  }

  if (theme === 'forest') {
    for (const x of [-10.2, 10.2]) {
      for (let i = 0; i < 5; i++) {
        const z = i * 3.8 - 7;
        const height = .3 + random() * .32;
        column(.12, height, x, height * .42, z, '#ead3ad');
        sphere(.43, x, height, z, i % 2 ? '#f0a768' : '#dc7759').scaling.y = .45;
        column(.8, .14, x + Math.sign(x) * .7, .04, z, '#739775', .65);
      }
    }
    for (const x of [-5, 5]) {
      for (let step = 0; step < 3; step++) {
        slab(1.17 - step * .14, .26, .8, x, .1 + step * .25, -10.8 - step * .38, '#8e9b79');
      }
    }
  } else if (theme === 'space') {
    for (const x of [-10.2, 10.2]) {
      for (const z of [-8, -4, 0, 4, 8]) {
        slab(.16, 1.05, .24, x, .45, z, '#6d7f9f');
        slab(.26, .075, 3.6, x, .93, z - 1.8, '#45577d');
        sphere(.17, x, 1.04, z, colors.light, true);
      }
    }
    for (const x of [-4.6, 4.6]) {
      column(1.15, 2.95, x, 1.4, -11.2, '#4e5e81', .85);
      circle(1.14, .1, x, 2.21, -11.2, colors.light);
    }
  } else if (theme === 'ocean') {
    for (const x of [-5.7, 5.7]) {
      column(1.5, 2.9, x, 1.36, -12, '#7fa8aa', 1.15);
      slab(1.66, .32, 1.6, x, 2.83, -12, '#a4c4bd');
      sphere(.6, x, 3.22, -12, '#f1f0be', true);
    }
    for (const x of [-10.4, 10.4]) {
      for (let i = 0; i < 5; i++) {
        const stem = column(.3, 1 + random() * .7, x + (i % 2) * .45, .55, i * 3 - 7, '#559f8d', .06);
        stem.rotation.z = .3 * Math.sin(i);
      }
    }
  } else if (!custom) {
    for (const x of [-10.1, 10.1]) {
      for (let i = 0; i < 5; i++) {
        const z = i * 3.6 - 7.2;
        cylinder(.58, .48, x, .18, z, '#bd8d69', .83, sceneryRoot);
        sphere(.88, x, .53, z, i % 2 ? '#eb979d' : '#f6d8b1').scaling.y = .62;
        sphere(.16, x, .8, z, '#c66881');
      }
    }
  }

  if (!custom && theme !== 'space') {
    const forest = theme === 'forest';
    const ocean = theme === 'ocean';
    for (let i = 0; i < 48; i++) {
      const x = (i % 2 ? 1 : -1) * (2 + random() * 7);
      const z = random() * 17 - 8.5;
      if (forest) {
        for (const side of [-1, 1]) {
          column(.09, .27, x + side * .06, .12, z, '#96db52', 0).rotation.z = -side * .52;
        }
        if (i % 3 === 0) {
          for (let p = 0; p < 5; p++) {
            const angle = p * Math.PI * .4;
            sphere(.11, x + Math.cos(angle) * .09, .21, z + Math.sin(angle) * .09, '#fffbe3');
          }
          sphere(.13, x, .24, z, '#ffb737');
        }
      } else if (ocean) {
        sphere(.17, x, .03, z, '#abddd1').scaling.set(1.7, .45, 1);
        if (i % 4 === 0) {
          for (let p = 0; p < 5; p++) {
            const angle = p * Math.PI * .4;
            const ray = sphere(.14, x + Math.sin(angle) * .11, .065, z + Math.cos(angle) * .11, '#ff8754');
            ray.scaling.set(.76, .51, 2.4);
            ray.rotation.y = angle;
          }
        }
      } else {
        const sprinkle = slab(.28, .06, .09, x, .036, z, ['#fff0c1', '#52edcf', '#ff5086'][i % 3]);
        sprinkle.rotation.y = random() * Math.PI;
      }
    }
    for (let i = 0; i < 9; i++) {
      if (world && world.landmark !== 'none' && Math.abs(i - 4) <= 1) continue;
      const x = (i - 4) * 5;
      if (forest) {
        const h = 2.7 + random() * 4;
        column(.58, h, x, h / 2, -15, '#804632');
        for (let j = -1; j <= 1; j++) {
          sphere(3.9, x + j * 1.3, h - Math.abs(j), -15, j ? '#36965d' : '#8dcf4b');
        }
      } else {
        const h = i === 4 ? 5 : 2 + random() * 2;
        column(3, h, x, h / 2, -16, ocean ? '#87dcd5' : '#ffabb9');
        column(3.4, .44, x, h, -16, '#fff0c1');
        column(3.4, 2.6, x, h + 1.45, -16, ocean ? '#3564ac' : '#e64486', .12);
        star(x, h + 2.82, -16, .43, '#ffcc51');
        for (const offset of [-.54, .54]) {
          slab(.4, .81, .21, x + offset, h - .9, -14.62, ocean ? '#225485' : '#a05591');
        }
      }
    }
  }

  if (world) landscape(world, colors, random, slab, column, star);
  if (scale > 1) {
    if (world.biome === 'snow' || (!custom && theme === 'forest')) {
      for (const side of [-1, 1]) {
        for (let i = 0; i < 15; i++) {
          const x = side * (9.85 + random() * 2.4);
          const z = -13 + i * 1.72;
          const h = 2.8 + random() * 4;
          column(.26, h, x, h / 2, z, '#614135');
          for (let j = 0; j < 3; j++) {
            column(h * (.46 - j * .07), h * .54, x, h * (.52 + j * .22), z, '#286259', 0);
            if (custom) column(h * (.4 - j * .07), h * .51, x, h * (.57 + j * .22), z, '#e3faff', 0);
          }
        }
      }
    }
    // A chain of small trail lights stays below the avatar and clear of collision volumes.
    for (let i = 0; i < 24; i++) {
      const z = i * .65 - 7.5;
      const x = pathX(world, z) + (i % 2 ? 1 : -1) * 1.45;
      column(.15, .29, x, .14, z, palette.edge);
      star(x, .32, z, .14, colors.light);
    }
  }
  const surfaces = new Map();
  for (const mesh of sceneryRoot.getChildMeshes()) {
    if (!surfaces.has(mesh.material)) surfaces.set(mesh.material, []);
    surfaces.get(mesh.material).push(mesh);
  }
  for (const group of surfaces.values()) {
    const surface = group.length > 1 ? B.Mesh.MergeMeshes(group, true, true) : group[0];
    if (!surface) continue;
    surface.parent = sceneryRoot;
    surface.isPickable = false;
    surface.position.x *= scale;
    surface.position.z *= scale;
    surface.scaling.set(scale * surface.scaling.x, Math.sqrt(scale) * surface.scaling.y, scale * surface.scaling.z);
    surface.position.y *= Math.sqrt(scale);
    surface.freezeWorldMatrix();
  }

  const air = new B.TransformNode('world-motion', scene);
  const falling = ['snow', 'rain'].includes(world?.weather);
  const count = falling ? (compact ? 14 : 32) : compact ? 6 : 12;
  const particles = [];
  for (let i = 0; i < count; i++) {
    const side = i % 2 ? 1 : -1;
    const x = side * (falling ? random() * 9 : 4.8 + random() * 6.8);
    const y = .4 + random() * 2.3;
    const z = random() * 19 - 12;
    const diameter = theme === 'ocean' ? .12 + random() * .14 : .065 + random() * .09;
    const mesh = world?.weather === 'rain' ? box(.026, .43, .026, x, y, z, '#bdeaff', air, true)
      : ball(diameter, x, y, z, falling ? '#ffffff' : colors.light, air, true);
    mesh.isPickable = false;
    particles.push({ mesh, x: x * scale, y, z: z * scale, phase: random() * 8 });
  }
  const traveler = new B.TransformNode('world-traveler', scene);
  if (theme === 'space') {
    box(1.06, .55, .66, 0, 0, 0, '#d7e4f2', traveler);
    for (const side of [-1, 1]) {
      box(.67, .075, .51, side * .89, 0, 0, '#78b6e4', traveler);
    }
    ball(.21, 0, .34, 0, colors.light, traveler, true);
  } else {
    const isOcean = theme === 'ocean';
    const body = ball(.72, 0, 0, 0, isOcean ? '#ffb47b' : '#fff1be', traveler);
    body.scaling.set(1.65, .56, .57);
    for (const side of [-1, 1]) {
      const fin = ball(.46, -.19, 0, side * .34, isOcean ? '#e78179' : '#f5ad75', traveler);
      fin.scaling.set(.9, .16, 1.8);
      fin.rotation.y = side * -.47;
    }
    ball(.16, .43, .06, -.15, '#523f4b', traveler);
    ball(.16, .43, .06, .15, '#523f4b', traveler);
  }
  for (const mesh of traveler.getChildMeshes()) mesh.isPickable = false;
  const travelerHeight = { forest: 3.8, ocean: 3.1, candy: 4.5, space: 4.3, terrain: 4.6 }[theme];
  traveler.position.set(-4, travelerHeight, -11);

  return time => {
    for (const { mesh, x, y, z, phase } of particles) {
      mesh.position.x = x + Math.sin(time * .65 + phase) * .6;
      mesh.position.z = z + Math.cos(time * .45 + phase) * .5;
      mesh.position.y = falling ? 7 - (time * (world.weather === 'snow' ? 1.3 : 7) + phase) % 7
        : theme === 'ocean' ? y + (time * .45 + phase) % 4
        : y + Math.sin(time + phase) * .32;
    }
    const turn = time * .24;
    traveler.position.set(Math.sin(turn) * 11, travelerHeight + Math.sin(time * .73) * .43,
      -13 + Math.cos(turn) * 2.4);
    traveler.rotation.y = Math.atan2(Math.sin(turn) * 2.4, Math.cos(turn) * 11);
    traveler.rotation.z = Math.sin(time * .8) * .12;
  };
}
