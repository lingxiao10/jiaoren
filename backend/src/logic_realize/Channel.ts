import QRCode from 'qrcode';
import { db } from '../helper/Sqlite';
import { Ids } from '../helper/Ids';
import { Logger } from '../helper/Logger';
import { ChannelSenders } from '../helper/ChannelSenders';
import { TelegramBot } from '../helper/TelegramBot';
import { proxyFetch } from '../helper/ProxyFetch';
import { AppConfig, ChannelConfig } from '../config/AppConfig';
import { ChannelStruct, ChannelRow, TicketRow, OutMessage, DeliveryResult } from '../logic_struct/ChannelStruct';
import type { ChannelKind, ChannelView } from '../../../shared/types';

const PRIVATE_HOST = /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|0\.|\[?::1\]?|169\.254\.)/i;

export class Channel extends ChannelStruct {
  protected static _view(r: ChannelRow): ChannelView {
    return { id: r.id, kind: r.kind, label: r.label, enabled: r.enabled === 1, lastOkAt: r.last_ok_at, lastError: r.last_error, createdAt: r.created_at };
  }
  protected static _listRows(accountId: string): ChannelRow[] {
    return db().prepare('SELECT * FROM channel WHERE account_id = ? ORDER BY created_at').all(accountId) as ChannelRow[];
  }
  protected static _urlOk(u: string, prefixes: string[]): boolean {
    try {
      const x = new URL(u);
      return x.protocol === 'https:' && !PRIVATE_HOST.test(x.hostname) && prefixes.some((p) => u.startsWith(p)) && u.length <= 500;
    } catch {
      return false;
    }
  }
  protected static _insert(accountId: string, kind: ChannelKind, label: string, cfg: object): ChannelRow {
    const id = Ids.id('ch');
    db().prepare('INSERT INTO channel(id, account_id, kind, label, config_json, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(id, accountId, kind, label, JSON.stringify(cfg), Date.now());
    return db().prepare('SELECT * FROM channel WHERE id = ?').get(id) as ChannelRow;
  }
  protected static _delete(accountId: string, id: string): boolean {
    return db().prepare('DELETE FROM channel WHERE id = ? AND account_id = ?').run(id, accountId).changes > 0;
  }
  protected static _setEnabled(accountId: string, id: string, enabled: boolean): ChannelRow | undefined {
    db().prepare('UPDATE channel SET enabled = ? WHERE id = ? AND account_id = ?').run(enabled ? 1 : 0, id, accountId);
    return db().prepare('SELECT * FROM channel WHERE id = ? AND account_id = ?').get(id, accountId) as ChannelRow | undefined;
  }
  protected static _telegramEnabled(): boolean {
    return TelegramBot.enabled();
  }
  protected static _slackEnabled(): boolean {
    return Boolean(AppConfig.SLACK_CLIENT_ID && AppConfig.SLACK_CLIENT_SECRET);
  }
  protected static async _slackExchange(code: string): Promise<{ url: string; label: string }> {
    const body = new URLSearchParams({ client_id: AppConfig.SLACK_CLIENT_ID, client_secret: AppConfig.SLACK_CLIENT_SECRET, code, redirect_uri: `${AppConfig.PUBLIC_BASE}/slack/callback` }).toString();
    const r = await proxyFetch('https://slack.com/api/oauth.v2.access', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body });
    const j = JSON.parse(r.text) as { ok: boolean; error?: string; team?: { name?: string }; incoming_webhook?: { url?: string; channel?: string } };
    if (!j.ok || !j.incoming_webhook?.url) throw new Error(`SLACK_OAUTH:${j.error ?? r.status}`);
    return { url: j.incoming_webhook.url, label: `${j.incoming_webhook.channel ?? ''} · ${j.team?.name ?? 'Slack'}`.slice(0, 40) };
  }
  static slackAuthorizeUrl(ticketId: string): string {
    const q = new URLSearchParams({ client_id: AppConfig.SLACK_CLIENT_ID, scope: 'incoming-webhook', redirect_uri: `${AppConfig.PUBLIC_BASE}/slack/callback`, state: ticketId });
    return `https://slack.com/oauth/v2/authorize?${q}`;
  }
  protected static _insertTicket(accountId: string, kind: 'webpush' | 'telegram' | 'slack'): TicketRow {
    const id = Ids.token(12);
    const now = Date.now();
    db().prepare('INSERT INTO channel_ticket(id, account_id, kind, created_at, expires_at) VALUES (?, ?, ?, ?, ?)').run(id, accountId, kind, now, now + ChannelConfig.TICKET_MINUTES * 60000);
    return this._loadTicket(id)!;
  }
  protected static _loadTicket(id: string): TicketRow | undefined {
    return db().prepare('SELECT * FROM channel_ticket WHERE id = ?').get(id) as TicketRow | undefined;
  }
  protected static _parseSubscription(s: unknown): object | null {
    const o = (s ?? {}) as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } };
    if (typeof o.endpoint !== 'string' || !o.endpoint.startsWith('https://') || o.endpoint.length > 1000) return null;
    if (typeof o.keys?.p256dh !== 'string' || typeof o.keys?.auth !== 'string') return null;
    return { endpoint: o.endpoint, keys: { p256dh: o.keys.p256dh, auth: o.keys.auth } };
  }
  protected static _finish(t: TicketRow, cfg: object, label: string): void {
    const d = db();
    d.transaction(() => {
      if (d.prepare("UPDATE channel_ticket SET status = 'done' WHERE id = ? AND status = 'pending'").run(t.id).changes === 0) return;
      this._insert(t.account_id, t.kind, label, cfg);
    })();
  }
  protected static async _sendMany(rows: ChannelRow[], msg: OutMessage): Promise<DeliveryResult[]> {
    const results = await Promise.allSettled(rows.map((r) => ChannelSenders.send(r.kind, JSON.parse(r.config_json), msg)));
    return results.map((res, i) => {
      const r = rows[i];
      const error = res.status === 'rejected' ? String((res.reason as Error)?.message ?? res.reason).slice(0, 300) : null;
      // 推送订阅失效（410/404）就自动停用，避免每条消息都白发
      const gone = error ? /\b(410|404)\b/.test(error) && r.kind === 'webpush' : false;
      db().prepare('UPDATE channel SET last_ok_at = COALESCE(?, last_ok_at), last_error = ?, enabled = CASE WHEN ? THEN 0 ELSE enabled END WHERE id = ?')
        .run(error ? null : Date.now(), error, gone ? 1 : 0, r.id);
      if (error) Logger.warn('Channel.send', `${r.kind} ${r.id}: ${error}`);
      return { kind: r.kind, ok: !error, error };
    });
  }

  static async ticketView(t: TicketRow): Promise<{ ticket: string; url: string; qrDataUrl: string }> {
    const url = t.kind === 'telegram' ? `https://t.me/${await TelegramBot.username()}?start=${t.id}` : t.kind === 'slack' ? this.slackAuthorizeUrl(t.id) : `${AppConfig.PUBLIC_BASE}/s/${t.id}`;
    return { ticket: t.id, url, qrDataUrl: await QRCode.toDataURL(url, { margin: 1, width: 240 }) };
  }
}
