import { GenerationError } from './providers.mjs';
import { heroNames } from './public/heroes.mjs';
import { demoWorld } from './public/procedural.mjs';
import {
  applyGameChoices, difficulties, makeDemoGame, modes, options,
  parseDifficulty, parseGame, parseRequestedMode, requestOpenAIStructured, suitableText,
} from './game-spec.mjs';
import { parseAuthor } from './messenger.mjs';

export const defaultSurpriseQuestions = [
  {
    question: 'Где ты хочешь устроить приключение?',
    options: ['На космической станции', 'На лесной тропе', 'В подводном замке', 'На сладком острове'],
  },
  {
    question: 'Что тебе больше нравится делать в игре?',
    options: ['Пробираться мимо патрульных роботов', 'Собирать спрятанные находки', 'Спасать друга у арки', 'Доставлять сокровища к порталу'],
  },
  {
    question: 'Какой сюрприз добавить в твою игру?',
    options: ['Ловкий кот и яркие звёзды', 'Любопытный робот и кристаллы', 'Рыжая лиса и тайные ключи', 'Отважный краб и ракушки'],
  },
];

const questionsSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['questions'],
  properties: {
    questions: {
      type: 'array',
      minItems: 3,
      maxItems: 3,
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['question', 'options'],
        properties: {
          question: { type: 'string', maxLength: 120 },
          options: {
            type: 'array',
            minItems: 3,
            maxItems: 4,
            items: { type: 'string', maxLength: 48 },
          },
        },
      },
    },
  },
};

const clean = value => typeof value === 'string' ? value.trim().replace(/\s+/gu, ' ') : '';

export async function askSurpriseQuestions({ key, model, mode = 'auto', difficulty = 'normal', router, fetcher = fetch }) {
  const instructions = [
    'Задай ребёнку 6–13 лет ровно три коротких вопроса на русском языке для создания 3D-игры-сюрприза.',
    'Первый вопрос — в каком мире или месте ребёнок хочет играть.',
    'Второй вопрос — что ему нравится делать в игре (собирать находки, спасать друзей, пробираться мимо патруля).',
    'Третий вопрос — какой необычный сюрприз или деталь он хочет увидеть.',
    'К каждому вопросу дай 3–4 коротких готовых варианта ответа. Никаких ссылок, контактов и личных данных.',
  ].join(' ');
  const response = await requestOpenAIStructured({
    key,
    model,
    instructions,
    input: { requestedMode: mode, difficulty },
    name: 'igrolab_surprise_questions',
    schema: questionsSchema,
    router, fetcher,
  });
  const list = response?.questions;
  if (!Array.isArray(list) || list.length !== 3) return null;
  const normalized = [];
  for (const entry of list) {
    const question = clean(entry?.question);
    if (!suitableText(question, 120) || !Array.isArray(entry?.options)) return null;
    const opts = entry.options.map(clean).filter(opt => suitableText(opt, 48)).slice(0, 4);
    if (opts.length < 3) return null;
    normalized.push({ question, options: opts });
  }
  return normalized;
}

export function parseSurpriseHistory(rawHistory, author) {
  if (!Array.isArray(rawHistory)) return [];
  const validAuthor = parseAuthor(author);
  if (!validAuthor) return null;
  const owned = [];
  for (const item of rawHistory) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return null;
    if (typeof item.owner !== 'string' || parseAuthor(item.owner) !== validAuthor) continue;
    const source = item.game && typeof item.game === 'object' ? item.game : item;
    const theme = source.theme;
    const hero = source.hero;
    const mission = source.mission;
    const mode = source.mode === undefined ? 'quest' : source.mode;
    const difficulty = source.difficulty === undefined ? 'normal' : source.difficulty;
    if (!options.theme.includes(theme) || !options.hero.includes(hero) || !options.mission.includes(mission)) return null;
    if (!modes.includes(mode) || !difficulties.includes(difficulty)) return null;
    owned.push({ theme, hero, mode, mission, difficulty });
    if (owned.length === 5) break;
  }
  return owned;
}

export function parseSurpriseAnswers(rawAnswers) {
  if (!Array.isArray(rawAnswers) || rawAnswers.length !== 3) return null;
  const cleaned = rawAnswers.map(clean);
  if (cleaned.some(answer => !suitableText(answer, 90))) return null;
  return cleaned;
}

const themeTitles = {
  forest: 'Сюрприз лесной тропы',
  space: 'Сюрприз звёздной станции',
  ocean: 'Сюрприз подводного рифа',
  candy: 'Сюрприз сладкого острова',
};
const themeItems = { forest: 'crystal', space: 'key', ocean: 'star', candy: 'shell' };

