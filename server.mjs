import {freeWorld,isFree} from './public/free-world.mjs';
import {offTopic,ideaError} from './public/child-text.mjs';
import { ledger, paidScope, bindPayment, completePayment, supported } from './payments.mjs';
import {draftStore} from './drafts.mjs';
import {prepareSeason} from './public/season.mjs';
import { createWorldRoute } from './world/route.mjs';
import { buildMissions, missionIds, savedMissions } from './public/missions.mjs';
import { writeGame, kitchenDemo } from './forge.mjs';
import {connectStorage,deployment} from './persistent.mjs';
import { GenerationError, transcribe } from './providers.mjs';
import { createServer } from 'node:http';
import { pipeline } from 'node:stream/promises';
import { readFile, stat } from 'node:fs/promises';
import { createReadStream, mkdirSync, readFileSync, writeFileSync, renameSync } from 'node:fs';
import { isIP } from 'node:net';
import { dirname, extname, isAbsolute, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash, randomUUID } from 'node:crypto';
import {
  applyGameChoices, makeDemoGame, makeOpenAIGame, clarifyIdea,
  parseDifficulty, parseGame, parseRemixOf, parseRequestedMode, remixAttribution, suitableText,
} from './game-spec.mjs';
import { editGameObject, keepObjectEdits } from './object-edits.mjs';
import { createMessenger, handleMessengerRequest, parseAuthor } from './messenger.mjs';
import { createCoverStore, makeOpenAICover } from './game-covers.mjs';
import { askInspirationQuestions, fetchRobloxGame, inspire, parseReference } from './inspiration.mjs';
import { askSurpriseQuestions, handleSurprise } from './surprise.mjs';
import { createAuth, sameOrigin, sessionCookie, sessionToken } from './auth-client.mjs';
import { cacheRobloxLookup, redisAddress } from './roblox-cache.mjs';

