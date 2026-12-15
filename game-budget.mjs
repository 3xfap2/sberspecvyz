import { ledger } from './payments.mjs';
import { DatabaseSync } from 'node:sqlite';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('./', import.meta.url));
export const exhausted = 'Все 3 попытки с ИИ использованы. До ручного сброса можно играть в сохранённые игры.';

export function gameBudget(action, directory = process.env.IGROLAB_DATA_DIR || root) {
  if(action==='reset')ledger(directory).resetAttempts();
  const db = new DatabaseSync(resolve(directory, 'game-budget.sqlite'));
  try {
    db.exec(`PRAGMA busy_timeout = 3000;
      CREATE TABLE IF NOT EXISTS budget (id INTEGER PRIMARY KEY CHECK(id=1), used INTEGER NOT NULL CHECK(used BETWEEN 0 AND 3));
      INSERT OR IGNORE INTO budget VALUES (1, 0);`);
    // Reserve before calling the provider, even if a timeout later hides its response.
    if (action === 'reserve') return db.prepare('UPDATE budget SET used=used+1 WHERE id=1 AND used<3').run().changes === 1;
    if (action === 'reset') db.exec('UPDATE budget SET used=0 WHERE id=1');
    return 3 - db.prepare('SELECT used FROM budget WHERE id=1').get().used;
  } finally {
    db.close();
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { process.loadEnvFile(resolve(root, '.env')); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
  const book=ledger(process.env.IGROLAB_DATA_DIR||root,resolve(process.env.IGROLAB_DATA_DIR||root,'accounts.json'));
  if(process.argv[2]==='--settle')book.reconcile(Number(process.argv[3]),process.argv[4]);
  if(process.argv[2]==='--reset-rubles')book.reset();
  if(process.argv[2]==='--journal')console.table(book.journal());
  const {spent,held,available}=book.status();
  console.log('Расходы в ₽', {подтверждено:spent/1e6,зарезервировано:held/1e6,доступно:available/1e6});
  const action = process.argv[2] === '--reset' ? 'reset' : 'status';
  if(action==='reset')book.resetAttempts();
  if(process.argv[2]==='--user'&&process.argv[3])console.log('Осталось попыток с ИИ:',book.remaining(process.argv[3]),'из 3');
}
