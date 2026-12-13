import { heroModels } from './heroes.mjs';
import { scenery } from './scenery.mjs';
// Only IDs from this local catalogue can be loaded. See ASSET_LICENSES.md.
const models = {
  ...Object.fromEntries(heroModels.map(id => ['hero_'+id, ['hero_'+id, 1]])),
  ...Object.fromEntries(Object.entries(scenery).map(([id,[w,h,d]]) => [id, [id,1/Math.max(w,h,d)]])),
  fox: ['fox', .018], pine: ['tree_single_A', 5], oak: ['tree_single_B', 5],
  grove: ['trees_A_medium', 5], peak: ['mountain_A_grass_trees', 11],
  rock: ['rock_single_B', 8], castle: ['building_castle_blue', 5],
  mill: ['building_windmill_red', 6], house: ['building_home_A_red', 6],
};

let plugin;
function gltf(B) {
  if (B.SceneLoader.IsPluginForExtensionAvailable('.glb')) return;
  return plugin ??= new Promise((resolve,reject) => {
    const script = document.createElement('script');
    script.src = new URL('./vendor/babylon.glTF2FileLoader.min.js',import.meta.url);
    script.onload = resolve;
    script.onerror = () => { plugin = null; script.remove(); reject(new Error('glTF loader')); };
    document.head.appendChild(script);
  });
}

export async function loadModels(B, scene, ids, signal) {
  const library = new Map();
  if (ids.length) {
    try { await gltf(B); }
    catch (error) { console.warn('Запасные модели', error); }
  }
  if (!signal.aborted && B.SceneLoader.IsPluginForExtensionAvailable('.glb')) {
    await Promise.all(ids.map(async id => {
      try {
        const response = await fetch(new URL('./assets/3d/' + models[id][0] + '.glb',import.meta.url),
          {signal: AbortSignal.any([signal, AbortSignal.timeout(6000)])});
        if (!response.ok) throw new Error(String(response.status));
        const data = new Uint8Array(await response.arrayBuffer());
        if (signal.aborted) return;
        const container = await B.LoadAssetContainerAsync(data,scene,{pluginExtension:'.glb'});
        if (signal.aborted) { container.dispose(); return; }
        library.set(id,container);
      } catch (error) {
        if (!signal.aborted) console.warn('Запасная модель',id,error);
      }
    }));
  }
  signal.addEventListener('abort', () => library.forEach(c => c.dispose()), {once:true});
  return (id,x,y,z,size=1,angle=0) => {
    const source = library.get(id);
    if (!source) return null;
    const instance = source.instantiateModelsToScene(name => id + '-' + name);
    const root = new B.TransformNode('model-' + id,scene);
    for (const node of instance.rootNodes) node.parent = root;
    for (const mesh of root.getChildMeshes()) mesh.isPickable = false;
    root.scaling.setAll(size * models[id][1]);
    root.position.set(x,y-(scenery[id]?.[3] || 0)*root.scaling.y,z);
    root.rotation.y = angle;
    return {root,clips:instance.animationGroups};
  };
}


export function heroAsset(id) {
  if (id === 'fox') return 'fox';
  return heroModels.includes(id) ? 'hero_' + id : null;
}

export function animateHero(model, hero, asset) {
  if (!asset) return;
  const actor = model(asset,0,0,0);
  if (!actor) return;
  actor.root.parent = hero;
  const find = name => actor.clips.find(a => a.name.endsWith(name));
  const idle = find('Idle') || find('Survey') || actor.clips[0];
  const walk = find('Walk') || idle;
  const run = find('Run') || walk;
  let playing;
  function animate(walking, speed) {
    const clip = !walking ? idle : speed > 3 ? run : walk;
    if (clip && clip !== playing) {
      playing?.stop();
      clip.start(true);
      playing = clip;
    }
    if (clip) clip.speedRatio = walking ? Math.max(.6, speed / (clip === walk ? 3 : 5)) : .72;
  }
  animate(false, 0);
  return animate;
}
