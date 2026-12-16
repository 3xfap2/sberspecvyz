import { createRun } from './season.mjs';
import { districtAnimal, districtHeight } from './districts.mjs';
import { dragon, panorama } from './sky-art.mjs';
import { programScene, castFor } from './program3d.mjs';
import { scenic } from './scenic.mjs';
import { loadModels, animateHero, heroAsset } from './models.mjs';
import { isFrontier, planRegion } from './expedition.mjs';
import { sceneKit } from './terrain3d.mjs';
import { expeditionScene } from './expedition3d.mjs';
import { valleyWorld, valleyUI } from './valley3d.mjs';
import { puzzleScene, survivalScene } from './challenge3d.mjs';
import { courseScene } from './course3d.mjs';
import {
  advance, beginLevel, radius, boat, difficultyLabels, guardStateAt,
  hasBoat, itemLabels, playableLevel, modeLabels, obstacleLabels, themes,
} from './level.mjs';
import { createQuestCamera } from './quest-camera.mjs';
import { buildWorld, landscapes } from './world3d.mjs';

let library;
function loadBabylon() {
  library ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = new URL('./vendor/babylon.js', import.meta.url);
    script.onload = () => resolve(globalThis.BABYLON);
    script.onerror = () => {
      library = undefined;
      script.remove();
      reject(new Error('Не удалось загрузить 3D-движок.'));
    };
    document.head.appendChild(script);
  });
  return library;
}

const heroColors = { fox: '#df7246', robot: '#f1f7ff', crab: '#e26762', cat: '#dbb074' };
const keyMap = { arrowup: 'up', w: 'up', ц: 'up', arrowdown: 'down', s: 'down', ы: 'down',
  arrowleft: 'left', a: 'left', ф: 'left', arrowright: 'right', d: 'right', в: 'right' };

export async function playGame(options) {
  const {game,signal,world,status}=options;
  const program=game.program&&createRun(game);
  if(program&&world){
    try{await world.restore(program);}
    catch{
      status.textContent='Изменились правила игры. Нажми «Сыграть заново».';
      return {objects:[]};
    }
    if(signal.aborted)return;
  }
  let stage;
  function showStage(){
    stage?.abort();
    if(signal.aborted)return;
    stage=new AbortController();
    const round=program?.index;
    return renderGame({...options,game:program?.stage??game,program,signal:stage.signal,
      onPreview:round?null:options.onPreview,onAdvance:()=>{
        status.textContent='Переходим к следующему этапу…';
        showStage()?.catch(()=>{if(!signal.aborted)status.textContent='Этап не загрузился. Открой игру заново.';});
      }});
  }
  signal.addEventListener('abort',()=>stage?.abort(),{once:true});
  return showStage();
}

