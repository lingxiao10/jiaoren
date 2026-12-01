import { AppError } from '../helper/AppError';
import { Text } from '../helper/Text';
import { RateLimit } from '../helper/RateLimit';
import { LimitConfig } from '../config/AppConfig';
import { Account } from '../logic_realize/Account';
import type { AccountRow } from './AccountStruct';
import type { Lang } from '../../../shared/types';

export interface TicketRow {
  id: string;
  purpose: 'login' | 'bind';
  account_id: string | null;
  status: 'pending' | 'done' | 'consumed';
  result_account_id: string | null;
  created_at: number;
  expires_at: number;
}

// 登录与绑定骨架：唯一可写 session / login_ticket / email_code 的模块
export class AuthStruct {
  static async startEmail(email: string, lang: Lang, ip = ''): Promise<void> {
    if (!RateLimit.allow('email-code:' + ip, LimitConfig.EMAIL_CODE_PER_IP_HOUR, 3600000)) throw new AppError('TOO_MANY', 429, `Auth.startEmail: ip=${ip}`);
    const e = String(email ?? '').trim().toLowerCase();
    if (!Text.isEmail(e)) throw new AppError('BAD_EMAIL', 400, `Auth.startEmail: email=${email}`);
    if (this._recentCodes(e, 3600000) >= LimitConfig.EMAIL_CODE_PER_HOUR) throw new AppError('TOO_MANY', 429, `Auth.startEmail: email=${e}`);
    const code = this._newCode(e);
    await this._mailCode(e, code, lang);
  }

  static verifyEmail(email: string, code: string): string {
    const e = String(email ?? '').trim().toLowerCase();
    if (!Text.isEmail(e)) throw new AppError('BAD_EMAIL', 400, `Auth.verifyEmail: email=${email}`);
    if (!Text.isCode6(String(code ?? ''))) throw new AppError('BAD_CODE', 400, 'Auth.verifyEmail: malformed code');
    if (!this._consumeCode(e, String(code))) throw new AppError('BAD_CODE', 400, `Auth.verifyEmail: email=${e}`);
    return this._newSession(Account.findOrCreateByEmail(e).id);
  }

  static createTicket(purpose: 'login' | 'bind', accountId: string | null): TicketRow {
    if (purpose !== 'login' && purpose !== 'bind') throw new AppError('BAD_PARAM', 400, `Auth.createTicket: purpose=${purpose}`);
    if (purpose === 'bind' && !accountId) throw new AppError('AUTH_REQUIRED', 401, 'Auth.createTicket: bind needs account');
    return this._insertTicket(purpose, accountId);
  }

  // 电脑端轮询：登录票据完成后只发一次会话（consumed 之后再查返回 expired）
  static pollTicket(id: string): { status: 'pending' | 'done' | 'expired'; session: string | null } {
    const row = this._loadTicket(id);
    if (!row || row.expires_at < Date.now() || row.status === 'consumed') return { status: 'expired', session: null };
    if (row.status === 'pending') return { status: 'pending', session: null };
    if (row.purpose === 'bind') return { status: 'done', session: null };
    if (!this._consumeTicket(row.id)) return { status: 'expired', session: null };
    return { status: 'done', session: this._newSession(row.result_account_id!) };
  }

  // 手机微信里完成授权：登录票据→按 openid 找/建账号；绑定票据→把 openid 绑到发起绑定的账号
  static completeTicket(id: string, openid: string, following: boolean): { purpose: 'login' | 'bind'; account: AccountRow } {
    const row = this._loadTicket(id);
    if (!row || row.expires_at < Date.now() || row.status !== 'pending') throw new AppError('TICKET_EXPIRED', 410, `Auth.completeTicket: id=${id}`);
    const account = row.purpose === 'bind'
      ? Account.bindOpenid(row.account_id!, openid, following)
      : Account.findOrCreateByOpenid(openid, following);
    this._finishTicket(row.id, account.id);
    return { purpose: row.purpose, account };
  }

  static accountOfSession(token: string | undefined): AccountRow | null {
    if (!token) return null;
    const accountId = this._sessionAccount(token);
    return accountId ? Account.byId(accountId) : null;
  }

  static requireSession(token: string | undefined): AccountRow {
    const row = this.accountOfSession(token);
    if (!row) throw new AppError('AUTH_REQUIRED', 401, 'Auth.requireSession');
    return row;
  }

  static logout(token: string | undefined): void {
    if (token) this._deleteSession(token);
  }

  protected static _recentCodes(_email: string, _withinMs: number): number { throw new Error('Not implemented'); }
  protected static _newCode(_email: string): string { throw new Error('Not implemented'); }
  protected static async _mailCode(_email: string, _code: string, _lang: Lang): Promise<void> { throw new Error('Not implemented'); }
  protected static _consumeCode(_email: string, _code: string): boolean { throw new Error('Not implemented'); }
  protected static _newSession(_accountId: string): string { throw new Error('Not implemented'); }
  protected static _sessionAccount(_token: string): string | null { throw new Error('Not implemented'); }
  protected static _deleteSession(_token: string): void { throw new Error('Not implemented'); }
  protected static _insertTicket(_purpose: 'login' | 'bind', _accountId: string | null): TicketRow { throw new Error('Not implemented'); }
  protected static _loadTicket(_id: string): TicketRow | undefined { throw new Error('Not implemented'); }
  protected static _consumeTicket(_id: string): boolean { throw new Error('Not implemented'); }
  protected static _finishTicket(_id: string, _accountId: string): void { throw new Error('Not implemented'); }
}
