import { readFileSync, renameSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { dirname, join } from 'node:path';
import { parseGame, parseRemixOf, remixAttribution, suitableText } from './game-spec.mjs';
import { editGameObject } from './object-edits.mjs';
import { avatarBodyLimit, avatarIdPattern, createAvatarStore, decodeAvatar } from './profile-avatars.mjs';

const authorPattern = /^[\p{L}\p{N}_ -]{2,28}$/u;
const avatars = ['fox','robot','crab','cat'];

export class MessengerError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function parseAuthor(value) {
  const author = typeof value === 'string' ? value.trim().replace(/\s+/gu, ' ') : '';
  if (!authorPattern.test(author) || /\d{7,}/u.test(author) || !suitableText(author, 28)) return null;
  return author;
}

function cleanText(value) {
  return typeof value === 'string' ? value.trim().replace(/\s+/gu, ' ') : '';
}

function starterData() {
  const forestBase = parseGame({
    title: 'Тайна лесной тропы',
    story: 'Отыщи все лесные ключи, спрятанные у тропы и старой лодки.',
    theme: 'forest',
    hero: 'fox',
    item: 'key',
    mission: 'collect',
    count: 4,
    obstacles: 2,
    speed: 3,
  });
  const forestQuest = editGameObject(forestBase, 'item-0', 'Спрячь его у лодки').game;
  const baseTime = 1765400000000;
  return {
    posts: [
      {
        id: 'seed-space-station',
        author: 'Миша_9',
        text: 'Собрал космический квест со звёздами и порталом! Попробуйте донести все 5 звёзд до выхода.',
        game: parseGame({
          title: 'Космо-кот и звёздный портал',
          story: 'Собери 5 звёзд на орбитальной станции и отнеси их к порталу.',
          theme: 'space',
          hero: 'cat',
          item: 'star',
          mission: 'deliver',
          count: 5,
          obstacles: 2,
          speed: 4,
        }),
        likes: ['Алиса_Лис', 'Тёма_8бит'],
        comments: [
          {
            id: 'seed-comment-1',
            author: 'Алиса_Лис',
            text: 'Дошла до портала со второй попытки! Космо-кот очень быстрый.',
            createdAt: baseTime - 1800000,
          },
        ],
        createdAt: baseTime - 3600000,
      },
      {
        id: 'seed-forest-trail',
        author: 'Алиса_Лис',
        text: 'Спрятала один из ключей прямо у лодки на лесной тропе. Кто найдёт все четыре?',
        game: forestQuest,
        likes: ['Миша_9'],
        comments: [
          {
            id: 'seed-comment-2',
            author: 'Тёма_8бит',
            text: 'Ключ у лодки нашёл не сразу, отличный секрет!',
            createdAt: baseTime - 5400000,
          },
        ],
        createdAt: baseTime - 7200000,
      },
      {
        id: 'seed-crab-reef',
        author: 'Тёма_8бит',
        text: 'Подводный замок готов! Нужно собрать кристаллы среди скал и выручить друга у арки.',
        game: parseGame({
          title: 'Подводный замок краба',
          story: 'Собери кристаллы на коралловом рифе и помоги другу у выхода.',
          theme: 'ocean',
          hero: 'crab',
          item: 'crystal',
          mission: 'rescue',
          count: 4,
          obstacles: 1,
          speed: 3,
        }),
        likes: ['Миша_9', 'Алиса_Лис'],
        comments: [],
        createdAt: baseTime - 10800000,
      },
    ],
    profiles: Object.assign(Object.create(null), {
      'Миша_9': {
        author: 'Миша_9',
        avatar: 'cat',
        bio: 'Строю космические станции и быстрые испытания с порталами.',
        updatedAt: baseTime - 3600000,
      },
      'Алиса_Лис': {
        author: 'Алиса_Лис',
        avatar: 'fox',
        bio: 'Придумываю лесные тайны и прячу секретные предметы на карте.',
        updatedAt: baseTime - 7200000,
      },
      'Тёма_8бит': {
        author: 'Тёма_8бит',
        avatar: 'crab',
        bio: 'Люблю подводные миры, коралловые рифы и спасательные миссии.',
        updatedAt: baseTime - 10800000,
      },
    }),
  };
}

function normalizeComment(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const author = parseAuthor(raw.author);
  const text = cleanText(raw.text);
  if (!author || !suitableText(text, 240)) return null;
  const createdAt = Number.isFinite(raw.createdAt) ? raw.createdAt : Date.now();
  const id = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : randomUUID();
  return { id, author, text, createdAt };
}

function normalizePost(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const author = parseAuthor(raw.author);
  if (!author) return null;
  const text = cleanText(raw.text);
  if (text && !suitableText(text, 360)) return null;
  const game = raw.game == null ? null : parseGame(raw.game);
  if (raw.game != null && !game) return null;
  if (!text && !game) return null;
  const remixOf = raw.remixOf == null ? null : parseRemixOf(raw.remixOf);
  if (raw.remixOf != null && !remixOf) return null;
  const likes = Array.isArray(raw.likes)
    ? [...new Set(raw.likes.map(parseAuthor).filter(Boolean))]
    : [];
  const comments = Array.isArray(raw.comments)
    ? raw.comments.map(normalizeComment).filter(Boolean)
    : [];
  const timestamp = Number.isFinite(raw.createdAt)
    ? raw.createdAt
    : (Number.isFinite(raw.publishedAt) ? raw.publishedAt : Date.now());
  const id = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : randomUUID();
  return { id, author, text, game, ...(remixOf ? { remixOf } : {}), likes, comments, createdAt: timestamp };
}

function normalizeProfile(key, raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const author = parseAuthor(raw.author ?? key);
  if (!author) return null;
  const avatar = avatars.includes(raw.avatar) ? raw.avatar : 'fox';
  const bio = cleanText(raw.bio);
  if (bio && !suitableText(bio, 140)) return null;
  const nickname = parseAuthor(raw.nickname);
  const avatarId = typeof raw.avatarId === 'string' && avatarIdPattern.test(raw.avatarId) ? raw.avatarId : null;
  const updatedAt = Number.isFinite(raw.updatedAt) ? raw.updatedAt : Date.now();
  return [author, { author, avatar, bio, updatedAt, ...(nickname ? { nickname } : {}), ...(avatarId ? { avatarId } : {}) }];
}

export function normalizeMessengerState(raw) {
  if (Array.isArray(raw)) {
    return { posts: raw.map(normalizePost).filter(Boolean), profiles: Object.create(null) };
  }
  if (!raw || typeof raw !== 'object') throw new Error('Некорректный формат данных мессенджера.');
  const posts = Array.isArray(raw.posts) ? raw.posts.map(normalizePost).filter(Boolean) : [];
  const profiles = raw.profiles && typeof raw.profiles === 'object' && !Array.isArray(raw.profiles)
    ? Object.fromEntries(Object.entries(raw.profiles).map(([key, value]) => normalizeProfile(key, value)).filter(Boolean))
    : {};
  return { posts, profiles: Object.assign(Object.create(null), profiles) };
}

export function createMessenger({ storagePath, findCatalogGame = () => null }) {
  const avatarFiles = createAvatarStore(join(dirname(storagePath), 'profile-avatars'));
  function load() {
    try {
      return normalizeMessengerState(JSON.parse(readFileSync(storagePath, 'utf8')));
    } catch (failure) {
      if (failure.code === 'ENOENT') return starterData();
      throw new MessengerError(500, 'Не удалось загрузить ленту мессенджера. Попробуй ещё раз.');
    }
  }

  function save(state) {
    try {
      const temporary = `${storagePath}.tmp`;
      writeFileSync(temporary, JSON.stringify(state), 'utf8');
      renameSync(temporary, storagePath);
    } catch {
      throw new MessengerError(500, 'Не удалось сохранить изменения в мессенджере. Попробуй ещё раз.');
    }
  }

  function ensureProfile(state, author) {
    if (!state.profiles[author]) {
      state.profiles[author] = { author, avatar: 'fox', bio: '', updatedAt: Date.now() };
    }
    return state.profiles[author];
  }

  return {
    readAvatar: avatarFiles.read,

    hasAuthor(matches) {
      const state = load();
      return Object.keys(state.profiles).some(matches) || state.posts.some(post =>
        matches(post.author) || post.likes.some(matches) || post.comments.some(comment => matches(comment.author)));
    },

    getFeed() {
      const state = load();
      const posts = [...state.posts].sort((first, second) => second.createdAt - first.createdAt);
      return { posts, profiles: state.profiles };
    },

    createPost(body = {}) {
      const author = parseAuthor(body.author);
      if (!author) throw new MessengerError(422, 'Проверь никнейм. Ссылки и контакты не публикуются.');
      const text = cleanText(body.text);
      if (text && !suitableText(text, 360)) {
        throw new MessengerError(422, 'Текст поста — до 360 символов, без ссылок, контактов и неподходящих тем.');
      }
      const hasGame = body.game != null;
      const game = hasGame ? parseGame(body.game) : null;
      if (hasGame && !game) {
        throw new MessengerError(422, 'Описание игры не прошло проверку. Ссылки и контакты не публикуются.');
      }
      if (!text && !game) {
        throw new MessengerError(422, 'Напиши сообщение или прикрепи свою 3D-игру к посту.');
      }
      const hasRemix = body.remixOf != null;
      const requestedRemix = hasRemix ? parseRemixOf(body.remixOf) : null;
      if (hasRemix && (!game || !requestedRemix)) {
        throw new MessengerError(422, 'Сведения об исходной игре ремикса не прошли проверку.');
      }
      const state = load();
      const remixOf = requestedRemix ? remixAttribution(findCatalogGame(requestedRemix.id)
        || state.posts.find(item => item.id === requestedRemix.id && item.game)) : null;
      if (hasRemix && !remixOf) throw new MessengerError(422, 'Исходная игра сейчас недоступна.');
      ensureProfile(state, author);
      const post = {
        id: randomUUID(), author, text, game,
        ...(remixOf ? { remixOf } : {}),
        likes: [], comments: [], createdAt: Date.now(),
      };
      state.posts = [post, ...state.posts].slice(0, 100);
      save(state);
      return { post, profile: state.profiles[author] };
    },

    toggleLike(body = {}) {
      const author = parseAuthor(body.author);
      const postId = typeof body.postId === 'string' ? body.postId.trim() : '';
      if (!author || !postId) {
        throw new MessengerError(422, 'Войди под своим никнеймом, чтобы поставить оценку посту.');
      }
      const state = load();
      const post = state.posts.find(item => item.id === postId);
      if (!post) throw new MessengerError(404, 'Этот пост не найден. Обнови ленту.');
      const index = post.likes.indexOf(author);
      const liked = index === -1;
      if (liked) post.likes.push(author);
      else post.likes.splice(index, 1);
      save(state);
      return { post, liked, likesCount: post.likes.length };
    },

    addComment(body = {}) {
      const author = parseAuthor(body.author);
      const postId = typeof body.postId === 'string' ? body.postId.trim() : '';
      const text = cleanText(body.text);
      if (!author) throw new MessengerError(422, 'Проверь никнейм перед отправкой комментария.');
      if (!postId) throw new MessengerError(422, 'Выбери пост для комментария.');
      if (!suitableText(text, 240)) {
        throw new MessengerError(422, 'Напиши короткий комментарий до 240 символов без ссылок, контактов и запрещённых тем.');
      }
      const state = load();
      const post = state.posts.find(item => item.id === postId);
      if (!post) throw new MessengerError(404, 'Этот пост не найден. Обнови ленту.');
      ensureProfile(state, author);
      const comment = { id: randomUUID(), author, text, createdAt: Date.now() };
      post.comments = [...post.comments, comment].slice(-50);
      save(state);
      return { post, comment };
    },

    updateProfile(body = {}) {
      const author = parseAuthor(body.author);
      if (!author) throw new MessengerError(422, 'Проверь никнейм профиля.');
      const avatar = body.avatar === undefined ? 'fox' : body.avatar;
      if (!avatars.includes(avatar)) {
        throw new MessengerError(422, 'Выбери доступного героя для значка профиля.');
      }
      const bio = cleanText(body.bio ?? '');
      if (bio && !suitableText(bio, 140)) {
        throw new MessengerError(422, 'Описание профиля — до 140 символов без ссылок, контактов и личных данных.');
      }
      const state = load();
      const nickname = body.nickname === undefined ? (state.profiles[author]?.nickname || author) : parseAuthor(body.nickname);
      if (!nickname) throw new MessengerError(422, 'Введи никнейм из 2–28 букв, цифр, пробелов или знаков _ и -.');
      const sameName = name => name.toLocaleLowerCase('ru-RU') === nickname.toLocaleLowerCase('ru-RU');
      if (Object.values(state.profiles).some(profile => profile.author !== author &&
        (sameName(profile.author) || (profile.nickname && sameName(profile.nickname))))) {
        throw new MessengerError(409, 'Такой никнейм уже занят. Придумай другой.');
      }
      const oldAvatarId = state.profiles[author]?.avatarId;
      let avatarId = oldAvatarId;
      if (body.avatarImage === null) {
        avatarId = undefined;
      } else if (body.avatarImage !== undefined) {
        const image = decodeAvatar(body.avatarImage);
        if (!image) throw new MessengerError(422, 'Аватар не удалось прочитать. Выбери PNG, JPEG или JPG ещё раз.');
        try { avatarId = avatarFiles.save(author, image); }
        catch { throw new MessengerError(500, 'Не удалось сохранить картинку профиля. Попробуй ещё раз.'); }
      }
      const profile = { author, nickname, avatar, bio, updatedAt: Date.now() };
      if (avatarId) profile.avatarId = avatarId;
      state.profiles[author] = profile;
      try { save(state); }
      catch (failure) {
        if (avatarId && avatarId !== oldAvatarId) avatarFiles.discard(avatarId);
        throw failure;
      }
      if (oldAvatarId && oldAvatarId !== avatarId) avatarFiles.discard(oldAvatarId);
      return { profile };
    },
  };
}

const postActions = {
  '/api/v1/messenger/posts': [201, (messenger, body) => messenger.createPost(body)],
  '/api/v1/messenger/likes': [200, (messenger, body) => messenger.toggleLike(body)],
  '/api/v1/messenger/comments': [201, (messenger, body) => messenger.addComment(body)],
  '/api/v1/messenger/profile': [200, (messenger, body) => messenger.updateProfile(body)],
};

export async function handleMessengerRequest(messenger, { request, response, path, readJson, respond, error, requireUser }) {
  try {
    const imagePath = path.match(/^\/api\/v1\/messenger\/avatars\/([a-f0-9]{32})\.jpg$/u);
    if (imagePath) {
      if (request.method !== 'GET' && request.method !== 'HEAD') { error(response, 405, 'Такой способ запроса не поддерживается.'); return; }
      if(!await requireUser())return;
      const bytes = messenger.readAvatar(imagePath[1]);
      response.writeHead(200, {
        'content-type': 'image/jpeg', 'content-length': bytes.length, 'cache-control': 'private, no-store',
      });
      response.end(request.method === 'HEAD' ? undefined : bytes);
      return;
    }
    if (path === '/api/v1/messenger') {
      if (request.method !== 'GET') { error(response, 405, 'Такой способ запроса не поддерживается.'); return; }
      if(!await requireUser())return;
      respond(response, 200, { data: messenger.getFeed() });
      return;
    }
    const handler = Object.hasOwn(postActions, path) ? postActions[path] : null;
    if (!handler) { error(response, 404, 'Маршрут мессенджера не найден.'); return; }
    if (request.method !== 'POST') { error(response, 405, 'Такой способ запроса не поддерживается.'); return; }
    const author = await requireUser();
    if (!author) return;
    let body;
    try { body = await readJson(request, path === '/api/v1/messenger/profile' ? avatarBodyLimit : path === '/api/v1/messenger/posts' ? 32768 : undefined); }
    catch { error(response, 400, 'Запрос не удалось прочитать. Попробуй ещё раз.'); return; }
    const [status, run] = handler;
    respond(response, status, { data: run(messenger, { ...body, author }) });
  } catch (failure) {
    if (failure instanceof MessengerError) {
      error(response, failure.status, failure.message);
      return;
    }
    throw failure;
  }
}
