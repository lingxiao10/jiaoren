import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { AppConfig } from '../config/AppConfig';

// 前端构建产物 + 多页入口 + 微信域名校验文件
export function staticRoutes(app: express.Express): void {
  const dist = AppConfig.FRONTEND_DIST;
  const page = (file: string) => (_req: express.Request, res: express.Response) => {
    res.set('Cache-Control', 'no-cache').sendFile(path.join(dist, file));
  };
  app.get('/app', page('app.html'));
  app.get('/r/:token', page('reply.html'));
  app.get('/s/:ticket', page('sub.html'));
  app.get(/^\/MP_verify_[A-Za-z0-9]+\.txt$/, (req, res) => {
    const file = path.join(AppConfig.VERIFY_DIR, path.basename(req.path));
    if (!fs.existsSync(file)) { res.status(404).end(); return; }
    res.type('text/plain').sendFile(file);
  });
  app.get('/.well-known/glama.json', (_req, res) => { res.type('application/json').sendFile(path.join(dist, '.well-known', 'glama.json')); });
  app.use('/assets', express.static(path.join(dist, 'assets'), { immutable: true, maxAge: '365d' }));
  app.use(express.static(dist, { index: 'index.html', maxAge: '10m', extensions: ['html'] }));
}
