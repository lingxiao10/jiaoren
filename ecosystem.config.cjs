const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');

// 机器人令牌、Slack 凭据等只放本机私有文件，不进仓库
const secretsFile = path.join(os.homedir(), '.config/jiaoren/secrets.json');
const secrets = fs.existsSync(secretsFile) ? JSON.parse(fs.readFileSync(secretsFile, 'utf8')) : {};

module.exports = {
  apps: [{
    name: 'jiaoren-server',
    cwd: __dirname,
    script: path.join(__dirname, 'backend/dist/backend/src/index.js'),
    // 本机统一 Node 24；别的机器上用 PATH 里的 node（需要 Node 22+）
    interpreter: process.env.JIAOREN_NODE || (fs.existsSync('/usr/local/node24/bin/node') ? '/usr/local/node24/bin/node' : 'node'),
    env: { NODE_ENV: 'production', JIAOREN_PORT: '19885', JIAOREN_PUBLIC_BASE: 'https://jiaoren.xfeixie.com', JIAOREN_PROXY: 'http://127.0.0.1:10809', ...secrets },
    max_memory_restart: '300M',
    kill_timeout: 5000,
  }],
};
