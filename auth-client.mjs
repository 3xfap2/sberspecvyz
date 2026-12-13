import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

const binary = fileURLToPath(new URL(process.platform === 'win32' ? './auth-service.exe' : './auth-service', import.meta.url));
const cookie = 'igrolab_session';

export function sessionToken(request) {
  const value = request.headers.cookie?.split(';').map(part => part.trim())
    .find(part => part.startsWith(cookie + '='))?.slice(cookie.length + 1);
  return /^[a-f0-9]{64}$/u.test(value || '') ? value : '';
}

export function sessionCookie(token, secure) {
  return `${cookie}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${token ? 604800 : 0}${secure ? '; Secure' : ''}`;
}

export function sameOrigin(request, secure = false) {
  if (request.headers['sec-fetch-site'] === 'cross-site') return false;
  const origin = request.headers.origin;
  return !origin || origin === `${secure ? 'https' : 'http'}://${request.headers.host}`;
}

export function createAuth({ accountPath, executable = process.env.IGROLAB_AUTH_BIN || binary }) {
  let child;
  let id = 0;
  let ended = false;
  const pending = new Map();
  let checking = 0;
  const unavailable = { status: 503 };

  function finish() {
    ended = true;
    for (const complete of pending.values()) complete(unavailable);
  }

  return {
    close() {
      child?.kill();
      finish();
    },
    call(action, input = {}) {
      // Keep session lookups separate from slower password hashes and disk writes.
      const lookup = action === 'session';
      if (ended || (lookup ? checking >= 96 : pending.size - checking >= 24)) return Promise.resolve(unavailable);
      if (!child) {
        const startupError = () => {
          console.error('Не удалось запустить Go-сервис авторизации. Проверь сборку в README.md.');
          finish();
        };
        try {
          child = spawn(executable, [accountPath], {
            stdio: ['pipe', 'pipe', 'inherit'], windowsHide: true,
            env: process.env.SystemRoot ? { SystemRoot: process.env.SystemRoot } : {},
          });
        } catch {
          startupError();
          return Promise.resolve(unavailable);
        }
        child.once('error', startupError);
        child.once('exit', finish);
        child.stdin.on('error', finish);
        createInterface({ input: child.stdout }).on('line', line => {
          try {
            const result = JSON.parse(line);
            pending.get(result.id)?.(result);
          } catch {
            finish();
            child.kill();
          }
        });
      }
      const requestId = ++id;
      return new Promise(resolve => {
        const timer = setTimeout(() => {
          finish();
          child.kill();
        }, 8000);
        if (lookup) checking++;
        pending.set(requestId, result => {
          if (lookup) checking--;
          clearTimeout(timer);
          pending.delete(requestId);
          resolve(result);
        });
        child.stdin.write(JSON.stringify({ ...input, action, id: requestId }) + '\n');
      });
    },
  };
}
