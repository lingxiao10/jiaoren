import path from 'node:path';

// 纯配置与常量，零逻辑。路径按编译产物位置（dist/backend/src/config）回推到项目根。
const ROOT = path.resolve(__dirname, '../../../../..');

export const AppConfig = {
  ROOT,
  DOMAIN: 'jiaoren.xfeixie.com',
  PUBLIC_BASE: process.env.JIAOREN_PUBLIC_BASE ?? 'https://jiaoren.xfeixie.com',
  // 微信公众号网页授权域名与 JSAPI 支付授权目录沿用飞写（ai.xfeixie.com 的 /api/wallet/），nginx 精确路径转发到本服务
  WECHAT_ENTRY_BASE: process.env.JIAOREN_WECHAT_ENTRY_BASE ?? 'https://ai.xfeixie.com',
  PAY_ENTRY_PATH: '/api/wallet/jiaoren-entry',
  WX_PAGE_PREFIX: '/jiaoren-w',
  PORT: Number(process.env.JIAOREN_PORT ?? 19885),
  HOST: '127.0.0.1',
  DB_FILE: process.env.JIAOREN_DB_FILE ?? path.join(ROOT, 'data', 'app.db'),
  BACKUP_DIR: path.join(ROOT, 'data', 'backup'),
  VERIFY_DIR: path.join(ROOT, 'data', 'verify'),
  RUNTIME_PORT_FILE: path.join(ROOT, '.runtime-port'),
  FRONTEND_DIST: path.join(ROOT, 'frontend', 'dist'),
  // 可选：本机凭据资料库（部署方自己的文件）。开源部署直接用环境变量即可，文件不存在时全部按空处理
  CREDENTIALS_FILE: process.env.JIAOREN_CREDENTIALS_FILE ?? '/home/claudeuser/tools/credentials.local/catalog.json',
  // 访问 Telegram、Discord、Google 推送等境外服务走本机代理（国内服务器直连不通）
  PROXY: process.env.JIAOREN_PROXY ?? '',
  TELEGRAM_TOKEN: process.env.JIAOREN_TELEGRAM_TOKEN ?? '',
  SLACK_CLIENT_ID: process.env.JIAOREN_SLACK_CLIENT_ID ?? '',
  SLACK_CLIENT_SECRET: process.env.JIAOREN_SLACK_CLIENT_SECRET ?? '',
  VAPID_FILE: process.env.JIAOREN_VAPID_FILE ?? path.join(ROOT, 'data', 'vapid.json'),
  LOG_LEVEL: (process.env.JIAOREN_LOG_LEVEL ?? 'info') as 'debug' | 'info' | 'warn' | 'error',
};

export const LimitConfig = {
  FREE_DAILY: 20,
  PRO_DAILY: 500,
  TITLE_MAX: 120,
  BODY_MAX: 8000,
  QUESTIONS_MAX: 20,
  OPTIONS_MAX: 20,
  OPTION_MAX: 200,
  REPLY_TEXT_MAX: 4000,
  WAIT_DEFAULT_S: 120,
  WAIT_MAX_S: 290,
  REST_WAIT_MAX_S: 55,
  SESSION_DAYS: 90,
  EMAIL_CODE_PER_IP_HOUR: 10,
  OAUTH_REQUEST_MINUTES: 15,
  OAUTH_ACCESS_DAYS: 30,
  OAUTH_REFRESH_DAYS: 365,
  REFERRAL_BONUS: 10,
  REFERRAL_BONUS_CAP: 200,
  REFERRAL_WINDOW_MIN: 60,
  TICKET_MINUTES: 10,
  EMAIL_CODE_MINUTES: 10,
  EMAIL_CODE_ATTEMPTS: 5,
  EMAIL_CODE_PER_HOUR: 5,
};

// 价目表：用户看到的数字就是收的数字（人民币走微信，美元走 PayPal，各自标价，不做汇率换算）
export const PriceConfig = {
  ITEMS: [
    { id: 'pro_month', days: 31, cny: 9.9, usd: 1.99 },
    { id: 'pro_year', days: 366, cny: 79, usd: 14.99 },
  ] as const,
};

export const WechatTemplateConfig = {
  // 公众号「待处理工单提醒」模板字段（与通知中心同一模板）
  TITLE_FIELD: 'thing17',
  TIME_FIELD: 'time15',
  STATUS_FIELD: 'short_thing5',
  TITLE_CHARS: 20,
};

// 可粘贴地址订阅的渠道：地址必须以这些前缀开头（bark/ntfy/webhook 允许任意 https，私网地址一律拒绝）
export const ChannelConfig = {
  KINDS: ['webpush', 'telegram', 'slack', 'discord', 'feishu', 'dingtalk', 'wecom', 'bark', 'ntfy', 'webhook'] as const,
  URL_PREFIX: {
    slack: ['https://hooks.slack.com/'],
    discord: ['https://discord.com/api/webhooks/', 'https://discordapp.com/api/webhooks/'],
    feishu: ['https://open.feishu.cn/open-apis/bot/', 'https://open.larksuite.com/open-apis/bot/'],
    dingtalk: ['https://oapi.dingtalk.com/robot/send'],
    wecom: ['https://qyapi.weixin.qq.com/cgi-bin/webhook/send'],
    bark: ['https://'],
    ntfy: ['https://'],
    webhook: ['https://'],
  } as Record<string, string[]>,
  MAX_PER_ACCOUNT: 10,
  TICKET_MINUTES: 15,
  BODY_CHARS: 600,
};

export const MailConfig = {
  FROM: process.env.JIAOREN_MAIL_FROM ?? '叫人 Jiaoren <jiaoren@devokai.com>',
};