async function renderGame({ art, sprites, program, onAdvance, canvas, controls, viewPicker, mouseLock, status, goal, game, signal, onSelect, onPreview, travel, cue, saveId, restart, world }) {
  const B = await loadBabylon();
  if (signal.aborted) return;
  const palette = { ...themes[game.theme], ...landscapes[game.world?.biome] };
  const level = playableLevel(game);
  const plan = isFrontier(game) ? planRegion(game) : null;
  const round=program?.index;
  const arcade = !!program || !!plan || ['race', 'islands', 'survival', 'puzzle'].includes(game.template);
  if (arcade) {
    level.items = [];
    level.obstacles = [];
    level.patrols = [];

  }
  const state = beginLevel(level);
  const remember=world&&!arcade&&!level.adventure&&!game.sector;
  if(remember&&world.state.resume){
    const {found,companion,elapsed}=world.state.resume;
    state.found=new Set(found);state.companion=companion;state.elapsed=elapsed??0;
  }
  let savedCount=state.found.size,savedCompanion=state.companion;
  const border = radius * level.scale;
  let edge = null;
  if (travel?.entrance) {
    state.x = -travel.entrance.x * (border - 2);
    state.z = -travel.entrance.z * (border - 2);
    state.found = new Set(travel.found);
  }
  const compact = matchMedia('(pointer: coarse)').matches || navigator.deviceMemory <= 4;
  const engine = new B.Engine(canvas, !compact, { preserveDrawingBuffer:false, stencil:false });
  if (compact) engine.setHardwareScalingLevel(1.2);
  const scene = new B.Scene(engine);
  const hex = color => B.Color3.FromHexString(color);
  const vector = (x, y, z) => new B.Vector3(x, y, z);
  scene.clearColor = B.Color4.FromHexString(palette.sky + 'ff');
  scene.ambientColor = hex(palette.fog);
  const camera = new B.FreeCamera('view', vector(0, 18, 19), scene);
  camera.setTarget(vector(0, 0, 0));
  camera.minZ = .1;
  camera.maxZ = level.adventure ? 190 : 95;
  scene.activeCamera = camera;
  const view = arcade ? null : createQuestCamera({ B, camera, canvas, viewPicker, mouseLock, level, signal });
  const fill = new B.HemisphericLight('soft-sky', vector(0, 1, .2), scene);
  fill.groundColor = hex('#343951');
  fill.intensity = game.world?.time === 'night' ? .4 : game.world?.biome === 'snow' ? .42 : .64;
  const sun = new B.DirectionalLight('sun', vector(-.7, -1, -.4), scene);
  sun.intensity = game.world?.time === 'night' ? .32 : .73;
  sun.diffuse = hex(game.world?.time === 'dusk' ? '#ffa96b' : game.world?.time === 'night' ? '#95adff' : game.theme === 'ocean' ? '#b5ffff' : '#fff1db');
  const rim = new B.DirectionalLight('rim', vector(.5, -.26, 1), scene);
  rim.diffuse = hex(game.theme === 'space' ? '#769aff' : '#ffdab3');
  rim.intensity = .58;

  const ids = level.adventure ? ['pine','oak','grove','rock','castle','mill','house','peak']
    : !arcade && game.theme==='forest' && game.world?.biome==='native' ? ['pine','oak'] : [];
  if (game.template==='islands' && game.world.biome==='snow') ids.push('peak');
  const region = plan || (program?.radius>18 && {world:game.world,seed:game.world.seed,style:game.world.biome==='native'?game.theme:game.world.biome});
  const kit = region && sceneKit(region, compact);
  if (kit) ids.push(...Object.values(kit).flat());
  const cast=program&&castFor(program,game.cast);
  if (program) ids.push(...program.assets,...[...cast.values()].filter(id=>id.startsWith('hero_')));
  const city=program&&(game.world.biome==='city'||[...program.assets].some(id=>id.startsWith('city_')));
  const elevation=program?.radius>18?districtHeight(game.world,program,city):()=>0;
  const animal=program?.radius>18 && districtAnimal(region.style,program);
  if(animal)ids.push(animal);
  const custom=art&&/^[0-7]{144}$/.test(art)&&/[1-7]/.test(art)&&!['puzzle','race'].includes(game.template);
  const winged=!custom&&game.hero==='dragon'&&game.template!=='puzzle';
  const asset = winged || custom || game.template === 'puzzle' ? null : heroAsset(game.hero);
  if (asset) ids.push(asset);
  const model = await loadModels(B,scene,[...new Set(ids)],signal);
  if (signal.aborted) { scene.dispose(); engine.dispose(); return; }
  const shaders = new Map();
  function material(color, luminous = false) {
    const id = color + luminous;
    if (!shaders.has(id)) {
      const shade = new B.StandardMaterial(id, scene);
      shade.diffuseColor = hex(color);
      shade.specularColor = new B.Color3(.15, .16, .18);
      if (luminous) shade.emissiveColor = hex(color).scale(arcade ? .94 : .68);
      shaders.set(id, shade);
    }
    return shaders.get(id);
  }
  function place(mesh, x, y, z, color, parent, luminous) {
    mesh.position.copyFromFloats(x, y, z);
    mesh.material = material(color, luminous);
    if (parent) mesh.parent = parent;
    return mesh;
  }
  const box = (w, h, d, x, y, z, color, parent, luminous) => place(
    B.MeshBuilder.CreateBox('block', { width: w, height: h, depth: d }, scene), x, y, z, color, parent, luminous);
  const ball = (size, x, y, z, color, parent, luminous) => place(
    B.MeshBuilder.CreateSphere('sphere', { diameter: size, segments: compact ? 7 : 12 }, scene), x, y, z, color, parent, luminous);
  const cylinder = (d, h, x, y, z, color, top = d, parent) => place(
    B.MeshBuilder.CreateCylinder('column', { diameterBottom: d, diameterTop: top, height: h, tessellation: 12 }, scene),
    x, y, z, color, parent);
  const ring = (d, t, x, y, z, color, parent) => place(
    B.MeshBuilder.CreateTorus('ring', { diameter: d, thickness: t, tessellation: 24 }, scene),
    x, y, z, color, parent, true);

  const animateWorld = buildWorld({
    B, scene, scale: level.scale, open:!!plan, skyOnly: arcade || level.adventure, world: game.world, theme: game.theme, title: game.title, palette, box, ball, cylinder, ring, place, compact,
  });
  const shadowMaterial = new B.StandardMaterial('contact-shadow', scene);
  shadowMaterial.diffuseColor = hex('#222236');
  shadowMaterial.disableLighting = true;
  const fade = new B.DynamicTexture('soft-falloff', 128, scene, false);
  const ctx = fade.getContext();
  const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  gradient.addColorStop(0, 'white');
  gradient.addColorStop(.46, 'rgba(255,255,255,.62)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 128, 128);
  fade.update();
  shadowMaterial.opacityTexture = fade;
  shadowMaterial.alpha = .56;
  function contactShadow(size, x, z) {
    const mesh = B.MeshBuilder.CreateDisc('contact-shadow', { radius: size * 1.65, tessellation: 18 }, scene);
    mesh.rotation.x = Math.PI / 2;
    mesh.position.set(x, .027, z);
    mesh.isPickable = false;
    mesh.material = shadowMaterial;
    return mesh;
  }
  const selectable = new Map();
  function register(point, root, label) {
    if (!onSelect || !point.objectId) return;
    for (const mesh of root.getChildMeshes()) mesh.metadata = { objectId: point.objectId };
    selectable.set(point.objectId, { point, label });
  }
  function obstacle(point) {
    const root = new B.TransformNode(point.objectId || 'scenery', scene);
    root.position.set(point.x, 0, point.z);
    const kind = point.kind ?? (game.theme === 'forest' ? 'tree' : 'crystal');
    cylinder(1.48, .16, 0, .06, 0, palette.edge, 1.48, root);
    if (kind === 'tree') {
      const tree = model(point.objectId?.endsWith('0') ? 'oak' : 'pine',0,.12,0,.53);
      if (tree) {
        tree.root.parent = root;
        register(point,root,obstacleLabels[kind]);
        return;
      }
      cylinder(.36, 1.3, 0, .65, 0, '#795746', .36, root);
      cylinder(1.65, 1.45, 0, 1.35, 0, '#3f8965', 0, root);
      cylinder(1.18, 1.22, 0, 2.03, 0, '#71ae76', 0, root);
    } else if (kind === 'rock') {
      const rock = place(B.MeshBuilder.CreatePolyhedron('rock', { type: 2, size: .82 }, scene),
        0, .44, 0, '#89919c', root);
      rock.scaling.y = .74;
    } else {
      const hues = game.world?.biome === 'snow' ? ['#389beb', '#77ddff', '#edffff'] : {
        space: ['#7749e9', '#b17aff', '#64eaff'],
        ocean: ['#e45779', '#ff9778', '#ffdaa4'],
        candy: ['#df4384', '#ff84b4', '#ffdfbe'],
        forest: ['#148575', '#4ace90', '#b9f773'],
      }[game.theme];
      for (const side of [-1, 0, 1]) {
        const h = side ? .68 + side * .17 : 1.36;
        const d = side ? .43 : .86;
        const x = side * .48;
        const z = side ? .23 : -.09;
        const shard = new B.TransformNode('shard', scene);
        shard.parent = root;
        shard.position.set(x, .12, z);
        shard.rotation.z = side * -.32 + .09;
        for (const [bottom, top, height, y, color] of [
          [d * .8, d, h, h / 2, hues[0]],
          [d, 0, d * .72, h + d * .36, hues[1]],
        ]) {
          place(B.MeshBuilder.CreateCylinder('facet', {
            diameterBottom: bottom, diameterTop: top, height, tessellation: 6,
          }, scene).convertToFlatShadedMesh(), 0, y, 0, color, shard);
        }
        if (!side) ring(d * .83, .052, 0, .13, 0, hues[2], shard);
      }
      ring(1.38, .046, 0, .14, 0, hues[2], root);
    }
    register(point, root, obstacleLabels[kind]);
  }
  level.obstacles.forEach(point => {
    contactShadow(.86, point.x, point.z);
    obstacle(point);
  });
  const valley = level.adventure && valleyWorld({B,scene,model,box,ball,cylinder,ring,material,game,level,compact,contactShadow,fade});
  if (!arcade && !level.adventure && hasBoat(game.theme, game.world)) {
    const hull = ball(1, boat.x * level.scale, .28, boat.z * level.scale, '#a35f42');
    hull.scaling.set(1.15, .55, 2.65);
    const deck = ball(1, boat.x * level.scale, .48, boat.z * level.scale, '#f2bb75');
    deck.scaling.set(.94, .13, 1.96);
    cylinder(.07, 1.8, boat.x * level.scale, 1.25, boat.z * level.scale, '#74472f');
    const sail = place(B.MeshBuilder.CreatePolyhedron('sail', { type: 0, size: .68 }, scene),
      boat.x * level.scale + .21, 1.45, boat.z * level.scale, '#fff3ce');
    sail.scaling.set(.85, 1.3, .25);
  }

  const exit = new B.TransformNode('destination', scene);
  exit.position.set(level.exit.x, 0, level.exit.z);
  cylinder(2.95, .25, 0, .08, 0, palette.edge, 2.7, exit);
  cylinder(2.55, .12, 0, .19, 0, palette.tile, 2.45, exit);
  ring(2.81, .085, 0, 1.52, 0, palette.accent, exit).rotation.x = Math.PI / 2;
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6;
    box(.16, .37, .25, Math.sin(a) * 1.33, 1.52 + Math.cos(a) * 1.33, 0,
      i % 3 ? palette.edge : '#ff9b32', exit).rotation.z = -a;
  }
  const gate = ring(2.5, .18, 0, 1.52, 0, '#a9b5b1', exit);
  gate.rotation.x = Math.PI / 2;
  for (const x of [-1.55, 1.55]) {
    box(.32, 2.28, .36, x, 1.1, 0, palette.edge, exit);
    box(.18, 1.66, .07, x, 1.2, .22, palette.tile, exit);
    ball(.32, x, 2.36, 0, palette.accent, exit, true);
  }
  let friend, trail;
  const steps = [];
  if (game.mission === 'rescue') {
    friend = new B.TransformNode('friend',scene);
    friend.position.copyFrom(exit.position);
    ball(.68,0,.62,0,'#fdda8d',friend);
    ball(.67,0,1.04,0,'#f7be76',friend);
    for(const side of [-1,1]){
      ball(.22,side*.26,1.32,0,'#d57f5b',friend);
      ball(.1,side*.14,1.1,.29,'#30304b',friend);
    }
    ball(.18,0,.98,.3,'#493044',friend);
    if(game.escort) {
      trail = ring(2.26,.14,level.start.x,.09,level.start.z,'#6bf6fe');
      trail.setEnabled(false);
    }
  }
  const isPatrol = level.mode === 'patrol';
  exit.setEnabled(!arcade && !level.adventure && (isPatrol || game.mission !== 'collect'));
  const opening = B.MeshBuilder.CreateDisc('portal-light', { radius: 1.18, tessellation: 48 }, scene);
  opening.parent = exit;
  opening.position.set(0, 1.52, -.15);
  opening.isPickable = false;
  const energy = new B.StandardMaterial('portal-energy', scene);
  energy.disableLighting = true;
  energy.backFaceCulling = false;
  energy.emissiveColor = hex('#54ffef');
  energy.opacityTexture = fade;
  opening.material = energy;
  function setPortalReady(ready) {
    opening.setEnabled(ready);
    if (ready) gate.material = material('#54ffef', true);
  }
  setPortalReady(isPatrol);

  const hero = new B.TransformNode('hero', scene);
  hero.rotation.y = level.adventure ? Math.PI + .36 : Math.PI;
  const limbs = [];
  const originals=new Map();
  function pixelModel(key,size){
    const data=key==='hero'?art:sprites?.[key];
    if(!data||!/^[0-7]{144}$/.test(data)||!/[1-7]/.test(data))return null;
    const sprite=new B.TransformNode('pixel-'+key,scene);
    sprite.scaling.setAll(size/1.62);
    if(originals.has(key)){
      for(const mesh of originals.get(key))mesh.clone(mesh.name,sprite);
      return sprite;
    }
    const parts=new Map();
    // Combine neighbouring pixels and merge by colour. At most seven draw calls.
    for(let i=0;i<144;){
      const ink=data[i];
      let end=i+1;
      while(end%12&&data[end]===ink)end++;
      if(ink!=='0'){
        const pieces=parts.get(ink)||[];
        pieces.push(box(.135*(end-i),.136,.32,(i%12+(end-i)/2-6)*.135,(11.5-Math.floor(i/12))*.135,0,pixelArt.palette[ink]));
        parts.set(ink,pieces);
      }
      i=end;
    }
    for(const pieces of parts.values()){
      const mesh=B.Mesh.MergeMeshes(pieces,true);
      mesh.parent=sprite;
    }
    originals.set(key,sprite.getChildMeshes());
    return sprite;
  }
  if(sprites?.decor&&!game.director?.cast.some(c=>c.role==='decor')){
    for(const [x,z] of [[-6,3],[6,3],[-13,11],[13,11],[-8,-7],[8,-7]]){
      const decor=pixelModel('decor',3);
      if(decor)decor.position.set(x,elevation(x,z),z);
    }
  }
  function drawnHero(){
    const sprite=pixelModel('hero',1.62);
    sprite.parent=hero;
    sprite.billboardMode=B.TransformNode.BILLBOARDMODE_Y;
    sprite.position.y=.12;
    return moving=>{
      sprite.position.y=.12+(moving?.09:.025)*Math.sin(performance.now()*(moving?.016:.005));
    };
  }

  function dragonHero(){
    const actor=dragon(scene);
    actor.root.parent=hero;
    actor.root.position.y=.8;
    actor.root.scaling.setAll(.73);
    return moving=>actor.pose(performance.now()/1000,moving||hero.position.y>.25);
  }
  const heroMotion = winged?dragonHero():custom?drawnHero():animateHero(model,hero,asset);
  if (!heroMotion) {
    const bodyColor = heroColors[game.hero] || heroColors.robot;
    const jacket = { fox: '#596c51', robot: '#1858ac', crab: '#aa5257', cat: '#8b5577' }[game.hero] || '#1858ac';
    box(.63, .55, .42, 0, .72, 0, jacket, hero);
    box(.43, .46, .22, 0, .76, -.3, bodyColor, hero);
    box(.31, .06, .045, 0, .81, -.428, palette.accent, hero);
    const robot = game.hero === 'robot';
    const trim = robot ? '#ff8b16' : '#ff4a42';
    cylinder(.73, .12, 0, .92, 0, trim, .78, hero);
    if (robot) {
      ball(1, 0, 1.24, .04, bodyColor, hero).scaling.set(.98, .81, .87);
      ball(1, 0, 1.23, .29, '#101f46', hero).scaling.set(.82, .55, .51);
      box(.49, .22, .08, 0, 1.23, -.383, '#172856', hero);
      for (const x of [-.13, 0, .13]) {
        box(.068, .115, .04, x, 1.23, -.43, '#55eefb', hero);
      }
      for (const side of [-1, 1]) {
        cylinder(.36, .14, side * .48, 1.23, .035, trim, .36, hero).rotation.z = Math.PI / 2;
        cylinder(.20, .42, side * .26, .72, -.31, jacket, .2, hero);
        ring(.18, .05, side * .26, .56, -.31, '#58eaff', hero);
      }
    } else {
      ball(1, 0, 1.2, .04, bodyColor, hero).scaling.set(.93, .76, .68);
      ball(.48, 0, 1.1, .32, '#ffebc4', hero).scaling.set(1, .6, .54);
      ball(.095, 0, 1.15, .452, '#422038', hero);
      if (game.hero !== 'crab') {
        const tail = ball(.4, .26, .56, -.54, bodyColor, hero);
        tail.scaling.set(.83, .92, 1.68);
        tail.rotation.set(.47, -.68, 0);
        ball(.27, .45, .71, -.76, '#ffebc4', hero);
      }
    }
    const eyeColor = game.hero === 'robot' ? palette.accent : '#342e42';
    for (const side of [-1, 1]) {
      if (game.hero !== 'crab') {
        ball(.115, side * .16, 1.25, robot ? .527 : .36, eyeColor, hero, robot).scaling.y = 1.38;
        ball(.036, side * .16 - .018, 1.28, robot ? .58 : .413, '#ffffff', hero, true);
      }
      const leg = new B.TransformNode('hero-leg', scene);
      leg.parent = hero;
      leg.position.set(side * .18, .47, 0);
      box(.25, .31, .25, 0, -.15, 0, jacket, leg);
      box(.28, .15, .37, 0, -.39, .065, palette.edge, leg);
      const arm = new B.TransformNode('hero-arm', scene);
      arm.parent = hero;
      arm.position.set(side * .43, .94, 0);
      box(.21, .29, .22, 0, -.1, 0, jacket, arm);
      box(.23, .18, .24, 0, -.31, 0, bodyColor, arm);
      ball(.31, 0, 0, 0, trim, arm);
      ball(.28, 0, -.32, 0, bodyColor, arm);
      if (game.hero === 'crab') ball(.23, side * .1, -.28, .15, '#ff9976', arm);
      limbs.push({ side, arm, leg });
      if (game.hero === 'cat' || game.hero === 'fox') {
        cylinder(.34, .41, side * .26, 1.56, .03, bodyColor, 0, hero).rotation.z = -side * .26;
        cylinder(.16, .15, side * .295, 1.69, .03, jacket, 0, hero).rotation.z = -side * .26;
      }
      if (game.hero === 'crab') {
        cylinder(.1, .34, side * .23, 1.57, .08, bodyColor, .1, hero);
        ball(.24, side * .23, 1.75, .08, '#fff3de', hero);
        ball(.13, side * .23, 1.75, .18, eyeColor, hero);
      }
    }
    if (game.hero === 'robot') {
      cylinder(.07, .28, 0, 1.58, 0, jacket, .07, hero);
      ball(.15, 0, 1.8, 0, '#ffac22', hero, true);
    }
  }
  const marker = contactShadow(.49, state.x, state.z);
  for (const mesh of hero.getChildMeshes()) mesh.isPickable = false;

  function visionCone(range, halfAngle, parent) {
    const steps = 16;
    const positions = [0, .045, 0];
    const indices = [];
    for (let index = 0; index <= steps; index++) {
      const angle = -halfAngle + (halfAngle * 2 * index) / steps;
      positions.push(range * Math.sin(angle), .045, range * Math.cos(angle));
      if (index < steps) indices.push(0, index + 1, index + 2);
    }
    const normals = [];
    B.VertexData.ComputeNormals(positions, indices, normals);
    const geometry = new B.VertexData();
    Object.assign(geometry, { positions, indices, normals });
    const mesh = new B.Mesh('vision-cone', scene);
    geometry.applyToMesh(mesh);
    const coneMat = new B.StandardMaterial('patrol-vision', scene);
    coneMat.diffuseColor = hex('#ff5e42');
    coneMat.emissiveColor = hex('#ff7b54').scale(.78);
    coneMat.alpha = .34;
    coneMat.backFaceCulling = false;
    mesh.material = coneMat;
    mesh.isPickable = false;
    mesh.parent = parent;
    return mesh;
  }

  const patrolNodes = (level.patrols ?? []).map(guard => {
    const drone = new B.TransformNode(guard.id, scene);
    const customGuard=pixelModel('enemy',1.8);
    if(customGuard)customGuard.parent=drone;
    else{
    cylinder(.94, .18, 0, .09, 0, '#2c3144', .94, drone);
    box(.76, .66, .62, 0, .5, 0, '#444b66', drone);
    box(.82, .48, .66, 0, .98, 0, '#353b52', drone);
    box(.58, .18, .14, 0, .99, .33, '#ff5947', drone);
    ball(.18, 0, .99, .39, '#ff8e6e', drone, true);
    cylinder(.08, .34, 0, 1.36, 0, '#6a7394', .08, drone);
    ball(.22, 0, 1.56, 0, '#ffb347', drone, true);
    }
    visionCone(guard.range, guard.halfAngle, drone);
    for (const mesh of drone.getChildMeshes()) mesh.isPickable = false;
    const initial = guardStateAt(guard, 0);
    drone.position.set(initial.x, 0, initial.z);
    drone.rotation.y = Math.atan2(initial.dirX, initial.dirZ);
    return { guard, drone };
  });

  function star(parent) {
    const positions = [0, 0, .15, 0, 0, -.15];
    for (let point = 0; point < 10; point++) {
      const angle = point * Math.PI / 5 + Math.PI / 2;
      const radius = point % 2 === 0 ? .43 : .21;
      positions.push(radius * Math.cos(angle), radius * Math.sin(angle), 0);
    }
    const indices = [];
    for (let point = 0; point < 10; point++) {
      const current = point + 2;
      const next = (point + 1) % 10 + 2;
      indices.push(0, current, next, 1, next, current);
    }
    const normals = [];
    B.VertexData.ComputeNormals(positions, indices, normals);
    const geometry = new B.VertexData();
    Object.assign(geometry, { positions, indices, normals });
    const mesh = place(new B.Mesh('star', scene), 0, 0, 0, '#ffb514', parent, true);
    geometry.applyToMesh(mesh);
  }

  const halo = new B.StandardMaterial('treasure-light', scene);
  halo.disableLighting = true;
  halo.emissiveColor = hex(level.adventure ? '#63efff' : '#ffcb58');
  halo.opacityTexture = fade;
  halo.alphaMode = B.Engine.ALPHA_ADD;
  halo.alpha = .6;
  const tokens = level.items.map(item => {
    const token = new B.TransformNode(item.objectId, scene);
    token.position.set(item.x, .7, item.z);
    const drawn=pixelModel('item',1);
    if(drawn){drawn.parent=token;drawn.position.y=-.5;}
    else if (item.kind === 'key') {
      ring(.55, .11, 0, .16, 0, palette.accent, token).rotation.x = Math.PI / 2;
      box(.12, .52, .12, 0, -.16, 0, palette.accent, token);
      box(.27, .12, .12, .1, -.33, 0, palette.accent, token);
    } else if (item.kind === 'star') {
      star(token);
    } else if (item.kind === 'candy') {
      ball(.61, 0, 0, 0, '#ff809e', token, true);
      for (const x of [-.35, .35]) {
        cylinder(.3, .25, x, 0, 0, '#ffe3df', .13, token).rotation.z = Math.sign(x) * Math.PI / 2;
      }
    } else if (item.kind === 'egg') {
      ball(.61, 0, 0, 0, '#fff0c1', token).scaling.y = 1.32;
      for (let i=0;i<6;i++) ball(.13, Math.sin(i)*.27, i%2 ? .14 : -.09, Math.cos(i)*.27, '#17998b', token);
    } else if (item.kind === 'shell') {
      for (let index = -2; index <= 2; index++) {
        const blade = ball(.36, index * .12, .02 - Math.abs(index) * .043, 0, '#ffdbab', token, true);
        blade.scaling.set(.7, 1.6, .58);
        blade.rotation.z = -index * .27;
      }
    } else {
      const gem = place(B.MeshBuilder.CreatePolyhedron('gem', { type: 1, size: .43 }, scene),
        0, 0, 0, level.adventure ? '#29dcff' : palette.accent, token, true);
      gem.scaling.y = level.adventure ? 1.7 : 1.2;
    }
    const light = B.MeshBuilder.CreatePlane('halo', { size: 1.85 }, scene);
    light.parent = token;
    light.billboardMode = B.Mesh.BILLBOARDMODE_ALL;
    light.material = halo;
    light.isPickable = false;
    if (onSelect) {
      const hitArea = B.MeshBuilder.CreateSphere('collectible-hit-area', { diameter: 1.15, segments: 8 }, scene);
      hitArea.parent = token;
      hitArea.visibility = 0;
      register(item, token, itemLabels[item.kind]);
    }
    return { token, item };
  });

  const outline = onSelect && !arcade ? ring(1.65, .12, 0, .09, 0, '#fff2a1') : null;
  function selectObject(id) {
    if (!outline) return;
    const selected = selectable.get(id);
    outline.setEnabled(Boolean(selected));
    if (!selected) return;
    outline.position.set(selected.point.x, .09, selected.point.z);
    onSelect(id);
  }
  if (outline) {
    outline.setEnabled(false);
    outline.isPickable = false;
    scene.onPointerObservable.add(event => {
      const id = event.pickInfo?.pickedMesh?.metadata?.objectId;
      if (id && !view.dragging) selectObject(id);
    }, B.PointerEventTypes.POINTERPICK);
  }
  const keys = new Map();
  const pointers = new Map();
  const handleKey = event => {
    const direction = keyMap[event.key.toLowerCase()];
    if (!direction || (event.type === 'keydown' && /INPUT|TEXTAREA|SELECT/.test(event.target?.tagName))) return;
    event.preventDefault();
    if (event.type === 'keydown') keys.set(event.code, direction);
    else keys.delete(event.code);
  };
  window.addEventListener('keydown', handleKey, { signal });
  window.addEventListener('keyup', handleKey, { signal });
  window.addEventListener('blur', () => { keys.clear(); pointers.clear(); }, { signal });
  for (const button of controls.querySelectorAll('button[data-direction]')) {
    button.addEventListener('pointerdown', event => {
      event.preventDefault();
      button.setPointerCapture(event.pointerId);
      pointers.set(event.pointerId, button.dataset.direction);
    }, { signal });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      button.addEventListener(type, event => pointers.delete(event.pointerId), { signal });
    }
  }
  let aspect = 1;
  function resize() {
    engine.setHardwareScalingLevel(Math.max(compact?1.2:1,canvas.clientWidth/(compact?960:1920),canvas.clientHeight/(compact?960:1920),software&&(level.adventure||plan)?(compact?1.65:2):1)+quality*.25);
    engine.resize();
    aspect = Math.max(.4, engine.getRenderWidth() / Math.max(1, engine.getRenderHeight()));
  }
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  const software = /SwiftShader|llvmpipe|Software Adapter/i.test(engine.getGlInfo().renderer);
  let quality = 0, frameTime = 0, frames = 0;
  resize();
  const modeName = modeLabels[level.mode] || 'Квест';
  const diffName = difficultyLabels[level.difficulty] || 'Обычная';
  goal.textContent = `${palette.name} · ${modeName} (${diffName.toLowerCase()} сложность). ${game.story}`;
  if (travel) goal.textContent += " У края карты можно перейти в соседнюю зону.";
  const updateStory = valley && await valleyUI({level,state,status,goal,signal,cue,saveId,restart});
  let lastStatus = '';
  let lastCount = -1;
  let finished = false;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let course;
  if (arcade) {
    const picker = document.getElementById('questViewControls');
    const extra = [...picker.children].filter(element => !element.classList.contains('world-bar') && element.id !== 'gameSound' && element.id !== 'questFullscreen' && element.id !== 'questViewFeedback');
    for (const element of extra) element.style.display = 'none';
    signal.addEventListener('abort', () => {
      for (const element of extra) element.style.removeProperty('display');
      controls.style.removeProperty('display');
    }, { once: true });
    marker.setEnabled(false);
    const build = program ? programScene : plan ? expeditionScene : game.template === 'survival' ? survivalScene : game.template === 'puzzle' ? puzzleScene : courseScene;
    course = build({ B, scene, game, cue, hero, model, heroMotion, box, cylinder, ball, ring, material, camera, status, goal, controls, signal, compact,
      canvas, program, city, elevation, cast, world, contactShadow, plan, kit, sun, fill, marker, limbs, reduced, pixelModel });
  }
  panorama(scene,game,compact);
  scenic({B,scene,game,program,compact,elevation},program?.radius??(arcade?48:Math.max(border,24)));
  if (onPreview) {
    scene.executeWhenReady(() => {
      if (!signal.aborted) scene.onAfterRenderObservable.addOnce(() => onPreview(canvas));
    });
  }
  engine.runRenderLoop(() => {
    if (document.hidden) return;
    const held = new Set([...keys.values(), ...pointers.values()]);
    const dt = Math.min(.05, engine.getDeltaTime() / 1000);
    if (compact || plan || program) {
      frameTime += Math.min(100,engine.getDeltaTime());
      if (++frames >= 75) {
        const average = frameTime / frames;
        const next = average > 36 ? Math.min(2, quality+1) : average < 21 ? Math.max(0, quality-1) : quality;
        if (next !== quality) {
          quality = next;
          resize();
        }
        frameTime = frames = 0;
      }
    }
    if(world?.paused()){scene.render();return;}
    if (course) {
      course(held, dt, aspect, reduced ? 0 : performance.now() / 1000, compact || software || quality > 0);
      if(program?.index!==round){onAdvance();return;}
      scene.render();
      return;
    }
    const direction = view.direction(Number(held.has('right')) - Number(held.has('left')),
      Number(held.has('up')) - Number(held.has('down')));
    const oldX = state.x;
    const oldZ = state.z;
    if (level.adventure) {
      let remaining = Math.min(.15,engine.getDeltaTime()/1000);
      while (remaining > 0) {
        advance(level,state,game,direction,Math.min(.05,remaining));
        remaining -= .05;
      }
    } else advance(level, state, game, direction, dt);
    if(remember&&(savedCount!==state.found.size||savedCompanion!==state.companion)){
      savedCount=state.found.size;savedCompanion=state.companion;
      world.write('save',{progress:{found:[...state.found],companion:!!state.companion,elapsed:Math.min(86400,Math.floor(state.elapsed))}});
    }
    if (travel && (!state.won || edge)) {
      const x = Math.abs(state.x) >= border - 1 ? Math.sign(state.x) : 0;
      const z = !x && Math.abs(state.z) >= border - 1 ? Math.sign(state.z) : 0;
      if ((edge?.x || 0) !== x || (edge?.z || 0) !== z || (state.won && edge)) {
        edge = !state.won && (x || z) ? { x, z } : null;
        travel.offerTravel(edge, state.found);
        if (edge && document.pointerLockElement === canvas) document.exitPointerLock();
      }
    }
    if (state.won && document.pointerLockElement === canvas) document.exitPointerLock();
    const walking = !reduced && Math.hypot(state.x - oldX, state.z - oldZ) > .001;
    const stride = walking ? Math.sin(state.elapsed * 13) : 0;
    if (heroMotion) heroMotion(walking,game.speed);
    hero.position.set(state.x, heroMotion ? 0 : Math.abs(stride) * .044, state.z);
    marker.position.set(state.x, .027, state.z);
    hero.setEnabled(!view.firstPerson);
    marker.setEnabled(!view.firstPerson);
    for (const { arm, leg, side } of limbs) {
      arm.rotation.x = stride * .42 * side;
      leg.rotation.x = -stride * .52 * side;
    }
    if (direction.x || direction.z) hero.rotation.y = Math.atan2(direction.x, direction.z);
    for (const { guard, drone } of patrolNodes) {
      const current = guardStateAt(guard, state.elapsed);
      drone.position.set(current.x, 0, current.z);
      drone.rotation.y = Math.atan2(current.dirX, current.dirZ);
    }
    const instant = performance.now() / 1000;
    if (valley) valley(state,reduced ? 0 : instant,dt);
    else if (!reduced) animateWorld(instant);
    tokens.forEach(({ token, item }) => {
      token.setEnabled(!state.found.has(item.id));
      if (!reduced) {
        token.position.y = .72 + .13 * Math.sin(instant * 2.8 + item.id);
        token.rotation.y = .65 * Math.sin(instant * 1.8 + item.id);
      }
    });
    if (game.escort && !state.companion) {
      const prev=steps.at(-1)?.position;
      if (!prev || Math.hypot(prev.x-state.x,prev.z-state.z)>1.35) {
        const footprint = steps.length===80 ? steps.shift() : ring(.32,.08,0,.06,0,'#83ecff');
        footprint.position.set(state.x,.06,state.z);
        footprint.setEnabled(false);
        steps.push(footprint);
      }
    }
    if (game.escort && state.companion) {
      if (!trail.isEnabled()) {
        trail.setEnabled(true);
        for (const point of steps) point.setEnabled(true);
        exit.setEnabled(false);
        cue?.('collect');
        goal.textContent='Иди по голубым следам к большому кругу на старте.';
        status.textContent='Вернись к старту с другом!';
      }
      const dx = state.x-friend.position.x, dz=state.z-friend.position.z;
      if (Math.hypot(dx,dz)>1.65) {
        friend.position.x+=dx*Math.min(1,dt*4);
        friend.position.z+=dz*Math.min(1,dt*4);
        friend.rotation.y=Math.atan2(dx,dz);
      }
      if (!reduced) friend.position.y=.12+.1*Math.sin(instant*5);
    }
    if (updateStory) updateStory(view.yaw);
    else if (isPatrol) {
      const showingHint = !state.won && state.hint && state.elapsed < state.hintUntil;
      const nextText = state.won
        ? 'Патруль пройден! Выход достигнут!'
        : (showingHint ? state.hint : 'Патруль · Доберись до выхода мимо роботов');
      if (nextText !== lastStatus || finished !== state.won) {
        lastStatus = nextText;
        finished = state.won;
        status.textContent = nextText;
        status.dataset.won = String(finished);
      }
    } else if (lastCount !== state.found.size || finished !== state.won) {
      lastCount = state.found.size;
      finished = state.won;
      const ready = lastCount === level.items.length;
      setPortalReady(ready);
      const next = game.mission === 'rescue' ? 'Подойди к другу у арки.' : 'Иди к порталу.';
      status.textContent = finished ? (game.escort ? 'Вы дома! Друг спасён!' : 'Квест пройден!') : ready ? next : `Собери находки · ${lastCount} из ${level.items.length}`;
      status.dataset.won = String(finished);
    }
    view.update(state, dt, aspect);
    scene.render();
  });
  signal.addEventListener('abort', () => {
    observer.disconnect();
    engine.stopRenderLoop();
    scene.dispose();
    engine.dispose();
  }, { once: true });
  return { selectObject, objects: [...selectable].map(([id, object]) => ({ id, label: object.label })) };
}
