import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { copyFile, mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { setTimeout as pause } from 'node:timers/promises';
import {generateFixture,checkCampaign} from './campaign.browser.mjs';
import { app } from './server.mjs';
import { makeDemoGame } from './game-spec.mjs';
import { makeSurpriseDemoGame } from './surprise.mjs';

let generateCalls = 0;
let lastPreferences = null;
let failNextSurprise = false;

const directory = await mkdtemp(join(tmpdir(), 'igrolab-browser-'));
const server = app({
  fixture:true, reserveAi: () => true, // This suite uses local model fixtures only.
  key: process.argv.includes('--program') ? '' : 'browser-test-key',
  ...(process.argv.includes('--audit')?{router:{timeout:2000,retries:0},generateCode:generateFixture}:{}),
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
  ...(process.argv.includes('--voice-local')?['--use-file-for-fake-audio-capture='+resolve(process.env.IGROLAB_TEST_WAV)]:[]),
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
  await screenshot('failed-condition');
  const status = await evaluate("['questStatus','cabCreateFeedback','editGameFeedback'].map(id=>document.getElementById(id)?.textContent).join(' / ')");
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
    } else if (message.method === 'Page.javascriptDialogOpening') {
      const expected=failNextSurprise && message.params.type==='confirm' &&
        message.params.message.startsWith('Запрос мог быть оплачен.');
      if(!expected)errors.push(message.params.message);
      void send('Page.handleJavaScriptDialog',{accept:expected});
    } else if (message.method === 'Runtime.exceptionThrown') {
      errors.push(message.params.exceptionDetails);
    }
  });
  await send('Runtime.enable');
  await send('Page.enable');
  const tested=new Set(),trusted=new Set();
  await send('Runtime.addBinding',{name:'reportTestClick'});
  socket.addEventListener('message',({data})=>{
    const m=JSON.parse(data);
    if(m.method==='Runtime.bindingCalled'&&m.params.name==='reportTestClick'){const [key,isTrusted]=JSON.parse(m.params.payload);tested.add(key);if(isTrusted)trusted.add(key);}
  });
  await send('Page.addScriptToEvaluateOnNewDocument',{source:`
    document.addEventListener('click',event=>{
      const b=event.target.closest('button');
      if(!b)return;
      const key=b.id||Object.keys(b.dataset)[0]||b.classList[0];
      if(key)reportTestClick(JSON.stringify([key,event.isTrusted]));
    },true);
  `});
  const speechMock = await send('Page.addScriptToEvaluateOnNewDocument', { source: `
    ${process.argv.includes('--voice-local')?'':'window.MediaRecorder=undefined;'}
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
  if(process.argv.includes('--sky')){
    await send('Page.navigate',{url:url+'sky.html'});
    await until("document.querySelector('canvas[data-ready]')");
    await screenshot('archipelago');
    const keySky=(code,held)=>send('Input.dispatchKeyEvent',{type:held?'keyDown':'keyUp',code});
    await keySky('KeyW',true);
    await until("!document.getElementById('action').hidden");
    await keySky('KeyW',false);
    await keySky('KeyE',true);
    await keySky('KeyE',false);
    await until("document.getElementById('chapter').textContent.endsWith('2/10')");
    await keySky('Space',true);
    await until("document.getElementById('range').textContent.includes('ниже')");
    await keySky('Space',false);
    await pause(450);
    await screenshot('soaring');
    await send('Input.dispatchMouseEvent',{type:'mousePressed',x:700,y:390,button:'left',clickCount:1});
    await send('Input.dispatchMouseEvent',{type:'mouseMoved',x:518,y:465,buttons:1});
    await send('Input.dispatchMouseEvent',{type:'mouseReleased',x:518,y:465,button:'left',clickCount:1});
    await pause(500);
    await screenshot('windmill');
    await send('Page.navigate',{url:url+'sky.html'});
    await until("document.querySelector('canvas[data-ready]') && document.getElementById('chapter').textContent.endsWith('1/10')");
    await send('Emulation.setDeviceMetricsOverride',{width:844,height:390,mobile:true,deviceScaleFactor:1});
    await send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
    await pause(600);
    await screenshot('dragon-mobile');
    const up=await evaluate("(()=>{const r=document.querySelector('[data-key=Space]').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()");
    await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[up]});
    await until("document.getElementById('range').textContent.includes('ниже')");
    await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await until("!document.querySelector('[data-key=Space]').classList.contains('active')");
    assert.deepEqual(errors,[]);
  }else if(process.argv.includes('--voice-local')){
    const uploads=[];
    await send('Network.enable');
    socket.addEventListener('message',({data})=>{
      const event=JSON.parse(data);
      if(event.method==='Network.requestWillBeSent' && event.params.request.method==='POST')uploads.push(event.params.request.url);
    });
    const {driver}=await import('./tour.browser.mjs');
    const {press}=driver({evaluate,send,until,pause,screenshot});
    await press('[data-voice-for=ideaInput]');
    await until("document.getElementById('studioVoiceStatus').textContent.includes('Слушаю')");
    await pause(3850);
    await press('[data-voice-for=ideaInput]');
    await until("!document.querySelector('[data-voice-for=ideaInput]').disabled");
    const transcript=await evaluate("document.getElementById('ideaInput').value");
    console.log('Local speech',transcript,await evaluate("document.getElementById('studioVoiceStatus').textContent"));
    assert.match(transcript,/мост/iu);
    assert.deepEqual(uploads,[]);
    assert.deepEqual(errors,[]);
  }else if(process.argv.includes('--endurance')){
    const {endurance}=await import('./endurance.browser.mjs');
    await endurance({url,evaluate,send,until,pause});
    assert.deepEqual(errors,[]);
  }else if(process.argv.includes('--dawn')){
    const {checkDawn}=await import('./dawn.browser.mjs');
    await checkDawn({evaluate,send,until,pause,screenshot,url});
  }else if(process.argv.includes('--plan')){
    const {driver}=await import('./tour.browser.mjs');
    const {press,size}=driver({evaluate,send,until,pause,screenshot});
    await size(390,844,true);
    await evaluate("gameApi('session',{action:'register',login:'ПробаПлана',password:'Игролаб1'}).then(async data=>{await enterAccount(data);syncUserHeader();openWorkspace('cabinet','create','')})");
    await pause(900);
    await press('#youngMode');
    await pause(450);
    assert.equal(await evaluate("document.getElementById('youngMode').getAttribute('aria-pressed')"),'true');
    await press('.young-options button:nth-child(2)');
    await until("document.querySelector('#ideaPlan').textContent.includes('Панда')");
    assert.equal(await evaluate('document.body.scrollWidth<=innerWidth'),true);
    await evaluate("window.scrollTo({top:0,behavior:'instant'})");
    await pause(300);
    await screenshot('young-studio');
    await press('#ideaPlan summary');
    await press('#ideaPlan button');
    await until("document.querySelector('#ideaPlan').textContent.includes('Робот')");
    await press('#cabCreateSubmit');
    await until("activeGame?.review?.length>1 && !document.querySelector('#planResult').hidden");
    assert.equal(await evaluate("activeGame.gameSpec.hero"),"robot");
    await size(844,390,true);
    await until("!!window.BABYLON?.EngineStore.LastCreatedScene");
    await pause(900);
    await screenshot('plan-landscape');
    await evaluate('document.querySelector("#publishQuest").click()');
    await until('!!document.querySelector("#publishFeedback details")');
    await evaluate('document.querySelector("#publishFeedback details").open=true');
    await until('!!document.querySelector("#publishFeedback canvas")');
    const href=await evaluate('document.querySelector("#publishFeedback a").href');
    await send('Page.navigate',{url:href});
    await until("typeof activeGame!=='undefined' && !!activeGame?.publicationId");
    assert.equal(await evaluate('activeGame.publicationId'),new URL(href).searchParams.get('play'));
    assert.deepEqual(errors,[]);
    console.log('Edge: mobile plan, game, QR canvas, direct URL');
  }else if(process.argv.includes('--creative')){
    const {checkCreative}=await import('./creative.browser.mjs');
    await checkCreative({send,evaluate,until,pause,screenshot});
    assert.deepEqual(errors,[]);
  }else if(process.argv.includes('--author')){
    const {driver}=await import('./tour.browser.mjs');
    const {press,size}=driver({evaluate,send,until,pause,screenshot});
    await size(1280,800);
    await evaluate("gameApi('session',{action:'register',login:'МастерТест',password:'Игролаб1'}).then(async data=>{await enterAccount(data);syncUserHeader();openWorkspace('cabinet','create','Я детектив в музее')})");
    await until("document.getElementById('ideaPlan').textContent.includes('Цель')");
    await pause(800);
    await press('#drawHero summary');
    await until("document.getElementById('drawHero').open");
    assert.equal(await evaluate("document.getElementById('drawHero').open"),true);
    await press('#artExample');
    await press('#drawHero canvas');
    await screenshot('author-draw');
    await press('#cabCreateSubmit');
    await until("activeGame?.art && window.BABYLON?.EngineStore.LastCreatedScene?.getTransformNodeByName('pixel-hero')?.isEnabled()");
    await pause(900);
    await screenshot('author-museum');
    const art=await evaluate("activeGame.art");
    await press('#modalCloseBtn');
    await send('Page.reload',{});
    await pause(500);
    await until("typeof loadDrafts==='function' && loadDrafts()[0]?.art?.length===144");
    assert.equal(await evaluate('loadDrafts()[0].art'),art);
    await evaluate("openWorkspace('cabinet','my-games');void 0");
    await until("document.getElementById('authorProgress').textContent.includes('Художник')");
    const quest=makeDemoGame('Кот собирает звёзды в космосе',null,{mode:'quest',difficulty:'normal'});
    await evaluate("upsertDraft('Кот в космосе',{source:'demo',game:"+JSON.stringify(quest)+"}).then(d=>openGameModal(buildPreviewGame(d)))");
    for(let i=1;i<=4;i++){
      await until("!questEditor.hidden && !applyQuestObject.disabled");
      await evaluate("questObject.value='item-0';questObject.dispatchEvent(new Event('change'));void 0");
      await press('#quickEdits button:nth-child('+i+')');
      await until("questObjectFeedback.textContent.includes('Версия "+(i+1)+" сохранена')");
    }
    await press('#modalCloseBtn');
    assert.deepEqual(errors,[]);
    console.log('Рисунок, объёмный герой и повторное открытие профиля прошли.');
  }else if(process.argv.includes('--tour')){
    const {tour}=await import('./tour.browser.mjs');
    await tour({url,evaluate,send,until,pause,screenshot});
    assert.deepEqual(errors,[]);
  }else if(process.argv.includes('--audit')){
    await checkCampaign({evaluate,send,until,pause,screenshot});
    assert.deepEqual(errors,[]);
  }else if(process.argv.includes('--program')){
    const {checkStudio,checkProgramEdits,checkOffline,checkWorld}=await import('./forge.browser.mjs');
    await checkStudio({evaluate,send,until,pause,screenshot});
    await checkProgramEdits({evaluate,send,until,pause,screenshot});
    await checkWorld({evaluate,send,until,pause,screenshot});
    await checkOffline({url,evaluate,send,until,pause,screenshot});
    assert.deepEqual(errors,[]);
  }else await checkExistingGames();
  console.log('Ввод',JSON.stringify([...trusted].sort()));
  console.log('Кнопки',JSON.stringify([...tested].sort()));
  async function checkExistingGames(){
  const {driver}=await import('./tour.browser.mjs');
  const {press}=driver({send,evaluate,until,pause,screenshot});
  const {checkExpedition} = await import('./expedition.browser.mjs');
  await checkExpedition({send,evaluate,until,screenshot,pause});
  if(process.argv.includes('--expedition'))return assert.deepEqual(errors,[]);
  const cta = ".hero-actions button";
  const hoverPoint = await evaluate(`(() => { const rect = document.querySelector('${cta}').getBoundingClientRect(); return {x: rect.x + rect.width / 2, y: rect.y + rect.height / 2}; })()`);
  assert.match(await evaluate(`getComputedStyle(document.querySelector('${cta}')).transitionProperty`), /scale/);
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...hoverPoint });
  await until(`Number(getComputedStyle(document.querySelector('${cta}')).scale) > 1.03`);
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await until(`getComputedStyle(document.querySelector('${cta}')).scale === '1'`);
  await send('Emulation.setEmulatedMedia', { features: [] });
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 8, y: 8 });
  await until(`getComputedStyle(document.querySelector('${cta}')).scale === '1'`);
  await evaluate("document.querySelector('#arcade').scrollIntoView({ behavior: 'instant' });");
  await until("[...document.querySelectorAll('#arcadeGrid img')].every(image => image.complete && image.naturalWidth)");
  await pause(650);
  await screenshot('igrolab-gallery');
  assert.equal(await evaluate("(() => { const card = document.querySelector('#arcadeGrid > button'); card.focus(); return document.activeElement === card; })()"), true);
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
  await until("document.querySelector('#modalTitle').textContent === 'Космо-кот и метеоры' && !document.querySelector('#gameModal').hidden");
  await until("document.getElementById('questStatus').textContent.includes('0 из 5')");
  assert.equal(await evaluate(`${activeCamera}.mode === BABYLON.Camera.PERSPECTIVE_CAMERA`), true);
  await press('#modalCloseBtn');
  for (const [index, title, status] of [
    [1, 'Тайна лесной тропы', 'Доберись до выхода'],
    [2, 'Подводный замок краба', '0 из 4'],
  ]) {
    await press('[data-slide="1"]');
    await until("featured==="+index);
    await pause(480);
    await press('#arcadeGrid [data-place=center]');
    await until(`document.getElementById('modalTitle').textContent === ${JSON.stringify(title)} &&
      document.getElementById('questStatus').textContent.includes(${JSON.stringify(status)})`);
    assert.equal(await evaluate(`${activeCamera}.mode === BABYLON.Camera.PERSPECTIVE_CAMERA`), true);
    await press('#modalCloseBtn');
  }
  await evaluate(`document.querySelector('#ideaInput').value = 'Робот в космосе'; document.querySelector('[data-voice-for=ideaInput]').click()`);
  assert.equal(await evaluate('window.testSpeech.lang'), 'ru-RU');
  assert.match(await evaluate("document.getElementById('studioVoiceStatus').textContent"), /Слушаю/);
  await evaluate(`
    window.testSpeech.result('должен доставить 4 звезды к порталу');
    document.querySelector('[data-voice-for=ideaInput]').click();
  `);
  assert.equal(await evaluate("document.getElementById('ideaInput').value"), 'Робот в космосе должен доставить 4 звезды к порталу');
  assert.equal(await evaluate("document.getElementById('screen-landing').classList.contains('is-active')"), true);
  await press('#createGameSubmit');
  assert.equal(await evaluate("document.querySelector('#authHeading').textContent"), 'Регистрация');
  await evaluate(`
    document.querySelector('#authLogin').value = 'КосмоРобот';
    document.querySelector('#authPassword').value = 'igrolab-demo-2026';
    document.querySelector('#authForm').requestSubmit();
  `);
  await until("document.getElementById('cab-panel-create').classList.contains('is-active') && document.querySelector('#navAuthBtn').textContent === 'Кабинет'");
  assert.match(await evaluate("document.querySelector('#cabIdeaInput').value"), /Робот в космосе/);
  await evaluate(`
    document.querySelector('.site-header [data-logo-home]').click();
    document.getElementById('createGameSubmit').click();
  `);
  assert.equal(await evaluate("document.getElementById('cab-panel-create').classList.contains('is-active')"), true);
  assert.equal(await evaluate("document.getElementById('gameModal').hidden"), true);
  assert.equal(await evaluate("JSON.parse(localStorage.getItem('igrolab_drafts_v1') || '[]').length"), 0);
  assert.match(await evaluate("document.querySelector('#cabIdeaInput').value"), /Робот в космосе/);
  await pause(320);
  await screenshot('igrolab-voice');
  await evaluate(`
    document.querySelector('[data-voice-for=cabIdeaInput]').click();
    window.testSpeech.onerror({error: 'not-allowed'});
  `);
  assert.match(await evaluate("document.getElementById('cabVoiceStatus').textContent"), /не разрешил доступ/);
  assert.match(await evaluate("document.getElementById('cabIdeaInput').value"), /Робот в космосе/);
  await evaluate(`
    document.querySelector('[data-voice-for=cabIdeaInput]').click();
    document.querySelector('[data-cab-tab=my-games]').click();
  `);
  assert.equal(await evaluate('window.testSpeech.aborted'), true);
  await press('[data-cab-tab=create]');
  await press('#cabCreateSubmit');
  await until("document.querySelector('#questStatus').textContent.includes('0 из 4')");
  await until("!document.getElementById('questViewControls').hidden");
  await until(`(() => {
    const dialog = document.querySelector('#gameModal .modal-dialog').getBoundingClientRect();
    return Math.abs(dialog.x) < 2 && Math.abs(dialog.y) < 2 &&
      Math.abs(innerWidth - dialog.width) < 3 && Math.abs(innerHeight - dialog.height) < 3;
  })()`);
  const traveler = "BABYLON.EngineStore.LastCreatedScene.getTransformNodeByName('world-traveler')";
  await until("BABYLON.EngineStore.LastCreatedScene?.getTransformNodeByName('world-traveler')!=null");
  const travelerX = await evaluate(traveler + '.position.x');
  await until(`Math.abs(${traveler}.position.x - ${travelerX}) > .05`);
  await screenshot('igrolab-3d-desktop');
  const position = "BABYLON.EngineStore.LastCreatedScene.getTransformNodeByName('hero').position";
  assert.ok(await evaluate(`${activeCamera}.position.y < 5 && ${activeCamera}.position.z > ${position}.z`));
  const originalZ = await evaluate(position + '.z');
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'w', code: 'KeyW', windowsVirtualKeyCode: 87 });
  await until(`${position}.z < ${originalZ} - .35`);
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'w', code: 'KeyW', windowsVirtualKeyCode: 87 });
  await send('Page.bringToFront');
  await send('Emulation.setFocusEmulationEnabled', { enabled: true });
  await clickVisible('#questMouseLock');
  await until("document.pointerLockElement || document.getElementById('questMouseLock').textContent.includes('перетащи')");
  if (await evaluate("document.pointerLockElement?.id === 'questCanvas'")) {
    const lockedYaw = await evaluate(activeCamera + '.rotation.y');
    await evaluate("document.dispatchEvent(new MouseEvent('mousemove', { movementX: 85, movementY: 0 }))");
    await until(`Math.abs(${activeCamera}.rotation.y - ${lockedYaw}) > .2`);
    await evaluate("document.exitPointerLock()");
    await until("!document.pointerLockElement");
    console.log('Edge: захват мыши работает.');
  } else console.log('Edge: тестовый браузер отклонил захват мыши. Проверяем обзор перетаскиванием.');
  const dragStart = await evaluate(`(() => {
    const canvas = document.getElementById('questCanvas');
    canvas.scrollIntoView({ block: 'center', behavior: 'instant' });
    const rect = canvas.getBoundingClientRect();
    return { x: rect.x + rect.width * .56, y: rect.y + rect.height * .44 };
  })()`);
  const dragEnd = { x: dragStart.x + 82, y: dragStart.y };
  const forwardX = await evaluate(activeCamera + '.getForwardRay().direction.x');
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...dragStart });
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', button: 'left', clickCount: 1, ...dragStart });
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', buttons: 1, ...dragEnd });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', button: 'left', clickCount: 1, ...dragEnd });
  await until(`${activeCamera}.getForwardRay().direction.x < ${forwardX} - .2`);
  await setQuestView('first');
  await until("!BABYLON.EngineStore.LastCreatedScene.getTransformNodeByName('hero').isEnabled()");
  await screenshot('igrolab-first-person');
  await setQuestView('follow');
  if (await evaluate('document.fullscreenEnabled')) {
    await clickVisible('#questFullscreen');
    await until("document.fullscreenElement?.id === 'gameModal' || !document.getElementById('questViewFeedback').hidden");
    if (await evaluate("document.fullscreenElement?.id === 'gameModal'")) {
      await clickVisible('#questFullscreen');
      await until("!document.fullscreenElement");
      console.log('Edge: системный полноэкранный режим работает.');
    }
  }
  await evaluate(`
    document.getElementById('reviseQuest').click();
    document.querySelector('[data-voice-for=editGameIdea]').click();
    window.testSpeech.result('Сделай 6 звёзд и убери препятствия');
    window.testSpeech.onend();
  `);
  await press('#saveEditGameBtn');
  await until("document.querySelector('#questStatus').textContent.includes('0 из 6')");
  assert.match(await evaluate("document.querySelector('#modalBadge').textContent"), /Версия 2/);

  const firstItem = "BABYLON.EngineStore.LastCreatedScene.getTransformNodeByName('item-0')";
  await until("!document.getElementById('questEditor').hidden");
  await setQuestView('map');
  await evaluate("document.querySelector('#questCanvas').scrollIntoView({ block: 'center', behavior: 'instant' })");
  await pause(250);
  const objectPoint = await objectScreenPoint(firstItem);
  const originalItem = await evaluate(firstItem + '.position.asArray()');
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...objectPoint });
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', button: 'left', clickCount: 1, ...objectPoint });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', button: 'left', clickCount: 1, ...objectPoint });
  await until("document.getElementById('questObject').value === 'item-0'");
  await press('#cancelQuestObject');
  await until("document.getElementById('questObjectForm').hidden");
  await evaluate("questObject.value='item-0';questObject.dispatchEvent(new Event('change'));void 0");
  await until("!document.getElementById('questObjectForm').hidden");
  await press('[data-voice-for=questObjectPrompt]');
  await evaluate(`
    window.testSpeech.result('Сделай интереснее');
    window.testSpeech.onend();
    document.getElementById('applyQuestObject').click();
  `);
  await until("document.getElementById('questObjectFeedback').textContent.includes('Варианты')");
  assert.match(await evaluate("document.querySelector('#modalBadge').textContent"), /Версия 2/);
  await evaluate(`
    document.getElementById('questObjectPrompt').value = '';
    document.querySelector('[data-voice-for=questObjectPrompt]').click();
    window.testSpeech.result('Перенеси к выходу');
    window.testSpeech.onend();
  `);
  assert.equal(await evaluate("document.getElementById('questObjectPrompt').value"), 'Перенеси к выходу');
  await screenshot('igrolab-object-voice-editor');
  await press('#applyQuestObject');
  await until("document.getElementById('questObjectFeedback').textContent.includes('Версия 3 сохранена')");
  const newItem = await evaluate(firstItem + '.position.asArray()');
  assert.notDeepEqual([newItem[0], newItem[2]], [originalItem[0], originalItem[2]]);
  assert.ok(newItem[2] < -4);
  const savedEdit = await evaluate("loadDrafts()[0].gameSpec.objectEdits['item-0']");
  assert.deepEqual([savedEdit.x * 2.3, savedEdit.z * 2.3], [newItem[0], newItem[2]]);

  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await send('Emulation.setTouchEmulationEnabled', { enabled: true });
  await pause(300);
  await screenshot('igrolab-3d-mobile');
  const touchPosition = await evaluate(position + '.z');
  const point = await evaluate(`(() => { const rect = document.querySelector('[data-direction=up]').getBoundingClientRect(); return {x: rect.x + rect.width / 2, y: rect.y + rect.height / 2}; })()`);
  await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
  await until(`${position}.z < ${touchPosition} - .22`);
  await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  const touchDriver=driver({send,evaluate,until,pause,screenshot});
  await touchDriver.size(390,844,true);
  for (const [dir,axis] of [['down','z'],['left','x'],['right','x']]) {
    const start=await evaluate(position+'.'+axis);
    await touchDriver.press('[data-direction='+dir+']','Math.abs('+position+'.'+axis+' - ('+start+'))>.18');
  }
  const touchYaw = await evaluate(activeCamera + '.rotation.y');
  const swipe = await evaluate(`(() => {
    const rect = document.getElementById('questCanvas').getBoundingClientRect();
    return { x: rect.x + rect.width * .53, y: rect.y + rect.height * .45 };
  })()`);
  await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [swipe] });
  await send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: swipe.x + 55, y: swipe.y }] });
  await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await until(`Math.abs(${activeCamera}.rotation.y - ${touchYaw}) > .12`);
  await setQuestView('map');
  const fourthItem = "BABYLON.EngineStore.LastCreatedScene.getTransformNodeByName('item-4')";
  const touchItem = await objectScreenPoint(fourthItem);
  await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [touchItem] });
  await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await until("document.getElementById('questObject').value === 'item-4'");
  await evaluate(`
    document.querySelector('[data-voice-for=questObjectPrompt]').click();
    window.testSpeech.result('Убери его');
    window.testSpeech.onend();
    document.getElementById('applyQuestObject').click();
  `);
  await until("document.getElementById('questObjectFeedback').textContent.includes('Версия 4 сохранена')");
  await until("document.querySelector('#questStatus').textContent.includes('0 из 5')");
  assert.equal(await evaluate(fourthItem), null);
  await press('#publishQuest');
  await until("document.getElementById('publishFeedback').textContent.startsWith('Готово')");

  await send('Emulation.setTouchEmulationEnabled', { enabled: false });
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 980, deviceScaleFactor: 1, mobile: false });
  await press('#shareQuestFeed');
  await until("document.getElementById('screen-messenger').classList.contains('is-active') && !document.getElementById('fbAttachedCard').hidden && document.querySelectorAll('#fbFeedList .fb-post').length === 3");
  assert.equal(await evaluate("document.getElementById('msgList')"), null);
  assert.doesNotMatch(await evaluate("document.getElementById('screen-messenger').textContent"), /Команда Игролаба/);
  await evaluate(`
    document.getElementById('fbPostInput').value = 'Друзья, попробуйте пройти мою новую станцию на 5 звёзд!';
  `);
  await press('#fbPublishBtn');
  await until("document.querySelectorAll('#fbFeedList .fb-post').length === 4 && document.querySelector('#fbFeedList .fb-post .fb-post-author')?.textContent === 'КосмоРобот'");
  await until("document.querySelector('#fbFeedList .fb-post:first-child img[src*=game-covers]')?.naturalWidth > 0");
  await pause(200);
  await screenshot('igrolab-messenger');
  await press('#fbGamePickerButton');
  await until("document.querySelector('.pick-games[open] .btn--outline')");
  await press('.pick-games .btn--outline');
  await until("!document.querySelector('#fbAttachedCard').hidden");
  await press('#fbDetachGameBtn');
  await send('Emulation.setDeviceMetricsOverride', { width:390, height:844, deviceScaleFactor:1, mobile:true });
  await evaluate("window.scrollTo(0,420)");
  await pause(500);
  assert.equal(await evaluate("document.querySelector('.fb-nav').getBoundingClientRect().bottom"), 844);
  assert.equal(await evaluate("document.documentElement.scrollWidth"), 390);
  await evaluate("window.scrollTo(0,0)");
  await send('Emulation.setDeviceMetricsOverride', { width:1440, height:980, deviceScaleFactor:1, mobile:false });
  await press('#fbProfileBtn');
  await until("!document.getElementById('fbProfilePanel').hidden");
  assert.equal(await evaluate("document.getElementById('fbProfileName').textContent"), 'КосмоРобот');
  assert.equal(await evaluate("document.getElementById('fbStatPosts').textContent"), '1');
  assert.equal(await evaluate("document.getElementById('fbStatGames').textContent"), '1');
  await evaluate(`
    document.getElementById('fbToggleEditProfile').click();
    document.querySelector('[data-avatar-choice=robot]').click();
    document.getElementById('fbNicknameInput').value = 'ЗвёздныйПилот';
    document.getElementById('fbBioInput').value = 'Строю космические уровни в 3D';
    document.getElementById('fbSaveProfileBtn').click();
  `);
  await until("document.getElementById('fbProfileBio').textContent === 'Строю космические уровни в 3D' && document.getElementById('fbProfileForm').hidden");
  assert.equal(await evaluate("document.getElementById('fbProfileName').textContent"), 'ЗвёздныйПилот');
  assert.equal(await evaluate("document.getElementById('fbProfileAvatar').textContent"), '🤖');
  assert.equal(await evaluate("document.getElementById('fbStatGames').textContent"), '1');
  await send('DOM.enable');
  const png = resolve('public/logo-mark.png');
  const jpg = resolve('public/logo-full.jpg');
  const jpeg = join(directory, 'avatar.jpeg');
  await copyFile(jpg, jpeg);
  const unsupported = join(directory, 'avatar.txt');
  await writeFile(unsupported, 'Обычный текст', 'utf8');
  const openAvatarEditor = "document.getElementById('fbToggleEditProfile').click()";
  const avatarPreviewReady = "document.getElementById('fbAvatarPreview').naturalWidth === 256 && document.getElementById('fbProfileFeedback').textContent.includes('Картинка готова')";
  const uploadedAvatar = "document.querySelector('#fbProfileAvatar img')";
  await evaluate(openAvatarEditor);
  await selectAvatarFile(unsupported);
  await until("document.getElementById('fbProfileFeedback').textContent.includes('PNG, JPEG или JPG')");
  await selectAvatarFile(png);
  await until(avatarPreviewReady);
  await press('#fbCancelProfileEdit');
  assert.equal(await evaluate(uploadedAvatar), null);
  await evaluate(openAvatarEditor);
  await selectAvatarFile(png);
  await until(avatarPreviewReady);
  await press('#fbSaveProfileBtn');
  await until(uploadedAvatar + '?.naturalWidth === 256');
  const firstAvatar = await evaluate(uploadedAvatar + '.src');
  await evaluate(openAvatarEditor);
  await selectAvatarFile(jpeg);
  await until(avatarPreviewReady);
  await press('#fbSaveProfileBtn');
  await until(`document.getElementById('fbProfileForm').hidden && ${uploadedAvatar}?.naturalWidth === 256 && ${uploadedAvatar}.src !== ${JSON.stringify(firstAvatar)}`);
  const replacement = await evaluate(uploadedAvatar + '.src');
  assert.notEqual(replacement, firstAvatar);
  await evaluate(`
    document.getElementById('fbToggleEditProfile').click();
    document.querySelector('[data-avatar-choice=cat]').click();
    document.getElementById('fbSaveProfileBtn').click();
  `);
  await until("document.getElementById('fbProfileAvatar').textContent === '🐱' && document.getElementById('fbProfileForm').hidden");
  assert.equal(await evaluate(uploadedAvatar), null);
  await evaluate(openAvatarEditor);
  await selectAvatarFile(jpg);
  await until(avatarPreviewReady);
  await press('#fbSaveProfileBtn');
  await until(uploadedAvatar + '?.naturalWidth === 256');
  await screenshot('igrolab-custom-avatar');
  await evaluate("renderPublishedGames()");
  assert.equal(await evaluate("document.querySelector('#publishedGames').childElementCount"), 0);
  assert.equal(await evaluate("document.querySelector('#publishedGames').hidden"), true);
  await press('#fbGamesFeedBtn');
  await until("document.querySelectorAll('#fbFeedList .fb-post').length === 3");
  await press('#fbProfileBtn');
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await send('Emulation.setTouchEmulationEnabled', { enabled: true });

  await press('#fbLogoutBtn');
  await until("document.querySelector('#navAuthBtn').textContent === 'Войти'");
  await evaluate('localStorage.clear()');
  await send('Page.navigate', { url });
  await until("document.querySelectorAll('#publishedGames .game-card').length === 1");
  assert.equal(await evaluate("document.querySelectorAll('#publishedGames > button.game-card').length"), 1);
  assert.doesNotMatch(await evaluate("document.querySelector('#publishedGames').textContent"), /Играть/);
  assert.equal(await evaluate("document.querySelector('#navAuthBtn').textContent"), 'Войти');
  await press('#navAuthBtn');
  await evaluate(`
    document.querySelector('#authLogin').value = 'ВторойИгрок';
    document.querySelector('#authPassword').value = 'igrolab-demo-2026';
    document.querySelector('#authForm').requestSubmit();
  `);
  await until("document.querySelector('#navAuthBtn').textContent === 'Кабинет'");
  await evaluate("fetch('/api/v1/session').then(r => r.json()).then(result => window.checkedLogin = result.data.login); void 0");
  await until("window.checkedLogin === 'ВторойИгрок'");
  assert.equal(await evaluate("document.cookie.includes('igrolab_session')"), false);
  await press('.site-header [data-logo-home]');
  assert.match(await evaluate("document.querySelector('#publishedGames .game-author').textContent"), /ЗвёздныйПилот/);
  await press('[data-slide="-1"]');
  await until("document.querySelector('#publishedGames button').dataset.place==='center'");
  await pause(500);
  await press('#publishedGames button');
  await until("document.querySelector('#questStatus').textContent.includes('0 из 5')");
  assert.equal(await evaluate("document.querySelector('#publishQuest').hidden"), true);
  assert.equal(await evaluate("document.querySelector('#shareQuestFeed').hidden"), true);
  assert.equal(await evaluate("document.querySelector('#questEditor').hidden"), true);
  assert.deepEqual(await evaluate(`[${firstItem}.position.x, ${firstItem}.position.z]`), [newItem[0], newItem[2]]);
  assert.equal(await evaluate(fourthItem), null);

  await evaluate(`
    document.getElementById('modalCloseBtn').click();
    document.querySelector('[data-workspace=cabinet]').click();
    document.querySelector('[data-cab-tab=idea-help]').click();
    document.getElementById('gameReference').value = 'Питомцы';
    document.getElementById('inspirationLookup').requestSubmit();
  `);
  await until("!document.getElementById('inspirationAnswers').hidden");
  assert.equal(await evaluate("document.getElementById('inspirationDescription').hidden"), true);
  assert.equal(await evaluate("document.getElementById('inspirationTitle').textContent"), 'Питомцы');
  assert.equal(await evaluate("document.getElementById('inspirationBorrowLabel').textContent"), 'Что возьмёшь в свою игру?');
  await evaluate(`
    document.getElementById('gameReference').value = 'https://www.roblox.com/games/920587237';
    document.getElementById('inspirationLookup').requestSubmit();
  `);
  await until("document.getElementById('inspirationDescription').textContent.includes('питомцев')");
  assert.equal(await evaluate('document.documentElement.scrollWidth <= document.documentElement.clientWidth'), true);
  await screenshot('igrolab-inspiration-mobile');
  await evaluate(`
    document.getElementById('inspirationLiked').value = 'Собирать питомцев';
    document.getElementById('inspirationBorrow').value = 'Лиса ищет 4 звезды и спасает друзей';
    document.getElementById('inspirationAnswers').requestSubmit();
  `);
  assert.equal(await evaluate("document.getElementById('cabIdeaInput').value"),
    'Моя игра: Лиса ищет 4 звезды и спасает друзей. Что понравилось: Собирать питомцев');
  assert.equal(await evaluate("document.getElementById('cab-panel-create').classList.contains('is-active')"), true);
  await evaluate(`
    document.querySelector('[data-workspace=messenger]').click();
  `);
  await until("document.getElementById('screen-messenger').classList.contains('is-active') && document.querySelectorAll('#fbFeedList .fb-post').length === 4");
  assert.equal(await evaluate("document.querySelector('#fbFeedList .fb-post-author').textContent"), 'ЗвёздныйПилот');
  await until("document.querySelector('#fbFeedList .fb-post .fb-avatar img')?.naturalWidth === 256");
  assert.equal(await evaluate('document.documentElement.scrollWidth <= document.documentElement.clientWidth'), true);
  await press('#fbFeedList .fb-post [data-like-post]');
  await until("document.querySelector('#fbFeedList .fb-post [data-like-post]').getAttribute('aria-pressed') === 'true'");
  assert.match(await evaluate("document.querySelector('#fbFeedList .fb-post .fb-likes-stat').textContent"), /1/);
  await evaluate(`(() => {
    const form = document.querySelector('#fbFeedList .fb-post .fb-comment-form');
    form.querySelector('.fb-comment-input').value = 'Ссылка https://example.org';
    form.requestSubmit();
  })()`);
  await until("document.querySelector('#fbFeedList .fb-post .fb-comment-feedback').textContent.includes('ссылок')");
  assert.equal(await evaluate("document.querySelectorAll('#fbFeedList .fb-post:first-child .fb-comment').length"), 0);
  await evaluate(`(() => {
    const form = document.querySelector('#fbFeedList .fb-post .fb-comment-form');
    form.querySelector('.fb-comment-input').value = 'Прошёл все 5 звёзд, отличная станция!';
    form.requestSubmit();
  })()`);
  await until("document.querySelectorAll('#fbFeedList .fb-post:first-child .fb-comment').length === 1");
  assert.match(await evaluate("document.querySelector('#fbFeedList .fb-post:first-child .fb-comment-author').textContent"), /ВторойИгрок/);
  await press('#fbFeedList .fb-post:first-child [data-play-post]');
  await until("!document.getElementById('gameModal').hidden && document.querySelector('#questStatus').textContent.includes('0 из 5')");
  assert.equal(await evaluate("document.querySelector('#publishQuest').hidden"), true);
  assert.equal(await evaluate("document.querySelector('#shareQuestFeed').hidden"), true);
  assert.equal(await evaluate("document.querySelector('#remixQuest').hidden"), false);
  assert.deepEqual(await evaluate(`[${firstItem}.position.x, ${firstItem}.position.z]`), [newItem[0], newItem[2]]);
  await press('#modalCloseBtn');

  // Проверка мобильной раскладки «Создать игру», старого черновика и двух веток «Удиви меня»
  await evaluate(`(() => {
    localStorage.setItem('igrolab_drafts_v1', JSON.stringify([
      {
        id: 'draft-other-owner',
        owner: 'КосмоРобот',
        idea: 'Чужая игра другого профиля',
        updatedAt: Date.now() - 5000,
        version: 1,
        gameSpec: { title: 'Чужая станция', story: 'Чужой сюжет.', theme: 'space', hero: 'robot', item: 'star', mission: 'deliver', count: 4, obstacles: 2, speed: 3, mode: 'quest', difficulty: 'normal' }
      },
      {
        id: 'draft-legacy-unowned',
        idea: 'Старый черновик без автора',
        updatedAt: Date.now() - 9000,
        version: 1,
        gameSpec: { title: 'Старый океан', story: 'Ракушки на рифе.', theme: 'ocean', hero: 'crab', item: 'shell', mission: 'collect', count: 3, obstacles: 2, speed: 3 }
      }
    ]));
    document.querySelector('[data-workspace=cabinet]').click();
    document.querySelector('[data-cab-tab=create]').click();
  })()`);
  await until("document.getElementById('cab-panel-create').classList.contains('is-active') && !document.getElementById('legacyDraftsBanner').hidden");
  assert.equal(await evaluate(`(() => {
    const controls = [
      ...document.querySelectorAll('#createDifficultyGroup button'),
      ...document.querySelectorAll('#cabCreateForm .prompt-actions button, #cabCreateSubmit'),
    ];
    return controls.length === 6 && document.documentElement.scrollWidth <= document.documentElement.clientWidth &&
      controls.every(btn => {
        const { left, right, width, height } = btn.getBoundingClientRect();
        return left >= 0 && right <= document.documentElement.clientWidth && width > 0 && height >= 44;
      });
  })()`), true);
  assert.equal(await evaluate("document.querySelector('[data-create-mode]')"), null);
  assert.equal(await evaluate("document.querySelector('[data-create-difficulty=normal]').getAttribute('aria-pressed')"), 'true');

  // Ветка «Удиви меня» без подтверждённых своих игр: 3 вопроса по одному + проверка сохранения ответов при сбое
  const callsBeforeQuiz = generateCalls;
  await evaluate(`
    document.querySelector('[data-create-difficulty=easy]').click();
    document.getElementById('surpriseMeBtn').click();
  `);
  await until("!document.getElementById('surpriseQuiz').hidden && document.getElementById('surpriseProgress').textContent === '1 из 3'");
  assert.equal(generateCalls, callsBeforeQuiz);
  await press('#surpriseOptions .prompt-chip');
  await press('#surpriseNextBtn');
  await until("document.getElementById('surpriseProgress').textContent === '2 из 3'");
  await press('#surpriseBackBtn');
  await until("document.getElementById('surpriseProgress').textContent === '1 из 3'");
  await press('#surpriseCloseBtn');
  await until("document.getElementById('surpriseQuiz').hidden");
  await press('#surpriseMeBtn');
  await until("!document.getElementById('surpriseQuiz').hidden && !document.getElementById('surpriseNextBtn').disabled");
  await evaluate("document.querySelector('#surpriseOptions .prompt-chip').click();surpriseNextBtn.click()");
  await until("document.getElementById('surpriseProgress').textContent === '2 из 3'");
  assert.equal(generateCalls, callsBeforeQuiz);
  await evaluate(`
    document.getElementById('surpriseAnswer').value = 'Пробираться мимо патрульных роботов';
    document.getElementById('surpriseNextBtn').click();
  `);
  await until("document.getElementById('surpriseProgress').textContent === '3 из 3'");
  assert.equal(generateCalls, callsBeforeQuiz);

  failNextSurprise = true;
  await evaluate(`
    document.getElementById('surpriseAnswer').value = 'Ловкая лиса и тайные укрытия';
    document.getElementById('surpriseNextBtn').click();
  `);
  await until("document.getElementById('surpriseStatus').textContent.includes('не ответил')");
  assert.equal(await evaluate("document.getElementById('surpriseAnswer').value"), 'Ловкая лиса и тайные укрытия');
  assert.equal(await evaluate("document.getElementById('surpriseProgress').textContent"), '3 из 3');

  failNextSurprise = false;
  await press('#surpriseNextBtn');
  await until("!document.getElementById('gameModal').hidden && document.querySelector('#questStatus').textContent.includes('Патруль')");
  assert.equal(generateCalls, callsBeforeQuiz + 2);
  assert.equal(lastPreferences, null);

  // Проверка 3D-патруля, лучей обзора и сенсорного управления на мобильном экране
  assert.equal(await evaluate("Boolean(BABYLON.EngineStore.LastCreatedScene.getTransformNodeByName('patrol-0')) && Boolean(BABYLON.EngineStore.LastCreatedScene.getTransformNodeByName('patrol-1'))"), true);
  assert.equal(await evaluate("BABYLON.EngineStore.LastCreatedScene.meshes.filter(m => m.name === 'vision-cone').length"), 2);
  const patrolStartZ = await evaluate(position + '.z');
  const patrolUpBtn = await evaluate(`(() => { const rect = document.querySelector('[data-direction=up]').getBoundingClientRect(); return {x: rect.x + rect.width / 2, y: rect.y + rect.height / 2}; })()`);
  await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [patrolUpBtn] });
  await until(`${position}.z < ${patrolStartZ} - .22`);
  await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await screenshot('igrolab-patrol-mobile');
  await press('#modalCloseBtn');

  // Подтверждение старого черновика и ветка «Удиви меня» с историей (используются только игры ВторойИгрок)
  await press('#claimLegacyDraftsBtn');
  await until("document.getElementById('legacyDraftsBanner').hidden");
  const callsBeforeHistory = generateCalls;
  await press('[data-create-difficulty=hard]');
  await press('#surpriseMeBtn');
  await evaluate("document.getElementById('surpriseMeBtn').click()");
  await until("!document.getElementById('gameModal').hidden && document.querySelector('#questGoal').textContent.includes('сложная сложность')");
  assert.equal(generateCalls, callsBeforeHistory + 1);
  assert.equal(await evaluate("document.getElementById('surpriseQuiz').hidden"), true);
  assert.equal(lastPreferences?.length, 2);
  assert.equal(lastPreferences.some(item => item.theme === 'space' && item.hero === 'robot'), false);
  await press('#modalCloseBtn');

  // Ремикс «Сделать по-своему» под вторым ником, повторный ремикс, голосовая правка у лодки, публикация и проверка источника
  await press('[data-workspace=messenger]');
  await until("document.getElementById('screen-messenger').classList.contains('is-active') && Boolean(document.querySelector('[data-remix-post=seed-crab-reef]'))");
  const origCrabItem = (await (await fetch(`${url}api/v1/games/seed-crab-reef`)).json()).data.game;
  await press('[data-remix-post=seed-crab-reef]');
  await until("!document.getElementById('gameModal').hidden && !document.getElementById('questEditor').hidden && !document.getElementById('questRemixBar').hidden");
  assert.match(await evaluate("document.getElementById('questRemixCaption').textContent"), /По мотивам игры «Подводный замок краба».*Тёма_8бит/);
  const firstRemixDraftId = await evaluate("loadDrafts()[0].id");

  await evaluate(`
    document.getElementById('questObject').value = 'item-0';
    document.getElementById('questObject').dispatchEvent(new Event('change'));
    showObjectEditor('item-0');
    document.querySelector('[data-voice-for=questObjectPrompt]').click();
    window.testSpeech.result('Спрячь его у лодки');
    window.testSpeech.onend();
    document.getElementById('applyQuestObject').click();
  `);
  await until("document.getElementById('questObjectFeedback').textContent.includes('Версия 2 сохранена')");
  await press('#publishQuest');
  await until("document.getElementById('publishFeedback').textContent.startsWith('Готово')");
  await press('#shareQuestFeed');
  await until("document.getElementById('screen-messenger').classList.contains('is-active') && !document.getElementById('fbAttachedCard').hidden");
  await evaluate(`
    document.getElementById('fbPostInput').value = 'Сделал по-своему подводный квест и спрятал кристалл у лодки!';
    document.getElementById('fbComposerForm').requestSubmit();
  `);
  await until("document.querySelector('#fbFeedList .fb-post:first-child .fb-remix-origin')?.textContent.includes('По мотивам игры «Подводный замок краба»')");

  // Повторный ремикс той же игры создаёт отдельный черновик с новым ID
  await press('[data-remix-post=seed-crab-reef]');
  await until("!document.getElementById('gameModal').hidden && !document.getElementById('questEditor').hidden");
  const secondRemixDraftId = await evaluate("loadDrafts()[0].id");
  assert.notEqual(secondRemixDraftId, firstRemixDraftId);
  await press('#modalCloseBtn');

  // Переход к исходной игре открывает нетронутый оригинал, а недоступный источник сохраняет подпись и показывает сообщение
  await press('#fbFeedList .fb-post:first-child [data-open-origin]');
  await until("!document.getElementById('gameModal').hidden && document.getElementById('modalTitle').textContent === 'Подводный замок краба'");
  assert.equal(await evaluate("document.getElementById('publishQuest').hidden"), true);
  const unchangedCrab = (await (await fetch(`${url}api/v1/games/seed-crab-reef`)).json()).data.game;
  assert.deepEqual(unchangedCrab, origCrabItem);
  await evaluate(`
    activeGame.remixOf = { id: 'deleted-origin-id', title: 'Исчезнувшая игра', author: 'Автор' };
    document.getElementById('questRemixCaption').textContent = 'По мотивам игры «Исчезнувшая игра» · Автор: Автор';
    document.getElementById('questRemixBar').hidden = false;
  `);
  await press('#questOpenOriginBtn');
  await until("document.getElementById('questOriginFeedback').textContent.includes('недоступна')");
  assert.equal(await evaluate("document.getElementById('questRemixBar').hidden"), false);
  await press('#modalCloseBtn');
  await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: speechMock.identifier });
  const noVoice = await send('Page.addScriptToEvaluateOnNewDocument', { source: 'window.MediaRecorder = undefined; window.SpeechRecognition = undefined; window.webkitSpeechRecognition = undefined;' });
  await send('Page.navigate', { url });
  await until("document.readyState === 'complete' && Boolean(document.querySelector('#screen-landing.is-active'))");
  assert.equal(await evaluate(`(() => {
    const buttons = [...document.querySelectorAll('#studioForm .prompt-actions button')];
    return buttons.length === 2 && buttons.every(button => {
      const { left, right, width } = button.getBoundingClientRect();
      return left >= 0 && right <= document.documentElement.clientWidth && width > 0;
    });
  })()`), true);
  await press('[data-voice-for=ideaInput]');
  assert.match(await evaluate("document.getElementById('studioVoiceStatus').textContent"), /недоступен в этом браузере/);
  await until("document.querySelector('#navAuthBtn').textContent === 'Кабинет'");
  await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: noVoice.identifier });
  // Exercise the remaining genres with their own test user's request quota.
  await evaluate("gameApi('session',{action:'register',login:'ТестЛокаций',password:'local-map-test-2026'}).then(enterAccount);void 0");
  await until("loadUser()?.login==='ТестЛокаций'");
  for (const [biome, prompt] of [
    ['snow', 'Лиса ищет 3 ключа. Снежные горы, замок, метель, извилистая тропа'],
    ['islands', 'Лиса прыгает по облакам, 5 платформ'],
    ['puzzle', 'Головоломка, зажги все огоньки на поле ночью'],
    ['survival', 'Выживание у вулкана, робот уворачивается от метеоритного дождя'],
    ['race', 'Гонка ночью в городе, 6 ворот'],
    ['desert', 'Кот собирает 3 ключа. Пустыня на закате с пирамидой'],
  ]) {
    if (biome === 'race') {
      await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
      await send('Emulation.setTouchEmulationEnabled', { enabled: false });
    }
    await evaluate(`
      document.querySelector('[data-workspace=cabinet]').click();
      document.querySelector('[data-cab-tab=create]').click();
      document.querySelector('#cabIdeaInput').value = ${JSON.stringify(prompt)};
      document.getElementById('cabCreateSubmit').click();
    `);
    const label = { islands: 'Доберись', race: 'Секундомер', survival: 'Двигайся', puzzle: 'Зажги' }[biome] || '0 из 3';
    await until(`!document.getElementById('gameModal').hidden && document.querySelector('#questStatus').textContent.includes(${JSON.stringify(label)})`);
    await pause(750);
    await until("!!connectedWorld && !!activeGame.draftId");
    await screenshot('igrolab-world-' + biome);
    if (biome === 'desert') {
      for (const [key, zone] of [['s', 1], ['w', 0]]) {
        const input = {key, code: 'Key' + key.toUpperCase(), windowsVirtualKeyCode: key.toUpperCase().charCodeAt(0)};
        await send('Input.dispatchKeyEvent', {type:'keyDown', ...input});
        await until("!document.getElementById('travelZone').hidden");
        await send('Input.dispatchKeyEvent', {type:'keyUp', ...input});
        await clickVisible('#travelZone');
        await until("zoneZ === " + zone + " && !document.getElementById('questViewControls').hidden");
      }
    }
    if (biome === 'race') {
      const car = "BABYLON.EngineStore.LastCreatedScene.getTransformNodeByName('rally')";
      for (const [key, dir] of [['a','< -0.15'],['d','> 0.15']]) {
        const input = {key, code: 'Key' + key.toUpperCase(), windowsVirtualKeyCode: key.toUpperCase().charCodeAt(0)};
        await send('Input.dispatchKeyEvent', {type:'keyDown', ...input});
        await until(car + '.rotation.y ' + dir);
        await send('Input.dispatchKeyEvent', {type:'keyUp', ...input});
      }
      await clickVisible('#gameSound');
      assert.equal(await evaluate("document.querySelector('#gameSound').getAttribute('aria-pressed')"), 'false');
      await evaluate(`window.AudioContext = class extends AudioContext {
        constructor() {super(); window.raceContext = this}
        createOscillator() {
          window.notesPlayed = (window.notesPlayed || 0) + 1;
          return super.createOscillator();
        }
      }; void 0`);
      await clickVisible('#gameSound');
      await until("window.notesPlayed > 2 && raceContext.state === 'running'");
      await evaluate("sector = 2; startQuest(); void 0");
      await until("document.getElementById('questStatus').textContent.includes('Круг 1/2')");
      await pause(500);
      await screenshot('igrolab-circuit');
      assert.equal(await evaluate("document.getElementById('raceItem')"),null);
      await send('Input.dispatchKeyEvent',{type:'keyDown',key:' ',code:'Space',windowsVirtualKeyCode:32});
      await send('Input.dispatchKeyEvent',{type:'keyUp',key:' ',code:'Space',windowsVirtualKeyCode:32});
      await until("document.getElementById('questStatus').textContent.includes('Ускорение')");
      await until("document.getElementById('questGoal').textContent.includes('Банан')");
      await until("BABYLON.EngineStore.LastCreatedScene.transformNodes.filter(n => n.name.startsWith('opponent-')).length >= 2");
      await send('Emulation.setDeviceMetricsOverride', {width:390,height:844,deviceScaleFactor:1,mobile:true});
      await send('Emulation.setTouchEmulationEnabled', {enabled:true});
      await pause(500);
      await evaluate("startQuest(); void 0");
      await until("document.getElementById('raceItem') && document.getElementById('questStatus').textContent.includes('Круг 1/2')");
      await pause(450);
      await screenshot('igrolab-race-phone');
      const [gas, itemButton] = await evaluate(`['[data-direction=up]','#raceItem'].map((selector,id)=>{
        const rect = document.querySelector(selector).getBoundingClientRect();
        return {id,x:rect.x + rect.width/2,y:rect.y + rect.height/2};
      })`);
      assert.ok(itemButton.x < 390 && itemButton.y < 844 && itemButton.x > gas.x + 80);
      await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[gas]});
      await until("!document.getElementById('raceItem').disabled");
      await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[gas,itemButton]});
      await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[gas]});
      await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
      await until("document.getElementById('raceItem').disabled && document.getElementById('questStatus').textContent.includes('Ускорение')");
      assert.equal(await evaluate("BABYLON.EngineStore.LastCreatedScene.textures.find(t => t.name === 'atmosphere').getSize().width"),1024);
      await send('Emulation.setTouchEmulationEnabled', {enabled:false});
      await send('Emulation.setDeviceMetricsOverride', {width:1440,height:900,deviceScaleFactor:1,mobile:false});
      await until("window.innerWidth === 1440");
      await evaluate("startQuest(); void 0");
      await until("!document.getElementById('raceItem') && document.getElementById('questGoal').textContent.includes('Пробел')");

      await send('Input.dispatchKeyEvent', {type:'keyDown', key:'d', code:'KeyD', windowsVirtualKeyCode:68});
      await until("document.getElementById('questStatus').textContent.includes('Столкновение')");
      await send('Input.dispatchKeyEvent', {type:'keyUp', key:'d', code:'KeyD', windowsVirtualKeyCode:68});
      await until("document.getElementById('questStatus').textContent.includes('Круг 1/2')");

    }


    if (biome === 'puzzle') {
      await until("scenePreviews.has(activeGame.draftId)");
      await evaluate(`(async () => {
        const {lightPuzzle, toggleLights} = await import('./challenge.mjs');
        const board = lightPuzzle(activeGame.gameSpec);
        const scene = BABYLON.EngineStore.LastCreatedScene;
        for (let mask = 1; mask < 512; mask++) {
          const indices = board.map((_,i)=>i).filter(i=>mask & (1<<i));
          if (!indices.reduce(toggleLights,board).every(Boolean)) continue;
          for (const i of indices) {
            const pickedMesh = scene.getTransformNodeByName('cell-'+i).getChildMeshes()[0];
            scene.onPointerObservable.notifyObservers({pickInfo:{pickedMesh}}, BABYLON.PointerEventTypes.POINTERPICK);
          }
          break;
        }
      })()`);
      await until("document.getElementById('nextSector').offsetWidth > 0");
      await press('#nextSector');
      await until("sector === 2 && document.getElementById('questStatus').textContent.includes('Зажги')");
      assert.equal(await evaluate("document.getElementById('nextSector').offsetWidth"),0);
    }
    if (biome === 'puzzle') {
      await clickVisible('#questCanvas');
      await until("document.getElementById('questStatus').textContent.includes('Ходов')");
    } else if (['race', 'islands', 'survival'].includes(biome)) {
      assert.equal(await evaluate("activeGame.gameSpec.template"), biome);
      if (biome === 'islands') {
        const height = await evaluate(position + '.y');
        await clickVisible('#questControls ~ button.btn--primary');
        await until(position + '.y > ' + (height + .25));
        await until(position + '.y <= ' + (height + .05));
      }
      await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'w', code: 'KeyW', windowsVirtualKeyCode: 87 });
      await until(position + '.z < -.25');
      await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'w', code: 'KeyW', windowsVirtualKeyCode: 87 });
    } else assert.equal(await evaluate("activeGame.gameSpec.world.biome"), biome);
    assert.equal(await evaluate("BABYLON.EngineStore.LastCreatedScene.textures.find(t => t.name === 'atmosphere').getSize().width"), ['snow', 'islands', 'puzzle', 'survival'].includes(biome) ? 1024 : 2048);
    await press('#modalCloseBtn');
  }
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `
    const originalFetch = window.fetch;
    window.fetch = (input, options) => {
      if (input !== '/api/v1/speech') return originalFetch(input, options);
      if (!options) return Promise.resolve(Response.json({ enabled: true }));
      if (!options.body.size || !options.body.type.startsWith('audio/')) throw new Error('Empty recording');
      return Promise.resolve(Response.json({ text: 'Ночная гонка' }));
    };
  ` });
  await send('Page.navigate', { url });
  await until("document.readyState === 'complete' && document.querySelector('#navAuthBtn')?.textContent === 'Кабинет'");
  await press('[data-voice-for=ideaInput]');
  await until("document.getElementById('studioVoiceStatus').textContent.includes('Слушаю')");
  await pause(500);
  await press('[data-voice-for=ideaInput]');
  await until("document.getElementById('ideaInput').value.includes('Ночная гонка')");
  // Use a fresh author so an earlier scenario cannot consume this author's daily quota.
  await evaluate("gameApi('session',{action:'register',login:'ХранительДолины',password:'igrolab-example-test'}).then(data=>window.valleyLogin=data.login);void 0");
  await until("window.valleyLogin==='ХранительДолины'");
  await send('Page.navigate',{url});
  await until("document.readyState==='complete' && document.querySelector('#navAuthBtn').textContent==='Кабинет'");
  await evaluate(`
    document.querySelector('[data-workspace=cabinet]').click();
    document.querySelector('[data-cab-tab=create]').click();
    document.querySelector('[data-example*="пещеру"]').click();
    document.getElementById('cabCreateSubmit').click();
  `);
  await until("activeGame?.gameSpec?.adventure || document.getElementById('cabCreateFeedback').textContent.includes('Лимит')");
  assert.ok(await evaluate("!!activeGame?.gameSpec?.adventure"),await evaluate("document.getElementById('cabCreateFeedback').textContent"));
  await until("document.querySelector('#questStatus').textContent.includes('0/5')");
  const originalPlan = await evaluate("activeGame.gameSpec.adventure");
  await evaluate(`
    document.getElementById('reviseQuest').click();
    document.getElementById('editGameIdea').value='Сделай утро';
  `);
  await press('#saveEditGameBtn');
  await until("activeGame?.gameSpec?.world?.time==='day' && document.querySelector('#questStatus').textContent.includes('0/5')");
  for (const [btn,time] of [['undoDraft','night'],['redoDraft','day']]) {
    await press('#reviseQuest');
    await press('#'+btn);
    await until("activeGame?.gameSpec?.world?.time==='"+time+"' && document.querySelector('#questStatus').textContent.includes('0/5')");
    assert.deepEqual(await evaluate('activeGame.gameSpec.adventure'),originalPlan);
  }
  await evaluate(`
    gameApi('games',{game:activeGame.gameSpec}).then(async publication=>{
      const second=await gameApi('session',{action:'register',login:'СветлячокТест',password:'igrolab-example-second'});
      const found=await gameApi('games/'+publication.id);
      window.secondVisit={second,found};
    }); void 0
  `);
  await until("window.secondVisit?.found?.game?.adventure");
  const {second,found}=await evaluate("window.secondVisit");
  assert.notEqual(found.author,second.login);
  assert.deepEqual(found.game.adventure,originalPlan);
  assert.equal(found.game.world.time,'day');
  await press('#modalCloseBtn');
  await send('Page.navigate',{url});
  await until("document.readyState==='complete' && loadUser()?.login==='СветлячокТест'");
  const {checkValley} = await import('./valley.browser.mjs');
  await checkValley({send,evaluate,until,screenshot,pause},found);
  assert.deepEqual(errors, []);
  console.log('Edge: 3D-демо и созданные игры на всю вкладку, WASD, обзор мышью и свайпом, выбор объектов, ремиксы и обе ветки «Удиви меня».');
  }
} finally {
  socket?.close();
  browser.kill();
  server.closeAllConnections();
  await new Promise(done => server.close(done));
}
