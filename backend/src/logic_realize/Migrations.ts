import { db, DB } from '../helper/Sqlite';
import { Logger } from '../helper/Logger';

// 表结构唯一出处：版本号 + 递增迁移（PRAGMA user_version），只增不改
const STEPS: Array<(d: DB) => void> = [
  (d) => d.exec(`
    CREATE TABLE IF NOT EXISTS account(
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE,
      wechat_openid TEXT UNIQUE,
      wechat_following INTEGER,
      api_key TEXT NOT NULL UNIQUE,
      pro_until INTEGER,
      lang TEXT NOT NULL DEFAULT 'zh',
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS session(
      id TEXT PRIMARY KEY,
      account_id TEXT NOT NULL REFERENCES account(id),
      created_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS idx_session_account ON session(account_id);
    CREATE TABLE IF NOT EXISTS login_ticket(
      id TEXT PRIMARY KEY,
      purpose TEXT NOT NULL,
      account_id TEXT,
      status TEXT NOT NULL DEFAULT 'pending',
      result_account_id TEXT,
      created_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS email_code(
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL,
      code_hash TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      used INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS idx_email_code_email ON email_code(email, created_at);
    CREATE TABLE IF NOT EXISTS message(
      id TEXT PRIMARY KEY,
      account_id TEXT NOT NULL REFERENCES account(id),
      kind TEXT NOT NULL,
      title TEXT NOT NULL,
      body TEXT NOT NULL DEFAULT '',
      questions_json TEXT NOT NULL DEFAULT '[]',
      reply_token TEXT NOT NULL UNIQUE,
      status TEXT NOT NULL,
      channel TEXT,
      delivery_error TEXT,
      source TEXT,
      created_at INTEGER NOT NULL,
      answered_at INTEGER);
    CREATE INDEX IF NOT EXISTS idx_message_account ON message(account_id, created_at);
    CREATE TABLE IF NOT EXISTS reply(
      id TEXT PRIMARY KEY,
      message_id TEXT NOT NULL REFERENCES message(id),
      text TEXT NOT NULL DEFAULT '',
      answers_json TEXT NOT NULL DEFAULT '[]',
      created_at INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS idx_reply_message ON reply(message_id, created_at);
    CREATE TABLE IF NOT EXISTS payment_order(
      aid INTEGER PRIMARY KEY AUTOINCREMENT,
      rid TEXT NOT NULL UNIQUE,
      out_trade_no TEXT NOT NULL UNIQUE,
      account_id TEXT NOT NULL REFERENCES account(id),
      channel TEXT NOT NULL,
      item_id TEXT NOT NULL,
      days INTEGER NOT NULL,
      amount_fen INTEGER NOT NULL,
      currency TEXT NOT NULL,
      description TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      channel_order_no TEXT,
      paypal_approve_url TEXT,
      idempotency_key TEXT NOT NULL,
      paid_at INTEGER,
      created_at INTEGER NOT NULL,
      UNIQUE(account_id, idempotency_key));
    CREATE INDEX IF NOT EXISTS idx_order_account ON payment_order(account_id, created_at);
  `),
  // v2：双向邀请（邀请人和被邀请人每天各多 N 条）
  (d) => d.exec(`
    ALTER TABLE account ADD COLUMN ref_code TEXT;
    ALTER TABLE account ADD COLUMN referred_by TEXT;
    ALTER TABLE account ADD COLUMN bonus_daily INTEGER NOT NULL DEFAULT 0;
    UPDATE account SET ref_code = lower(hex(randomblob(4))) WHERE ref_code IS NULL;
    CREATE UNIQUE INDEX IF NOT EXISTS idx_account_ref ON account(ref_code);
    CREATE INDEX IF NOT EXISTS idx_account_referred ON account(referred_by);
  `),
  // v3：首次来源（哪个教程、哪篇帖子、哪个回复页带来的），用于看各渠道转化
  (d) => d.exec(`ALTER TABLE account ADD COLUMN signup_source TEXT`),
  // v4：MCP OAuth 2.1（动态注册客户端、授权请求、令牌），让 Claude.ai / ChatGPT 这类只认 OAuth 的客户端能连
  (d) => d.exec(`
    CREATE TABLE IF NOT EXISTS oauth_client(
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      redirect_uris_json TEXT NOT NULL,
      created_at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS oauth_request(
      id TEXT PRIMARY KEY,
      client_id TEXT NOT NULL REFERENCES oauth_client(id),
      redirect_uri TEXT NOT NULL,
      code_challenge TEXT NOT NULL,
      state TEXT,
      account_id TEXT,
      code_hash TEXT UNIQUE,
      status TEXT NOT NULL DEFAULT 'pending',
      created_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS oauth_token(
      id TEXT PRIMARY KEY,
      account_id TEXT NOT NULL REFERENCES account(id),
      client_id TEXT NOT NULL,
      kind TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS idx_oauth_token_account ON oauth_token(account_id);
  `),
  // v5：多渠道订阅（手机/浏览器推送、Telegram、Slack、Discord、飞书、钉钉、企业微信、Bark、ntfy、Webhook）
  (d) => d.exec(`
    CREATE TABLE IF NOT EXISTS channel(
      id TEXT PRIMARY KEY,
      account_id TEXT NOT NULL REFERENCES account(id),
      kind TEXT NOT NULL,
      label TEXT NOT NULL DEFAULT '',
      config_json TEXT NOT NULL,
      enabled INTEGER NOT NULL DEFAULT 1,
      last_ok_at INTEGER,
      last_error TEXT,
      created_at INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS idx_channel_account ON channel(account_id);
    CREATE TABLE IF NOT EXISTS channel_ticket(
      id TEXT PRIMARY KEY,
      account_id TEXT NOT NULL REFERENCES account(id),
      kind TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      created_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL);
  `),
];

export class Migrations {
  static up(): number {
    const d = db();
    const current = Number(d.pragma('user_version', { simple: true }));
    for (let v = current; v < STEPS.length; v++) {
      d.transaction(() => {
        STEPS[v](d);
        d.pragma(`user_version = ${v + 1}`);
      })();
      Logger.info('Migrations', `migrated to v${v + 1}`);
    }
    return STEPS.length;
  }
}
