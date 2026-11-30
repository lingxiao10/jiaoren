// 把 data/app.db 在线备份到 data/backup/app-<时间戳>.db（SQLite backup API，运行中也安全）
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const Database = createRequire(path.join(ROOT, 'backend', 'package.json'))('better-sqlite3');
const dir = path.join(ROOT, 'data', 'backup');
mkdirSync(dir, { recursive: true });
const out = path.join(dir, `app-${Date.now()}.db`);
await new Database(path.join(ROOT, 'data', 'app.db'), { readonly: true }).backup(out);
console.log(out);
