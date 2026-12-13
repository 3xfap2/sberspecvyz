import { createHash, randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const maxBytes = 64 * 1024;
export const avatarBodyLimit = 96 * 1024;
export const avatarIdPattern = /^[a-f0-9]{32}$/u;

function sanitizeAvatarJpeg(bytes) {
  if (bytes.length < 20 || bytes.readUInt16BE(0) !== 0xffd8 || bytes.readUInt16BE(bytes.length - 2) !== 0xffd9) {
    return null;
  }
  const parts = [bytes.subarray(0, 2)];
  let hasFrame = false;
  for (let offset = 2; offset + 4 < bytes.length;) {
    if (bytes[offset] !== 0xff) return null;
    const marker = bytes[offset + 1];
    const length = bytes.readUInt16BE(offset + 2);
    const next = offset + 2 + length;
    if (length < 2 || next > bytes.length - 2) return null;
    if (marker === 0xe0) {
      if (length !== 16 || bytes.toString('ascii', offset + 4, offset + 9) !== 'JFIF\0') return null;
    } else if (marker === 0xe2 && length >= 14 &&
      bytes.toString('ascii', offset + 4, offset + 16) === 'ICC_PROFILE\0') {
      // Canvas can include a color profile even when drawing into its default sRGB space.
      offset = next;
      continue;
    } else if (marker === 0xc0) {
      if (length < 8 || hasFrame || bytes[offset + 4] !== 8) return null;
      const height = bytes.readUInt16BE(offset + 5);
      const width = bytes.readUInt16BE(offset + 7);
      if (width !== height || width < 1 || width > 256) return null;
      hasFrame = true;
    } else if (marker === 0xda) {
      if (!hasFrame || next >= bytes.length - 2) return null;
      for (let position = next; position < bytes.length - 2; position++) {
        if (bytes[position] !== 0xff) continue;
        const code = bytes[++position];
        if (code !== 0 && (code < 0xd0 || code > 0xd7)) return null;
      }
      return Buffer.concat([...parts, bytes.subarray(offset)]);
    } else if (![0xc4, 0xdb, 0xdd].includes(marker)) {
      return null;
    }
    parts.push(bytes.subarray(offset, next));
    offset = next;
  }
  return null;
}

export function decodeAvatar(value) {
  if (typeof value !== 'string' || value.length > avatarBodyLimit) return null;
  const match = value.match(/^data:image\/jpeg;base64,([A-Za-z0-9+/]+={0,2})$/u);
  if (!match) return null;
  const bytes = Buffer.from(match[1], 'base64');
  if (bytes.length > maxBytes || bytes.toString('base64') !== match[1]) return null;
  return sanitizeAvatarJpeg(bytes);
}

export function createAvatarStore(directory) {
  const file = id => join(directory, id + '.jpg');
  return {
    save(author, bytes) {
      const id = createHash('sha256').update(author).update('\0').update(bytes).digest('hex').slice(0, 32);
      mkdirSync(directory, { recursive: true });
      const temporary = file(id) + '.' + randomUUID() + '.tmp';
      try {
        writeFileSync(temporary, bytes, { flag: 'wx' });
        renameSync(temporary, file(id));
      } finally {
        rmSync(temporary, { force: true });
      }
      return id;
    },
    read: id => readFileSync(file(id)),
    discard(id) {
      try { rmSync(file(id), { force: true }); }
      catch { console.warn('Не удалось удалить прежний файл аватара.'); }
    },
  };
}
