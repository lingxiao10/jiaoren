import { db } from '../helper/Sqlite';
import { Ids } from '../helper/Ids';
import { Hash } from '../helper/Hash';
import { Mailer } from '../helper/Mailer';
import { Text } from '../helper/Text';
import { LimitConfig } from '../config/AppConfig';
import { t } from '../i18n/trans';
import { AuthStruct, TicketRow } from '../logic_struct/AuthStruct';
import type { Lang } from '../../../shared/types';

export class Auth extends AuthStruct {
  protected static _recentCodes(email: string, withinMs: number): number {
    const r = db().prepare('SELECT COUNT(*) n FROM email_code WHERE email = ? AND created_at > ?').get(email, Date.now() - withinMs) as { n: number };
    return r.n;
  }
  protected static _newCode(email: string): string {
    const code = Ids.digits(6);
    const now = Date.now();
    db().prepare('INSERT INTO email_code(email, code_hash, created_at, expires_at) VALUES (?, ?, ?, ?)')
      .run(email, Hash.sha256(email + ':' + code), now, now + LimitConfig.EMAIL_CODE_MINUTES * 60000);
    return code;
  }
  protected static async _mailCode(email: string, code: string, lang: Lang): Promise<void> {
    const body = t(lang, 'mail.code.body', { code, minutes: LimitConfig.EMAIL_CODE_MINUTES });
    await Mailer.send(email, t(lang, 'mail.code.subject', { code }), `<p>${Text.escape(body)}</p>`, body);
  }
  // 只认最新一条未用、未过期的码；输错累计次数，超限作废
  protected static _consumeCode(email: string, code: string): boolean {
    const d = db();
    return d.transaction(() => {
      const row = d.prepare(
        'SELECT id, code_hash, attempts FROM email_code WHERE email = ? AND used = 0 AND expires_at > ? ORDER BY id DESC LIMIT 1',
      ).get(email, Date.now()) as { id: number; code_hash: string; attempts: number } | undefined;
      if (!row || row.attempts >= LimitConfig.EMAIL_CODE_ATTEMPTS) return false;
      if (!Hash.equal(row.code_hash, Hash.sha256(email + ':' + code))) {
        d.prepare('UPDATE email_code SET attempts = attempts + 1 WHERE id = ?').run(row.id);
        return false;
      }
      d.prepare('UPDATE email_code SET used = 1 WHERE id = ?').run(row.id);
      return true;
    })();
  }
  protected static _newSession(accountId: string): string {
    const token = Ids.token(32);
    const now = Date.now();
    db().prepare('INSERT INTO session(id, account_id, created_at, expires_at) VALUES (?, ?, ?, ?)')
      .run(Hash.sha256(token), accountId, now, now + LimitConfig.SESSION_DAYS * 86400000);
    return token;
  }
  protected static _sessionAccount(token: string): string | null {
    const r = db().prepare('SELECT account_id FROM session WHERE id = ? AND expires_at > ?').get(Hash.sha256(token), Date.now()) as { account_id: string } | undefined;
    return r?.account_id ?? null;
  }
  protected static _deleteSession(token: string): void {
    db().prepare('DELETE FROM session WHERE id = ?').run(Hash.sha256(token));
  }
  protected static _insertTicket(purpose: 'login' | 'bind', accountId: string | null): TicketRow {
    const id = Ids.token(18);
    const now = Date.now();
    db().prepare('INSERT INTO login_ticket(id, purpose, account_id, created_at, expires_at) VALUES (?, ?, ?, ?, ?)')
      .run(id, purpose, accountId, now, now + LimitConfig.TICKET_MINUTES * 60000);
    return this._loadTicket(id)!;
  }
  protected static _loadTicket(id: string): TicketRow | undefined {
    return db().prepare('SELECT * FROM login_ticket WHERE id = ?').get(id) as TicketRow | undefined;
  }
  protected static _consumeTicket(id: string): boolean {
    return db().prepare("UPDATE login_ticket SET status = 'consumed' WHERE id = ? AND status = 'done'").run(id).changes > 0;
  }
  protected static _finishTicket(id: string, accountId: string): void {
    db().prepare("UPDATE login_ticket SET status = 'done', result_account_id = ? WHERE id = ? AND status = 'pending'").run(accountId, id);
  }
}
