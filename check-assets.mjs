import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { copyFile, mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { setTimeout as pause } from 'node:timers/promises';
import { app } from './server.mjs';
import { makeDemoGame } from './game-spec.mjs';
import { makeSurpriseDemoGame } from './surprise.mjs';

let generateCalls = 0;
let lastPreferences = null;
let failNextSurprise = false;

const directory = await mkdtemp(join(tmpdir(), 'igrolab-browser-'));
const server = app({
  key: 'browser-test-key',
  catalogPath: join(directory, 'catalog.json'),
  generate: async ({ prompt, current, mode, difficulty, preferences }) => {
    generateCalls++;
    lastPreferences = preferences || null;
    if (failNextSurprise) throw new Error('Временный сбой OpenAI');
    if (preferences?.length) return makeSurpriseDemoGame({ preferences, mode, difficulty });
    return makeDemoGame(prompt, current, { mode, difficulty });
  },
  askSurprise: async () => ([
    { question: 'В каком мире устроим приключение?', options: ['На лесной тропе', 'На космической станции', 'В подводном замке'] },
    { question: 'Что хочется делать в игре?', options: ['Обходить патруль', 'Собирать находки', 'Спасать друга'] },
    { question: 'Какой сюрприз добавить?', options: ['Ловкая лиса', 'Быстрый робот', 'Отважный кот'] },
  ]),
  generateCover: () => readFile(new URL('./public/assets/space-cat.webp', import.meta.url)),
  lookupRoblox: async () => ({ title: 'Питомцы', description: 'Собирай питомцев и заботься о них.' }),
  askQuestions: async () => ({ liked: 'Что понравилось в игре?', borrow: 'Что возьмёшь в свою игру?' }),
});
await new Promise(ready => server.listen(0, '127.0.0.1', ready));
const url = `http://127.0.0.1:${server.address().port}/`;
const edge = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const executable = process.env.IGROLAB_BROWSER || (process.platform === 'win32' ? edge : 'chromium');
const browser = spawn(executable, ['--headless=new', '--disable-extensions', '--no-first-run',
  '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', ...(process.env.IGROLAB_GPU === '1' ? [] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']), '--remote-debugging-port=0',
  `--user-data-dir=${join(directory, 'profile')}`, 'about:blank'], { windowsHide: true, stdio: 'ignore' });
let browserError;
browser.on('error', error => { browserError = error; });

const requests = new Map();
const errors = [];
let id = 0;
let socket;
function send(method, params = {}) {
  const command = ++id;
  return new Promise((resolve, reject) => {
    requests.set(command, { resolve, reject });
    socket.send(JSON.stringify({ id: command, method, params }));
  });
}
async function evaluate(expression) {
  const response = await send('Runtime.evaluate', { expression, returnByValue: true });
  if (response.exceptionDetails) throw new Error(response.exceptionDetails.exception?.description || expression);
  return response.result.value;
}
async function until(expression) {
  for (let attempt = 0; attempt < 110; attempt++) {
    const result = await evaluate(expression);
    if (result) return result;
    await pause(90);
  }
  const status = await evaluate("document.getElementById('questStatus')?.textContent");
  throw new Error(`Условие не выполнено: ${expression}. Игра: ${status}`);
}
async function screenshot(name) {
  const destination = process.env.IGROLAB_SCREENSHOT_DIR;
  if (!destination) return;
  await mkdir(resolve(destination), { recursive: true });
  const { data } = await send('Page.captureScreenshot', { format: 'png' });
  await writeFile(join(resolve(destination), name + '.png'), Buffer.from(data, 'base64'));
}

async function selectAvatarFile(path) {
  const { root } = await send('DOM.getDocument');
  const { nodeId } = await send('DOM.querySelector', { nodeId: root.nodeId, selector: '#fbAvatarFile' });
  await send('DOM.setFileInputFiles', { nodeId, files: [path] });
}

async function objectScreenPoint(node) {
  const point = await evaluate(`(() => {
    const node = ${node};
    const scene = node.getScene();
    const engine = scene.getEngine();
    const viewport = scene.activeCamera.viewport.toGlobal(engine.getRenderWidth(), engine.getRenderHeight());
    const projected = BABYLON.Vector3.Project(node.getAbsolutePosition(), BABYLON.Matrix.Identity(), scene.getTransformMatrix(), viewport);
    const bounds = document.getElementById('questCanvas').getBoundingClientRect();
    return { x: bounds.left + projected.x / viewport.width * bounds.width,
      y: bounds.top + projected.y / viewport.height * bounds.height };
  })()`);
  assert.equal(await evaluate(`document.elementFromPoint(${point.x}, ${point.y})?.id`), 'questCanvas');
  assert.equal(await evaluate(`(() => {
    const object = ${node};
    const bounds = document.getElementById('questCanvas').getBoundingClientRect();
    return object.getScene().pick(${point.x} - bounds.left, ${point.y} - bounds.top)
      .pickedMesh?.metadata?.objectId === object.name;
  })()`), true);
  return point;
}

const activeCamera = 'BABYLON.EngineStore.LastCreatedScene.activeCamera';
async function clickVisible(selector) {
  const point = await evaluate(`(() => {
    const target = document.querySelector(${JSON.stringify(selector)});
    target.scrollIntoView({ block: 'center', behavior: 'instant' });
    const rect = target.getBoundingClientRect();
    return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
  })()`);
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...point });
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', button: 'left', clickCount: 1, ...point });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', button: 'left', clickCount: 1, ...point });
}

