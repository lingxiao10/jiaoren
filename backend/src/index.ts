import fs from 'node:fs';
import express from 'express';
import { AppConfig } from './config/AppConfig';
import { Logger } from './helper/Logger';
import { Port } from './helper/Port';
import { Migrations } from './logic_realize/Migrations';
import { agentRoutes } from './server/AgentRoutes';
import { webRoutes } from './server/WebRoutes';
import { payRoutes } from './server/PayRoutes';
import { wechatRoutes } from './server/WechatRoutes';
import { mcpRoute } from './server/McpRoute';
import { oauthRoutes } from './server/OAuthRoutes';
import { channelRoutes } from './server/ChannelRoutes';
import { TelegramInbox } from './logic_realize/TelegramInbox';
import { staticRoutes } from './server/StaticRoutes';

async function main(): Promise<void> {
  Migrations.up();
  await Port.check(AppConfig.PORT, AppConfig.HOST);
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 'loopback');
  // 微信回调要原始 XML，先挂它再挂全局 JSON
  payRoutes(app);
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: false, limit: '256kb' }));
  oauthRoutes(app);
  mcpRoute(app);
  agentRoutes(app);
  webRoutes(app);
  channelRoutes(app);
  wechatRoutes(app);
  staticRoutes(app);
  app.listen(AppConfig.PORT, AppConfig.HOST, () => {
    fs.writeFileSync(AppConfig.RUNTIME_PORT_FILE, String(AppConfig.PORT));
    Logger.info('index', `jiaoren listening on http://${AppConfig.HOST}:${AppConfig.PORT}`);
    TelegramInbox.start();
  });
}

main().catch((e) => {
  Logger.error('index', (e as Error).stack ?? String(e));
  process.exit(1);
});