export function makeSurpriseDemoGame({ preferences, mode = 'auto', difficulty = 'normal' }) {
  const recent = preferences[0];
  const usedThemes = new Set(preferences.map(item => item.theme));
  const familiarHero = recent.hero;
  const freshTheme = options.theme.find(t => !usedThemes.has(t))
    || options.theme.find(t => t !== recent.theme)
    || 'space';
  const nextMode = modes.includes(mode) ? mode : (recent.mode === 'patrol' ? 'quest' : 'patrol');
  const freshMission = nextMode === 'patrol'
    ? 'deliver'
    : (options.mission.find(m => m !== recent.mission) || 'rescue');
  const item = themeItems[freshTheme] || 'star';
  const title = `${heroNames[familiarHero]} · ${themeTitles[freshTheme]}`.slice(0, 55);
  const story = nextMode === 'patrol'
    ? `${heroNames[familiarHero]} пробирается к выходу в новом мире мимо патрульных роботов, прячась за укрытиями.`
    : `${heroNames[familiarHero]} открывает новый мир, чтобы выполнить неожиданное задание и найти сокровища.`;
  const draft = {
    title,
    story,
    theme: freshTheme,
    hero: familiarHero,
    item,
    mission: freshMission,
    count: 5,
    obstacles: 2,
    speed: 4,
    mode: nextMode,
    difficulty,
  };
  return applyGameChoices(draft, { mode, difficulty, current: null, prompt: '' });
}

export function buildPromptFromHistory(preferences) {
  const summary = preferences.map((item, idx) =>
    `#${idx + 1}: тема ${item.theme}, герой ${item.hero}, режим ${item.mode}, цель ${item.mission}, сложность ${item.difficulty}`
  ).join('; ');
  return `Удиви меня новой игрой по моим предпочтениям (${summary}). Сохрани одну знакомую черту и придумай новое сочетание.`.slice(0, 300);
}

export function buildPromptFromAnswers(answers) {
  return `Игра-сюрприз. Мир: ${answers[0]}. Действие: ${answers[1]}. Сюрприз: ${answers[2]}.`.slice(0, 300);
}

export async function handleSurprise({
  body, key, model, generate, askSurprise = askSurpriseQuestions, generationStatus,
}) {
  const mode = parseRequestedMode(body.mode);
  const difficulty = parseDifficulty(body.difficulty);
  if (!mode || !difficulty) {
    return { status: 422, error: 'Выбери допустимый режим и сложность игры.' };
  }

  if (body.action === 'questions') {
    if (key) {
      const status = await generationStatus();
      if (status !== 200) return { status, rateLimited: true };
      try {
        const questions = await askSurprise({ key, model, mode, difficulty });
        if (questions) return { status: 200, data: { questions, source: 'ai' } };
      } catch {
        // Если OpenAI недоступен, используем три готовых вопроса
      }
    }
    return { status: 200, data: { questions: defaultSurpriseQuestions, source: 'demo' } };
  }

  let preferences = [];
  if (body.history !== undefined) {
    const parsed = parseSurpriseHistory(body.history, body.author);
    if (!parsed) {
      return { status: 422, error: 'Не удалось проверить список твоих прошлых игр.' };
    }
    preferences = parsed;
  }

  let prompt = '';
  if (preferences.length > 0) {
    prompt = buildPromptFromHistory(preferences);
  } else {
    const answers = parseSurpriseAnswers(body.answers);
    if (!answers) {
      return { status: 422, error: 'Ответь на все три вопроса короткой фразой без ссылок и контактов.' };
    }
    prompt = buildPromptFromAnswers(answers);
  }

  const status = await generationStatus();
  if (status !== 200) return { status, rateLimited: true };

  let game;
  try {
    if (key) {
      game = await generate({
        key,
        model,
        prompt,
        current: null,
        mode,
        difficulty,
        ...(preferences.length ? { preferences } : {}),
      });
    } else if (preferences.length > 0) {
      game = makeSurpriseDemoGame({ preferences, mode, difficulty });
    } else {
      game = makeDemoGame(prompt, null, { mode, difficulty });
    }
  } catch (failure) {
    if (failure instanceof GenerationError) return { status: 502, error: failure.message };
    return { status: 502, error: 'Генератор сейчас не ответил. Попробуй ещё раз.' };
  }

  game = parseGame(game);
  if (!game) {
    return { status: 422, error: 'Ответ не подошёл для игры. Попробуй ещё раз.' };
  }
  if(!game.program) game = applyGameChoices(game, { mode, difficulty, current: null, prompt });
  game.world ??= demoWorld(prompt);
  game.template ??= 'explore';
  delete game.coverId;
  return { status: 200, data: { game, source: key ? 'ai' : 'demo', prompt } };
}