async function setQuestView(view) {
  await evaluate(`(() => {
    const picker = document.getElementById('questView');
    picker.value = ${JSON.stringify(view)};
    picker.dispatchEvent(new Event('change'));
  })()`);
  const mode = view === 'map' ? 'ORTHOGRAPHIC_CAMERA' : 'PERSPECTIVE_CAMERA';
  await until(`${activeCamera}.mode === BABYLON.Camera.${mode}`);
}

try {
  const portFile = join(directory, 'profile', 'DevToolsActivePort');
  let endpoint;
  for (let attempt = 0; attempt < 100; attempt++) {
    if (browserError) throw browserError;
    try { endpoint = (await readFile(portFile, 'utf8')).split(/\r?\n/)[0]; } catch { await pause(80); }
    if (endpoint) break;
  }
  assert.ok(endpoint, 'Браузер запустился');
  const tabs = await (await fetch(`http://127.0.0.1:${endpoint}/json/list`)).json();
  socket = new WebSocket(tabs.find(tab => tab.type === 'page').webSocketDebuggerUrl);
  await new Promise((ready, fail) => {
    socket.addEventListener('open', ready, { once: true });
    socket.addEventListener('error', fail, { once: true });
  });
  socket.addEventListener('message', ({ data }) => {
    const message = JSON.parse(data);
    const request = requests.get(message.id);
    if (request) {
      requests.delete(message.id);
      if (message.error) request.reject(new Error(message.error.message));
      else request.resolve(message.result);
    } else if (message.method === 'Runtime.exceptionThrown') {
      errors.push(message.params.exceptionDetails);
    }
  });
  await send('Runtime.enable');
  await send('Page.enable');
  const speechMock = await send('Page.addScriptToEvaluateOnNewDocument', { source: `
    window.SpeechRecognition = class {
      start() {
        window.testSpeech = this;
        this.onstart?.();
      }
      result(transcript) { this.onresult?.({resultIndex: 0, results: [{0: {transcript}, isFinal: true}]}); }
      stop() { this.onend?.(); }
      abort() { this.aborted = true; this.onend?.(); }
    };
  ` });
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 980, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url });
  await until("document.readyState === 'complete' && document.querySelectorAll('#arcadeGrid .game-card').length === 3");
  assert.equal(await evaluate("document.querySelector('.hero-art-slots')"), null);
  assert.equal(await evaluate("document.querySelectorAll('#arcadeGrid > button.game-card').length"), 3);
  assert.doesNotMatch(await evaluate("document.querySelector('#arcadeGrid').textContent"), /Играть/);
  const {checkExpedition} = await import('./expedition.browser.mjs');
  await checkExpedition({send,evaluate,until,screenshot,pause});
  const gameSpec=makeDemoGame('Лисёнок, открытый мир с замком в лесу, 5 маяков');
  await evaluate('openGameModal('+JSON.stringify({gameSpec,title:gameSpec.title,badge:'3D'})+'); void 0');
  await until("document.getElementById('questStatus').textContent.includes('Маяк')");
  const result=await send('Runtime.evaluate',{awaitPromise:true,returnByValue:true,expression:`(async()=>{
    const scene=BABYLON.EngineStore.LastCreatedScene;
    const {scenery}=await import('./scenery.mjs');
    const {heroModels}=await import('./heroes.mjs');
    const names=[...Object.keys(scenery),'fox',...heroModels.map(id=>'hero_'+id)];
    const bad=[];
    for(const name of names){
      try{
        const res=await fetch('./assets/3d/'+name+'.glb');
        const c=await BABYLON.LoadAssetContainerAsync(new Uint8Array(await res.arrayBuffer()),scene,{pluginExtension:'.glb'});
        if(!c.meshes.some(m=>m.getTotalVertices()>0))bad.push(name);
        if(name.startsWith('hero_') && !c.animationGroups.some(a=>a.name==='Walk'))bad.push(name+': missing movement');
        c.dispose();
      }catch(e){bad.push(name+':'+e.message)}
    }
    return {checked:names.length,bad};
  })()`});
  console.log(result.result.value);assert.deepEqual(result.result.value.bad,[]);
  assert.deepEqual(errors,[]);

} finally {
  socket?.close();
  browser.kill();
  server.closeAllConnections();
  await new Promise(done => server.close(done));
}