const root = fileURLToPath(new URL('./public/', import.meta.url));
const projectDirectory = fileURLToPath(new URL('./', import.meta.url));
const types = { '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.glb': 'model/gltf-binary', '.mjs': 'text/javascript; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.gz': 'application/gzip', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg' };

function respond(response, status, value) {
  const settled=completePayment(status,value);
  if(settled)({status,value}=settled);
  function send(){
    if(response.writableEnded||response.destroyed)return;
    response.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
    response.end(JSON.stringify(value));
  }
  if(!response.checkpoint||status>=400&&!response.operation)return send();
  response.checkpoint().then(send,()=>{
    status=503;
    if(!response.headersSent)response.removeHeader('set-cookie');
    value={uncertain:true,error:{message:'Не удалось подтвердить сохранение. Попробуй позже.'}};
    send();
  });
}

function error(response, status, message) {
  respond(response, status, { error: { message } });
}

async function readJson(request, limit = 8192) {
  if (!/^application\/json(?:;|$)/i.test(request.headers['content-type'] || '')) throw new Error();
  const chunks = [];
  let length = 0;
  for await (const chunk of request) {
    length += chunk.length;
    if (length > limit) throw new Error();
    chunks.push(chunk);
  }
  const value = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  if (!value || Array.isArray(value) || typeof value !== 'object') throw new Error();
  return value;
}

export function app({
  worldOptions,
  key = process.env.OPENAI_API_KEY,
  model = process.env.OPENAI_MODEL || 'gpt-6.2-sol',
  catalogPath = resolve(process.env.IGROLAB_DATA_DIR || projectDirectory, 'published-games.json'),
  reserveAi, fixture=false, freeDemo=false, store, pendingAfterMs=10000,
  messengerPath = resolve(dirname(catalogPath), 'messenger-data.json'),
  accountPath = resolve(dirname(catalogPath), 'accounts.json'),
  secureCookies = process.env.IGROLAB_SECURE_COOKIES === '1' || process.env.NODE_ENV === 'production',
  proxyAddress = process.env.IGROLAB_PROXY_IP,
  router = null,
  stt = null,
  imageKey = router ? '' : key,
  generateCode = writeGame,
  generate = args => makeOpenAIGame({ ...args, router }),
  coverDirectory = resolve(dirname(catalogPath), 'game-covers'),
  imageModel = process.env.OPENAI_IMAGE_MODEL || 'gpt-image-2.5-flare',
  generateCover = makeOpenAICover,
  lookupRoblox = fetchRobloxGame,
  redisUrl = redisAddress(process.env),
  askQuestions = args => askInspirationQuestions({ ...args, router }),
  askSurprise = args => askSurpriseQuestions({ ...args, router }),
} = {}) {
  if(freeDemo){key='';router=null;imageKey='';stt=null;}
  const configuredKey=key;
  const shelf = draftStore(resolve(dirname(catalogPath),'world-v4.sqlite'));
  // The first registration checkpoints the world database before any game is opened.
  if(store)shelf.open();
  const attempts = new Map();
  const auth = createAuth({ accountPath });
  const roblox = cacheRobloxLookup(redisUrl, lookupRoblox);
  const appWrites = new Map(), worldWrites = new Map();
  const book=ledger(dirname(catalogPath),accountPath,store&&process.env.RENDER==='true'?450_000_000:undefined);
  if(store)book.checkpoint=store.save;
  // No verified ruble ceiling for images or speech. Use local previews and browser voice.
  if(!fixture){imageKey='';stt=null;}
  const covers = createCoverStore({directory:coverDirectory,key:imageKey,model:imageModel,generate:generateCover});
  function acceptGeneration(address, login) {
    const minute = Math.floor(Date.now() / 60000);
    for (const [client, entry] of attempts) if (entry.minute < minute) attempts.delete(client);
    const ip = attempts.get('ip:' + address) || { minute, count: 0 };
    const user = attempts.get('user:' + login) || { minute, count: 0 };
    if (ip.count >= 48 || user.count >= 12 || attempts.size >= 4096) return false;
    ip.count++;
    user.count++;
    attempts.set('ip:' + address, ip);
    attempts.set('user:' + login, user);
    return true;
  }
  const catalog = () => {
    try { return JSON.parse(readFileSync(catalogPath, 'utf8')); }
    catch (failure) { if (failure.code === 'ENOENT') return []; throw failure; }
  };
  const findCatalogGame = id => catalog().find(item => item.id === id);
  const messenger = createMessenger({ storagePath: messengerPath, findCatalogGame });
  const world = createWorldRoute({ catalogPath, findCatalogGame, messenger, redisUrl, respond, readJson, worldOptions, shelf });
  const server = createServer((request,response)=>paidScope(book,async()=>{
    if(store&&!['HEAD','GET'].includes(request.method)&&request.url.startsWith('/api/'))response.checkpoint=store.save;
    response.setHeader('x-content-type-options', 'nosniff');
    response.setHeader('referrer-policy', 'no-referrer');
    response.setHeader('x-frame-options', 'DENY');
    response.setHeader('permissions-policy', 'camera=(), geolocation=(), microphone=(self)');
    response.setHeader('cross-origin-resource-policy', 'same-origin');
    if (secureCookies) response.setHeader('strict-transport-security', 'max-age=31536000');
    const remote = request.socket.remoteAddress;
    const forwarded = request.headers['x-real-ip'];
    const address = remote === proxyAddress && typeof forwarded === 'string' && isIP(forwarded) ? forwarded : remote;
    let path;
    try { path = decodeURIComponent(new URL(request.url, 'http://localhost').pathname); }
    catch { error(response, 400, 'Не удалось прочитать адрес.'); return; }
    try {
      if(path==='/api/v1/generator-mode'&&request.method==='GET'){
        return respond(response,200,{data:{optional:!!(store&&configuredKey&&supported(router,model))}});
      }
      if (path === '/api/v1/session') {
        const token = sessionToken(request);
        if (request.method === 'GET') {
          const result = token ? await auth.call('session', { token }) : { status: 200 };
          if (result.status !== 200) { error(response, 503, 'Вход сейчас недоступен.'); return; }
          respond(response, 200, { data: result.login ? { login: result.login } : null });
          return;
        }
        if (request.method !== 'POST') { error(response, 405, 'Такой способ запроса не поддерживается.'); return; }
        if (!sameOrigin(request, secureCookies)) { error(response, 403, 'Открой Игролаб с адреса его сервера.'); return; }
        let body;
        try { body = await readJson(request, 2048); }
        catch { error(response, 400, 'Запрос не удалось прочитать.'); return; }
        const { action, password } = body;
        if (action === 'logout') {
          const result = token ? await auth.call('logout', { token }) : { status: 200 };
          if (result.status !== 200) { error(response, 503, 'Не удалось выйти. Попробуй ещё раз.'); return; }
          response.setHeader('set-cookie', sessionCookie('', secureCookies));
          respond(response, 200, { data: null });
          return;
        }
        const login = parseAuthor(typeof body.login === 'string' ? body.login.normalize('NFC') : null);
        if (!['register', 'login'].includes(action) || !login || typeof password !== 'string' ||
          [...password].length < 8 || Buffer.byteLength(password) > 512) {
          error(response, 422, 'Введи допустимый никнейм и пароль от 8 символов.');
          return;
        }
        const reserved = action === 'register' && isReservedLogin(login);
        const result = await auth.call(action, { login, password, token, reserved, address });
        if (result.status !== 200) {
          const messages = {
            401: 'Никнейм или пароль не подошёл.',
            409: 'Этот никнейм уже занят. Придумай другой или войди.',
            429: 'Много попыток входа подряд. Попробуй через минуту.',
          };
          error(response, result.status, messages[result.status] || 'Вход сейчас недоступен.');
          return;
        }
        response.setHeader('set-cookie', sessionCookie(result.token, secureCookies));
        respond(response, action === 'register' ? 201 : 200, { data: { login: result.login } });
        return;
      }

      const token = sessionToken(request);
      async function requireUser() {
        if (!sameOrigin(request, secureCookies)) { error(response, 403, 'Открой Игролаб с адреса его сервера.'); return null; }
        const result = token ? await auth.call('session', { token }) : { status: 200 };
        if (result.status !== 200) { error(response, 503, 'Не удалось проверить вход. Попробуй ещё раз.'); return null; }
        if (!result.login) { error(response, 401, 'Войди в Игролаб, чтобы продолжить.'); return null; }
        if(request.method==='GET'||request.method==='HEAD')return result.login;
        const minute = Math.floor(Date.now() / 60000);
        const isWorld = path === '/api/v1/world';
        const writes = isWorld ? worldWrites : appWrites;
        for (const [login, entry] of writes) if (entry.minute < minute) writes.delete(login);
        const entry = writes.get(result.login) || { minute, count: 0 };
        if (entry.count >= (isWorld ? 90 : 45) || (!writes.has(result.login) && writes.size >= 4096)) {
          error(response, 429, 'Слишком много действий подряд. Попробуй через минуту.');
          return null;
        }
        entry.count++;
        writes.set(result.login, entry);
        return result.login;
      }
      if(path==='/api/v1/drafts'){
        const user=await requireUser();
        if(!user)return;
        response.setHeader('cache-control','no-store');
        if(request.method==='GET')return respond(response,200,{data:shelf.read(user,await world.principalFor(user))});
        if(request.method!=='POST')return error(response,405,'Метод не поддерживается.');
        let body;
        try{body=await readJson(request,4*1024*1024);}
        catch{return error(response,400,'Не удалось принять черновики. Проверь размер сохранений.');}
        const status=shelf.save(user,body,await world.principalFor(user));
        if(status!==200)return error(response,status,status===409?'Игры изменились на другом устройстве. Обнови страницу.':'Не удалось проверить черновик.');
        return respond(response,200,{data:{rev:body.rev+1}});
      }
      if (path === '/api/v1/world') return await world.handle(request, response, requireUser);
      if (path === '/api/v1/speech') {
        response.setHeader('cache-control', 'no-store');
        if (request.method === 'GET') return respond(response, 200, { enabled: Boolean(stt) });
        if (request.method !== 'POST' || !stt) return error(response, 404, 'Распознавание недоступно.');
        const login = await requireUser();
        if (!login) return;
        if (!acceptGeneration(address, login)) return error(response, 429, 'Сделай паузу и попробуй через минуту.');
        const quota = await roblox.reserveSpeech(login);
        if (quota !== 200) return error(response, quota, quota === 429
          ? 'На сегодня голосовые запросы закончились. Можно написать текст.'
          : 'Голосовой ввод временно недоступен. Можно написать текст.');
        try {
          const result = await transcribe(request, stt);
          if (result.text && !suitableText(result.text.replace(/\s+/gu,' '),800)) return error(response,422,'Попробуй описать игру без грубых слов и личных данных.');
          if (result.text) return respond(response, 200, { text: result.text });
          return error(response, result.status, 'Не удалось распознать запись.');
        } catch { return error(response, 502, 'Распознавание недоступно.'); }
      }
      const coverRoute = path.match(/^\/api\/v1\/game-covers\/([a-f0-9]{32})\.webp$/u);
      if (coverRoute) {
        if (request.method !== 'GET' && request.method !== 'HEAD') { error(response, 405, 'Такой способ запроса не поддерживается.'); return; }
        const bytes = await covers.read(coverRoute[1]);
        response.writeHead(200, { 'content-type': 'image/webp', 'cache-control': 'public, max-age=31536000, immutable' });
        response.end(request.method === 'HEAD' ? undefined : bytes);
        return;
      }
      if (path === '/api/v1/messenger' || path.startsWith('/api/v1/messenger/')) {
        await handleMessengerRequest(messenger, { request, response, path, readJson, respond, error, requireUser });
        return;
      }
      if (path.startsWith('/api/v1/games/')) {
        if (request.method !== 'GET') { error(response, 405, 'Такой способ запроса не поддерживается.'); return; }
        const id = path.slice('/api/v1/games/'.length);
        if (!/^[\p{L}\p{N}_-]{2,80}$/u.test(id)) { error(response, 404, 'Исходная игра не найдена или была удалена.'); return; }
        let profiles = null;
        let feedPosts = [];
        try {
          const feed = messenger.getFeed();
          profiles = feed.profiles;
          feedPosts = feed.posts;
        } catch {
          profiles = null;
        }
        const fromCatalog = findCatalogGame(id);
        const fromFeed = fromCatalog ? null : feedPosts.find(item => item.id === id && item.game);
        const found = fromCatalog || fromFeed;
        const parsed = found ? parseGame(found.game) : null;
        if (!found || !parsed) { error(response, 404, 'Исходная игра не найдена или была удалена.'); return; }
        const nickname = profiles?.[found.author]?.nickname;
        const remixOf = found.remixOf ? {
          ...found.remixOf,
          ...(profiles?.[found.remixOf.author]?.nickname ? { nickname: profiles[found.remixOf.author].nickname } : {}),
        } : undefined;
        respond(response, 200, {
          data: {
            id: found.id,
            author: found.author,
            ...(nickname ? { nickname } : {}),
            ...(remixOf ? { remixOf } : {}),
            game: parsed,
          },
        });
        return;
      }
      if (path === '/api/v1/game-specs' || path === '/api/v1/games' || path === '/api/v1/game-object-edits' ||
        path === '/api/v1/game-inspiration' || path === '/api/v1/game-surprise') {
        if (path === '/api/v1/games' && request.method === 'GET') {
          const games = catalog();
          let profiles;
          if (games.length) {
            try { profiles = messenger.getFeed().profiles; }
            catch { profiles = null; }
          }
          respond(response, 200, { data: games.map(entry => {
            const game = parseGame(entry.game) || entry.game;
            const nickname = profiles?.[entry.author]?.nickname;
            const remixNickname = entry.remixOf ? profiles?.[entry.remixOf.author]?.nickname : undefined;
            const remixOf = entry.remixOf
              ? { ...entry.remixOf, ...(remixNickname ? { nickname: remixNickname } : {}) }
              : undefined;
            return {
              ...entry,
              game,
              ...(nickname ? { nickname } : {}),
              ...(remixOf ? { remixOf } : {}),
            };
          }) });
          return;
        }
        if (request.method !== 'POST') { error(response, 405, 'Такой способ запроса не поддерживается.'); return; }
        const author = await requireUser();
        if (!author) return;
        let body;
        try { body = await readJson(request, ['/api/v1/games','/api/v1/game-specs'].includes(path) ? 32768 : 8192); }
        catch { error(response, 400, 'Запрос не удалось прочитать. Попробуй ещё раз.'); return; }
        if((path==='/api/v1/game-specs'||path==='/api/v1/game-object-edits')&&offTopic(body.prompt)||
           path==='/api/v1/game-inspiration'&&offTopic(body.reference))return error(response,422,ideaError);
        const roaming=path==='/api/v1/game-specs'&&(body.playStyle==='free'||isFree(body.current));
        const alternative=path==='/api/v1/game-specs'&&body.localAlternative===true;
        if(roaming&&body.current!=null&&!isFree(body.current))return error(response,422,'Выбери свободный мир при создании новой игры.');
        const wantsFreeAI=roaming&&body.useCloud===true&&!alternative;
        if(wantsFreeAI&&(!configuredKey||!router))return error(response,503,'ИИ для свободного мира сейчас недоступен. Попробуй позже.');
        const key=(roaming&&!wantsFreeAI)||alternative||(store&&body.useCloud!==true)?'':configuredKey;
        if(!key&&request.headers['x-igrolab-poll']==='1')return error(response,503,'Сейчас нельзя проверить результат ИИ. Попробуй позже.');
        if(key&&['/api/v1/game-specs','/api/v1/game-inspiration','/api/v1/game-surprise'].includes(path)){
          const id=body.requestId??(fixture?randomUUID():null);
          if(typeof id!=='string'||!/^[a-zA-Z0-9_-]{1,96}$/.test(id))return error(response,400,'Обнови страницу перед созданием игры.');
          if(!fixture&&!supported(router,model))return error(response,503,'Нет проверенного тарифа для этой модели. Запрос не отправлен.');
          const op=book.start(author,id,path,body,request.headers['x-igrolab-poll']==='1');
          if(op.status===202)response.checkpoint=null;
          if(op.status)return respond(response,op.status,op.value);
          bindPayment(op);
          response.operation=op;
          if(!fixture && path==='/api/v1/game-specs'){
            // Acknowledge the HTTP request without finalizing the paid operation.
            const timer=setTimeout(()=>{
              if(response.headersSent||response.destroyed)return;
              response.writeHead(202,{'content-type':'application/json','cache-control':'no-store'});
              response.end('{"pending":true}');
            },pendingAfterMs);
            response.once('close',()=>clearTimeout(timer));
          }
        }
        let limitMessage;
        async function generationStatus() {
          if (!acceptGeneration(address, author)) return 429;
          if (!key) return 200;
          if(fixture){
            try{book.fixture(response.operation,reserveAi);}
            catch(e){if(!e.billing)throw e;limitMessage=e.message;return 429;}
          }
          return 200;
        }
        function generationError(status) {
          if(limitMessage)return error(response,429,limitMessage);
          error(response, status, status === 429 ? 'Лимит запросов исчерпан. Попробуй позже.'
            : status === 401 ? 'Войди в Игролаб, чтобы продолжить.'
              : 'Не удалось проверить лимит генерации. Попробуй ещё раз.');
        }
        if (path === '/api/v1/game-inspiration') {
          const reference = parseReference(body.reference);
          if (!reference) { error(response, 422, 'Введи название игры или прямую ссылку Roblox с /games/ в адресе.'); return; }
          const status = await generationStatus();
          if (status !== 200) { generationError(status); return; }
          const result = await inspire({ reference, key, model, lookup: roblox.lookup, ask: askQuestions });
          respond(response, 200, { data: result });
          return;
        }
        if (path === '/api/v1/game-object-edits') {
          const prompt = typeof body.prompt === 'string' ? body.prompt.trim().replace(/\s+/gu, ' ') : '';
          const game = parseGame(body.game);
          if (!game || !suitableText(prompt, 200) || typeof body.objectId !== 'string') {
            error(response, 422, 'Выбери объект и скажи короткую команду без ссылок и личных данных.'); return;
          }
          let result;
          try { result = editGameObject(game, body.objectId, prompt); }
          catch (failure) { error(response, 422, failure.message); return; }
          respond(response, 200, { data: result });
          return;
        }
        if (path === '/api/v1/game-surprise') {
          const outcome = await handleSurprise({
            body: { ...body, author },
            key,
            model,
            generate: router && key ? args => generateCode({...args,router,longPlay:true}) : generate,
            askSurprise,
            generationStatus,
          });
          if (outcome.rateLimited || outcome.error) {
            if (outcome.rateLimited) generationError(outcome.status);
            else error(response, outcome.status, outcome.error);
            return;
          }
          if (outcome.data.game) {
            const coverId = covers.queue(outcome.data.game);
            if (coverId) outcome.data.game.coverId = coverId;
          }
          respond(response, 200, { data: outcome.data });
          return;
        }
        if (path === '/api/v1/game-specs') {
          const prompt = typeof body.prompt === 'string' ? body.prompt.trim().replace(/\s+/gu, ' ') : '';
          const current = body.current == null ? null : parseGame(body.current);
          const mode = parseRequestedMode(body.mode);
          const difficulty = parseDifficulty(body.difficulty);
          if (!mode || !difficulty) {
            error(response, 422, 'Выбери допустимый режим и сложность игры.'); return;
          }
          if (!suitableText(prompt, 300) || (body.current != null && !current)) {
            error(response, 422, 'Используй короткое описание без ссылок, контактов и неподходящих тем.'); return;
          }
          if(roaming&&!wantsFreeAI){
            if(current?.program?.code.startsWith('let roamingV2=1,'))return error(response,422,'Для правки этого мира включи ИИ. Старая версия сохранена.');
            const status=await generationStatus();
            if(status!==200)return generationError(status);
            const game=parseGame(freeWorld(prompt,current,body.difficulty===undefined&&current?current.difficulty:difficulty));
            if(!game)return error(response,422,'Не удалось собрать мир. Попробуй другое описание.');
            return respond(response,200,{data:{game,source:'demo'}});
          }
          if(alternative){
            if(current||body.worldId)return error(response,422,'Открой создание новой игры.');
            const status=await generationStatus();
            if(status!==200)return generationError(status);
            const ids=missionIds(prompt);
            const idea=ids.length&&ids.length<=3?prompt:
              /марс|космо|планет|ракет/iu.test(prompt)?'Почини солнечные панели и отведи друзей к ракете':
              /мор[ея]|океан|вод[ауе]/iu.test(prompt)?'Обменяй ракушки и почини маяк':'Пройди лабиринт и зажги фонари';
            try{
              const game=parseGame(prepareSeason(buildMissions(idea,null,difficulty)));
              if(game&&(await world.diagnose(game)).status!=='blocked')
                return respond(response,200,{data:{game,source:'demo'}});
            }catch{
              return error(response,422,'Не удалось собрать запасную игру. Выбери одно задание в каталоге.');
            }
            return error(response,422,'Выбери другое задание из каталога.');
          }
          const live = Boolean(router && key && (!current || current.program));
          const missions = current ? savedMissions(current) : missionIds(prompt);
          const mixed = Boolean(missions.length && (current || missions.length>1 || missions[0]!=='pizza'));
          if (!roaming && !key && mixed && missionIds(prompt,missions).length>3) {
            error(response,422,'Выбери до трёх заданий для одной игры.'); return;
          }
          const demo = !key && (current?.program || (!current && missions.length));
          if (current?.program && !live && (!demo || !mixed && !current.program.code.startsWith('let stage=0, served=0, ready=0;'))) {
            error(response, 503, 'Для изменения этой игры нужен подключённый генератор. Сохранённая версия доступна.'); return;
          }
          if (live || demo) {
            const memory=body.worldId?await world.memory(author,body.worldId):null;
            if(body.worldId&&!memory&&!current){error(response,409,'Открой игру заново, чтобы восстановить историю.');return;}
            const status=await generationStatus();
            if(status!==200){generationError(status);return;}
            const level=body.difficulty===undefined && current ? current.difficulty : difficulty;
            let game,rejection;
            try {
              const drawings=['hero','enemy','item','decor'].filter(k=>Array.isArray(body.drawings)&&body.drawings.includes(k));
              game=live ? await generateCode({key,model,router,prompt,current,difficulty:level,memory,drawings,roaming,longPlay:!roaming,onReject:message=>{rejection=message;}}) : mixed ? buildMissions(prompt,current,level) : kitchenDemo(prompt,current,level);
            } catch (failure) {
              if(failure instanceof GenerationError && failure.accessDenied)
                return respond(response,502,{error:{message:failure.message,code:'provider_access_denied'}});
              if(failure instanceof GenerationError) return error(response,502,failure.message);
              if(demo){error(response,422,'Не получилось пройти этапы вместе. Попробуй другую комбинацию.');return;}
              error(response,502,'Генератор не ответил. Попробуй ещё раз.'); return;
            }
            if(!game || !parseGame(game)){
              error(response,422,(rejection||'Игра не прошла проверку. Уточни цель игры.')+' Автоматического повтора не будет.'); return;
            }
            if(demo && current && current.program.code===game.program.code && current.hero===game.hero && JSON.stringify(current.world)===JSON.stringify(game.world)){
              if(mixed){error(response,422,'Попробуй изменить героя, время суток или добавить другой этап.');return;}
              error(response,422,'Изменения не применились. В демо можно менять время суток, число заказов и героя.'); return;
            }
            if(demo)game=prepareSeason(game);
            const quality=await world.diagnose(game,current?.program?current:undefined);
            if(quality.status==='blocked'){error(response,422,'Не получилось пройти игру. Уточни цель и попробуй снова.');return;}
            const coverId=covers.queue(game);
            if(coverId)game.coverId=coverId;
            respond(response,200,{data:{game,quality,source:live?'ai':'demo'}});return;
          }
          if(!key&&!current&&/шахмат|дириж[её]р|оркестр|фотограф|испечь торт|украси.{0,8}торт|не хочу футбол/iu.test(prompt)){
            error(response,422,'В этом режиме такой игры пока нет. Попробуем мелодию, лабиринт или расследование в музее?');return;
          }
          const question = clarifyIdea(prompt);
          if (question) { error(response, 422, question); return; }
          const status = await generationStatus();
          if (status !== 200) { generationError(status); return; }
          let game;
          try {
            game = key
              ? await generate({
                key, model, prompt, current,
                ...(body.mode !== undefined ? { mode } : {}),
                ...(body.difficulty !== undefined ? { difficulty } : {}),
              })
              : makeDemoGame(prompt, current, { mode, difficulty });
          }
          catch (failure) { error(response, 502, failure instanceof GenerationError ? failure.message : 'Генератор сейчас не ответил. Попробуй ещё раз.'); return; }
          game = parseGame(game);
          if (!game) { error(response, 422, 'Ответ не подошёл для игры. Попробуй переформулировать идею.'); return; }
          game = applyGameChoices(game, {
            mode: current && body.mode === undefined ? 'auto' : mode,
            difficulty: current && body.difficulty === undefined ? undefined : difficulty,
            current,
            prompt,
          });
          delete game.coverId;
          if (current) {
            game = keepObjectEdits(game, current);
            if (current.coverId) game.coverId = current.coverId;
          }
          if (current && JSON.stringify(current) === JSON.stringify(game)) {
            error(response, 422, 'Игра пока не изменилась. Уточни, что заменить или сколько предметов добавить.'); return;
          }
          if (!current) {
            const coverId = covers.queue(game);
            if (coverId) game.coverId = coverId;
          }
          respond(response, 200, { data: { game, source: key ? 'ai' : 'demo' } });
          return;
        }
        const game = parseGame(body.game);
        const hasRemix = body.remixOf != null;
        const requestedRemix = hasRemix ? parseRemixOf(body.remixOf) : null;
        if (!game || (hasRemix && !requestedRemix)) {
          error(response, 422, 'Проверь описание игры. Ссылки и контакты не публикуются.'); return;
        }
        const games = catalog();
        const remixOf = requestedRemix ? remixAttribution(games.find(item => item.id === requestedRemix.id)
          || messenger.getFeed().posts.find(item => item.id === requestedRemix.id && item.game)) : null;
        if (hasRemix && !remixOf) { error(response, 422, 'Исходная игра сейчас недоступна.'); return; }
        const existing = games.find(item =>
          item.author === author &&
          JSON.stringify(parseGame(item.game)) === JSON.stringify(game) &&
          JSON.stringify(item.remixOf || null) === JSON.stringify(remixOf));
        if (existing) { respond(response, 200, { data: existing }); return; }
        const publication = {
          id: randomUUID(),
          author,
          game,
          ...(remixOf ? { remixOf } : {}),
          publishedAt: Date.now(),
        };
        const temporary = `${catalogPath}.tmp`;
        writeFileSync(temporary, JSON.stringify([publication, ...games]), 'utf8');
        renameSync(temporary, catalogPath);
        respond(response, 201, { data: publication });
        return;
      }

      if (request.method !== 'GET' && request.method !== 'HEAD') { error(response, 405, 'Такой способ запроса не поддерживается.'); return; }
      const file = resolve(root, '.' + (path === '/' ? '/index.html' : path));
      const local = relative(root, file);
      const type = types[extname(file)];
      if (!type || isAbsolute(local) || local.startsWith('..') || !/^(?:[^\\/]+|(?:assets|vendor)[\\/].+)$/u.test(local)) { error(response, 404, 'Страница не найдена.'); return; }
      const asset = local.replaceAll('\\', '/');
      if (asset === 'assets/ru-0.22.tar.gz' || asset === 'assets/vosk-0.0.8.js') {
        const { size } = await stat(file);
        response.writeHead(200, {
          'content-type': type, 'content-length': size, 'cache-control': 'public, max-age=31536000, immutable',
        });
        if (request.method === 'HEAD') response.end();
        else await pipeline(createReadStream(file), response).catch(() => response.destroy());
        return;
      }
      let contents = await readFile(file);
      if(freeDemo&&asset==='index.html'){
        const notice='<p class="page-sub" role="note">Демоверсия без платного ИИ. После 15 минут бездействия сервера или перезапуска аккаунты и игры могут исчезнуть. Используй вымышленный ник и отдельный пароль.</p>';
        contents=Buffer.from(contents.toString('utf8').replace('<!-- demo-notice -->',notice));
      }
      if (asset === 'assets/speech-worker.js') {
        response.setHeader('content-security-policy', "default-src 'none'; script-src 'self' 'unsafe-eval'; worker-src blob:; connect-src 'self'");
      }
      if (extname(file) === '.html') {
        const scripts = [...contents.toString('utf8').matchAll(/<script>([\s\S]*?)<\/script>/gi)];
        const hashes = scripts.map(([, code]) => "'sha256-" +
          createHash('sha256').update(code.replace(/\r\n?/g, '\n')).digest('base64') + "'");
        response.setHeader('content-security-policy', [
          "default-src 'self'", "base-uri 'none'", "object-src 'none'", "frame-ancestors 'none'",
          "form-action 'self'", "script-src 'self' " + hashes.join(' '),
          "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:", "worker-src 'self' blob:",
        ].join('; '));
        response.setHeader('cache-control', 'no-cache');
      }
      response.writeHead(200, { 'content-type': type });
      response.end(request.method === 'HEAD' ? undefined : contents);
    } catch (failure) {
      error(response, failure.code === 'ENOENT' ? 404 : 500,
        failure.code === 'ENOENT' ? 'Страница не найдена.' : 'Сервер не смог обработать запрос. Попробуй ещё раз.');
    }
  },fixture));
  server.once('close', () => {
    store?.close();
    shelf.close();
    world.close();
    auth.close();
    roblox.close();
  });
  return server;

  function isReservedLogin(login) {
    const matches = author => typeof author === 'string' && author.normalize('NFC').toLowerCase() === login.toLowerCase();
    return catalog().some(game => matches(game.author)) || messenger.hasAuthor(matches);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { process.loadEnvFile(resolve(projectDirectory, '.env')); }
  catch (failure) { if (failure.code !== 'ENOENT') throw failure; }
  const host = process.env.IGROLAB_HOST || '127.0.0.1';
  const port = Number(process.env.PORT || 4173);
  if (process.env.IGROLAB_DATA_DIR) mkdirSync(process.env.IGROLAB_DATA_DIR, { recursive: true, mode: 0o700 });
  if(process.env.IGROLAB_STORE_URL&&!process.env.IGROLAB_DATA_DIR)throw Error('Для хранилища укажи IGROLAB_DATA_DIR');
  const store=process.env.IGROLAB_STORE_URL?await connectStorage(process.env,process.env.IGROLAB_DATA_DIR):null;
  if(store)process.env.IGROLAB_DATA_DIR=store.folder;
  app({...deployment(process.env,store),store}).listen(port, host, () => console.log(`Игролаб: http://${host}:${port}`));
}
