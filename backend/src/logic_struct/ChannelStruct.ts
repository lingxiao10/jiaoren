import { AppError } from '../helper/AppError';
import { ChannelConfig } from '../config/AppConfig';
import type { ChannelKind, ChannelView } from '../../../shared/types';

export interface ChannelRow {
  id: string; account_id: string; kind: ChannelKind; label: string; config_json: string;
  enabled: number; last_ok_at: number | null; last_error: string | null; created_at: number;
}
export interface TicketRow { id: string; account_id: string; kind: 'webpush' | 'telegram' | 'slack'; status: 'pending' | 'done'; created_at: number; expires_at: number }
export interface OutMessage { kind: 'notice' | 'question'; title: string; body: string; url: string; replyToken: string; options: string[] }
export interface DeliveryResult { kind: ChannelKind; ok: boolean; error: string | null }

// 多渠道订阅骨架：唯一可写 channel / channel_ticket 的模块。
// 扫码类（手机/浏览器推送、Telegram）走票据绑定；粘贴地址类（Slack、Discord、飞书、钉钉、企业微信、Bark、ntfy、Webhook）直接校验入库。
export class ChannelStruct {
  static list(accountId: string): ChannelView[] {
    return this._listRows(accountId).map((r) => this._view(r));
  }

  static addUrl(accountId: string, kind: string, url: string, label: string): ChannelView {
    const prefixes = ChannelConfig.URL_PREFIX[kind];
    if (!prefixes) throw new AppError('BAD_CHANNEL', 400, `Channel.addUrl: kind=${kind}`);
    const u = String(url ?? '').trim();
    if (!this._urlOk(u, prefixes)) throw new AppError('BAD_CHANNEL_URL', 400, `Channel.addUrl: kind=${kind}`);
    this._assertRoom(accountId);
    return this._view(this._insert(accountId, kind as ChannelKind, String(label ?? '').slice(0, 40), { url: u }));
  }

  static remove(accountId: string, id: string): void {
    if (!this._delete(accountId, String(id ?? ''))) throw new AppError('NOT_FOUND', 404, `Channel.remove: id=${id}`);
  }

  static setEnabled(accountId: string, id: string, enabled: boolean): ChannelView {
    const row = this._setEnabled(accountId, String(id ?? ''), enabled);
    if (!row) throw new AppError('NOT_FOUND', 404, `Channel.setEnabled: id=${id}`);
    return this._view(row);
  }

  static createTicket(accountId: string, kind: string): TicketRow {
    if (kind !== 'webpush' && kind !== 'telegram' && kind !== 'slack') throw new AppError('BAD_CHANNEL', 400, `Channel.createTicket: kind=${kind}`);
    if (kind === 'telegram' && !this._telegramEnabled()) throw new AppError('CHANNEL_UNAVAILABLE', 503, 'Channel.createTicket: telegram');
    if (kind === 'slack' && !this._slackEnabled()) throw new AppError('CHANNEL_UNAVAILABLE', 503, 'Channel.createTicket: slack');
    this._assertRoom(accountId);
    return this._insertTicket(accountId, kind);
  }

  static ticketStatus(accountId: string, id: string): 'pending' | 'done' | 'expired' {
    const t = this._loadTicket(String(id ?? ''));
    if (!t || t.account_id !== accountId) throw new AppError('NOT_FOUND', 404, `Channel.ticketStatus: id=${id}`);
    if (t.status === 'done') return 'done';
    return t.expires_at < Date.now() ? 'expired' : 'pending';
  }

  // 手机/浏览器打开扫码页后提交推送订阅
  static completeWebPush(ticketId: string, subscription: unknown, label: string): void {
    const t = this._livePending(ticketId, 'webpush');
    const sub = this._parseSubscription(subscription);
    if (!sub) throw new AppError('BAD_SUBSCRIPTION', 400, 'Channel.completeWebPush: malformed subscription');
    this._finish(t, { subscription: sub }, String(label ?? '').slice(0, 40));
  }

