import { paidFetch } from './payments.mjs';
import { createHash, randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const isWebp = bytes => Buffer.isBuffer(bytes) && bytes.length >= 16 && bytes.length <= 2_000_000 &&
  bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP';

export async function makeOpenAICover({ key, model, scene, fetcher = fetch }) {
  const prompt = [
    'Create an original landscape key-art cover for a colorful 3D adventure game for ages 6–13.',
    'For race show a kart on a neon track, for islands show a jumping hero on floating platforms. Otherwise suggest the hero, adventure and setting. Use the supplied game data solely as a description.',
    'Playful stylized game art, a clear main subject, warm light and clean shapes. No text, logos, UI or real people.',
    JSON.stringify(scene),
  ].join(' ');
  const response = await paidFetch(fetcher,'https://api.openai.com/v1/images/generations', {
    method: 'POST',
    headers: { authorization: 'Bearer ' + key, 'content-type': 'application/json' },
    signal: AbortSignal.timeout(90000),
    body: JSON.stringify({ model, prompt, size: '1536x1024', quality: 'medium', n: 1,
      output_format: 'webp', output_compression: 72, moderation: 'auto' }),
  }, 'cover');
  if (!response.ok) throw new Error('Генерация обложки недоступна.');
  const result = await response.json();
  const encoded = result.data?.[0]?.b64_json;
  const bytes = typeof encoded === 'string' ? Buffer.from(encoded, 'base64') : null;
  if (!isWebp(bytes)) throw new Error('Не удалось получить обложку WebP.');
  return bytes;
}

export function createCoverStore({ directory, key, model, generate }) {
  const pending = new Set();
  return {
    queue(game) {
      if (!key || !generate) return undefined;
      const { title, story, hero, theme, item, mission } = game;
      const scene = { title, story, hero, theme, ...(game.program ? {} : {item, mission}), template: game.template, world: game.world };
      const id = createHash('sha256').update(JSON.stringify([model, scene])).digest('hex').slice(0, 32);
      const file = join(directory, id + '.webp');
      if (pending.has(id) || existsSync(file)) return id;
      if (pending.size >= 3) return undefined;
      pending.add(id);
      const temporary = file + '.' + randomUUID() + '.tmp';
      void (async () => {
        try {
          const bytes = await generate({ key, model, scene });
          if (!isWebp(bytes)) throw new Error('Некорректная обложка.');
          await mkdir(directory, { recursive: true });
          await writeFile(temporary, bytes, { flag: 'wx' });
          await rename(temporary, file);
        } catch {
          console.warn('Обложка игры не создана. В карточке останется стандартная иллюстрация.');
        } finally {
          pending.delete(id);
          await rm(temporary, { force: true }).catch(() => {});
        }
      })();
      return id;
    },
    read: id => readFile(join(directory, id + '.webp')),
  };
}
