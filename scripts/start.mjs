// 启动：端口自检 → 后端 build → 前端 build（都先出到临时目录，成功后原子替换 dist）→ pm2 重启/首次启动。
// 引导脚本（构建工具还没跑之前就要执行），按约定允许用 .mjs。
import { execFileSync } from 'node:child_process';
import { existsSync, renameSync, rmSync } from 'node:fs';
import net from 'node:net';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const APP = 'jiaoren-server';
const PORT = Number(process.env.JIAOREN_PORT ?? 19885);
const GUARD = '/home/claudeuser/tools/resource-guard.cjs';
const run = (cmd, args, cwd, env = {}) => execFileSync(cmd, args, { cwd, stdio: 'inherit', env: { ...process.env, ...env } });

function swap(dir) {
  const dist = path.join(dir, 'dist'), tmp = path.join(dir, 'dist.tmp'), old = path.join(dir, 'dist.old');
  rmSync(old, { recursive: true, force: true });
  if (existsSync(dist)) renameSync(dist, old);
  renameSync(tmp, dist);
  rmSync(old, { recursive: true, force: true });
}

function pm2Has(name) {
  try { return JSON.parse(execFileSync('pm2', ['jlist'], { encoding: 'utf8' })).some((p) => p.name === name); } catch { return false; }
}

async function portFreeOrOurs() {
  const free = await new Promise((resolve) => {
    const s = net.createServer().once('error', () => resolve(false)).listen(PORT, '127.0.0.1', () => s.close(() => resolve(true)));
  });
  if (free || pm2Has(APP)) return;
  throw new Error(`端口 ${PORT} 被别的进程占用（不是 ${APP}），不启动。用 lsof -i:${PORT} 查看`);
}

const guarded = (cwd, args, env) => existsSync(GUARD) ? run('node', [GUARD, 'build', ...args], cwd, env) : run(args[0], args.slice(1), cwd, env);

await portFreeOrOurs();
const be = path.join(ROOT, 'backend');
rmSync(path.join(be, 'dist.tmp'), { recursive: true, force: true });
guarded(be, ['pnpm', 'exec', 'tsc', '-p', 'tsconfig.json', '--outDir', 'dist.tmp']);
swap(be);
run('node', [path.join(ROOT, 'scripts/gen-guides.mjs')], ROOT);
const fe = path.join(ROOT, 'frontend');
guarded(fe, ['pnpm', 'run', 'build'], { JR_OUT_DIR: 'dist.tmp' });
swap(fe);
if (process.argv.includes('--build-only')) process.exit(0);
if (pm2Has(APP)) run('pm2', ['restart', APP, '--update-env'], ROOT);
else run('pm2', ['start', path.join(ROOT, 'ecosystem.config.cjs')], ROOT);
run('pm2', ['save'], ROOT);
