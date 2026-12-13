import { createHash } from 'node:crypto';
import { suitableText } from './game-spec.mjs';

export function redisAddress(env) {
  if (env.REDIS_URL) return env.REDIS_URL;
  if (!env.REDIS_PASSWORD) return undefined;
  if (!/^[a-f0-9]{64}$/i.test(env.REDIS_PASSWORD)) throw new Error('Проверь формат REDIS_PASSWORD');
  return 'redis://:' + env.REDIS_PASSWORD + '@127.0.0.1:16379';
}

// Reserve both counters together. No audio, transcript or raw login is written to Redis.
const reserve = `
  if tonumber(redis.call('GET', KEYS[1]) or '0') >= 30 or
     tonumber(redis.call('GET', KEYS[2]) or '0') >= 300 then return 0 end
  for i = 1, 2 do
    redis.call('INCR', KEYS[i])
    redis.call('EXPIREAT', KEYS[i], ARGV[1])
  end
  return 1
`;

export function cacheRobloxLookup(url, lookup, namespace = 'igrolab') {
  if (!url) {
    const counts = new Map();
    let total = 0;
    let day = '';
    return { lookup, close() {}, reserveSpeech(login) {
      const now = new Date().toISOString().slice(0, 10);
      if (day !== now) { day = now; total = 0; counts.clear(); }
      const used = counts.get(login) || 0;
      if (used >= 30 || total >= 300) return 429;
      counts.set(login, used + 1);
      total++;
      return 200;
    } };
  }
  let client;
  let closed = false;
  let warned = false;
  const pending = new Map();
  function warn() {
    if (closed || warned) return;
    warned = true;
    console.warn('Кэш Roblox недоступен. Используем прямой запрос.');
  }
  const ready = import('redis').then(async ({ createClient }) => {
    if (closed) return;
    client = createClient({
      url,
      disableOfflineQueue: true,
      socket: { connectTimeout: 500, reconnectStrategy: retries => Math.min(retries * 200 + 100, 5000) },
      commandOptions: { timeout: 350, rejectInFlight: true },
    });
    client.on('error', warn);
    await client.connect();
  });
  ready.catch(warn);

  async function get(placeId) {
    const key = 'igrolab:roblox:v1:' + placeId;
    if (client?.isReady) {
      try {
        const hit = JSON.parse(await client.get(key));
        if (hit && suitableText(hit.title, 80) && typeof hit.description === 'string' &&
          (hit.description === '' || suitableText(hit.description, 260))) return { title: hit.title, description: hit.description };
      } catch {
        warn();
      }
    }
    const value = await lookup(placeId);
    if (value && client?.isReady) {
      client.set(key, JSON.stringify(value), { EX: 3600 }).catch(warn);
    }
    return value;
  }

  return {
    async reserveSpeech(login) {
      if (!client?.isReady) return 503;
      const day = Math.floor(Date.now() / 86400000);
      const prefix = namespace + ':speech:' + day + ':';
      const id = createHash('sha256').update(login).digest('hex');
      try {
        const accepted = await client.eval(reserve, {
          keys: [prefix + id, prefix + 'total'], arguments: [String((day + 1) * 86400)],
        });
        return accepted === 1 ? 200 : 429;
      } catch {
        warn();
        return 503;
      }
    },
    lookup(placeId) {
      if (!pending.has(placeId)) pending.set(placeId, get(placeId).finally(() => pending.delete(placeId)));
      return pending.get(placeId);
    },
    close() {
      closed = true;
      if (client?.isOpen) client.destroy();
    },
  };
}
