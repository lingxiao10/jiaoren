const path = require('node:path');

module.exports = {
  apps: [{
    name: 'jiaoren-server',
    cwd: __dirname,
    script: path.join(__dirname, 'backend/dist/backend/src/index.js'),
    interpreter: '/usr/local/node24/bin/node',
    env: { NODE_ENV: 'production', JIAOREN_PORT: '19885', JIAOREN_PUBLIC_BASE: 'https://jiaoren.xfeixie.com', JIAOREN_PROXY: 'http://127.0.0.1:10809' },
    max_memory_restart: '300M',
    kill_timeout: 5000,
  }],
};