  // Telegram 里点 /start <票据> 后由收件循环调用
  static completeTelegram(ticketId: string, chatId: number, name: string): boolean {
    const t = this._loadTicket(String(ticketId ?? ''));
    if (!t || t.kind !== 'telegram' || t.status !== 'pending' || t.expires_at < Date.now()) return false;
    this._finish(t, { chatId }, String(name ?? '').slice(0, 40));
    return true;
  }

  // Slack「Add to Slack」授权回来：用授权码换 incoming webhook 地址并入库
  static async completeSlack(ticketId: string, code: string): Promise<void> {
    const t = this._livePending(ticketId, 'slack');
    if (!code) throw new AppError('BAD_PARAM', 400, 'Channel.completeSlack: empty code');
    const hook = await this._slackExchange(code);
    this._finish(t, { url: hook.url }, hook.label);
  }

  static livePendingKind(ticketId: string): 'webpush' {
    this._livePending(ticketId, 'webpush');
    return 'webpush';
  }

  static async deliverAll(accountId: string, msg: OutMessage): Promise<DeliveryResult[]> {
    return this._sendMany(this._listRows(accountId).filter((r) => r.enabled === 1), msg);
  }

  static async test(accountId: string, id: string, msg: OutMessage): Promise<DeliveryResult> {
    const row = this._listRows(accountId).find((r) => r.id === id);
    if (!row) throw new AppError('NOT_FOUND', 404, `Channel.test: id=${id}`);
    return (await this._sendMany([row], msg))[0];
  }

  private static _livePending(ticketId: string, kind: 'webpush' | 'telegram' | 'slack'): TicketRow {
    const t = this._loadTicket(String(ticketId ?? ''));
    if (!t || t.kind !== kind || t.status !== 'pending' || t.expires_at < Date.now()) throw new AppError('TICKET_EXPIRED', 410, `Channel: ticket=${ticketId}`);
    return t;
  }
  private static _assertRoom(accountId: string): void {
    if (this._listRows(accountId).length >= ChannelConfig.MAX_PER_ACCOUNT) throw new AppError('TOO_MANY_CHANNELS', 400, `Channel: account=${accountId}`);
  }

  protected static _view(_r: ChannelRow): ChannelView { throw new Error('Not implemented'); }
  protected static _listRows(_accountId: string): ChannelRow[] { throw new Error('Not implemented'); }
  protected static _urlOk(_u: string, _prefixes: string[]): boolean { throw new Error('Not implemented'); }
  protected static _insert(_a: string, _k: ChannelKind, _label: string, _cfg: object): ChannelRow { throw new Error('Not implemented'); }
  protected static _delete(_a: string, _id: string): boolean { throw new Error('Not implemented'); }
  protected static _setEnabled(_a: string, _id: string, _e: boolean): ChannelRow | undefined { throw new Error('Not implemented'); }
  protected static _telegramEnabled(): boolean { throw new Error('Not implemented'); }
  protected static _slackEnabled(): boolean { throw new Error('Not implemented'); }
  protected static async _slackExchange(_code: string): Promise<{ url: string; label: string }> { throw new Error('Not implemented'); }
  protected static _insertTicket(_a: string, _k: 'webpush' | 'telegram' | 'slack'): TicketRow { throw new Error('Not implemented'); }
  protected static _loadTicket(_id: string): TicketRow | undefined { throw new Error('Not implemented'); }
  protected static _parseSubscription(_s: unknown): object | null { throw new Error('Not implemented'); }
  protected static _finish(_t: TicketRow, _cfg: object, _label: string): void { throw new Error('Not implemented'); }
  protected static async _sendMany(_rows: ChannelRow[], _msg: OutMessage): Promise<DeliveryResult[]> { throw new Error('Not implemented'); }
}
