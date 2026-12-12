import { db } from '../helper/Sqlite';
import { Ids } from '../helper/Ids';
import { Text } from '../helper/Text';
import { Logger } from '../helper/Logger';
import { AppError } from '../helper/AppError';
import { Mailer } from '../helper/Mailer';
import { WechatOfficial } from '../helper/WechatOfficial';
import { AppConfig, LimitConfig } from '../config/AppConfig';
import { t } from '../i18n/trans';
import { Account } from './Account';
import { Channel } from './Channel';
import { MessageStruct, MessageRow } from '../logic_struct/MessageStruct';
import type { AccountRow } from '../logic_struct/AccountStruct';
import type { Answer, Lang, MessageKind, MessageView, QuestionItem, ReplyPageView, ReplyView } from '../../../shared/types';

type ReplyRow = { text: string; answers_json: string; created_at: number };

export class Message extends MessageStruct {
  static usageStats(d: import('../helper/Sqlite').DB, since: number, until: number, excluded: string[]) {
    return d.prepare(`WITH activity AS (SELECT account_id uid, created_at, source FROM message
        WHERE created_at >= ? AND created_at < ? AND status IN ('sent','answered') AND account_id NOT IN (SELECT value FROM json_each(?)))
      SELECT count(*) actions, count(DISTINCT uid) active,
        (SELECT count(*) FROM (SELECT uid FROM activity WHERE uid IS NOT NULL GROUP BY uid
          HAVING count(DISTINCT date(created_at/1000,'unixepoch','+8 hours')) > 1)) returningUsers,
        count(CASE WHEN source='mcp' OR source LIKE 'mcp %' THEN 1 END) calls
      FROM activity`).get(since, until, JSON.stringify(excluded));
  }

  // 两种写法都收：options（单选题的简写）或完整 questions 数组；全部清洗成 QuestionItem[]
  protected static _normalizeQuestions(questions: unknown, options: unknown): QuestionItem[] {
    const list: unknown[] = Array.isArray(questions) ? questions : [];
    if (list.length === 0 && Array.isArray(options) && options.length > 0) {
      list.push({ id: 'choice', type: 'single', prompt: '', options });
    }
    if (list.length > LimitConfig.QUESTIONS_MAX) throw new AppError('BAD_QUESTIONS', 400, `Message: questions=${list.length}`);
    const seen = new Set<string>();
    return list.map((raw, i) => {
      const q = (raw ?? {}) as Record<string, unknown>;
      const type = q.type === 'multiple' || q.type === 'text' ? q.type : 'single';
      const id = String(q.id ?? `q${i + 1}`).slice(0, 40) || `q${i + 1}`;
      if (seen.has(id)) throw new AppError('BAD_QUESTIONS', 400, `Message: duplicate question id=${id}`);
      seen.add(id);
      const prompt = String(q.prompt ?? '').slice(0, 300);
      if (type === 'text') return { id, type, prompt };
      const opts = (Array.isArray(q.options) ? q.options : []).map((o) => String(o).trim().slice(0, LimitConfig.OPTION_MAX)).filter(Boolean);
      const uniq = [...new Set(opts)];
      if (uniq.length < 1 || uniq.length > LimitConfig.OPTIONS_MAX) throw new AppError('BAD_QUESTIONS', 400, `Message: question ${id} options=${uniq.length}`);
      return { id, type, prompt, options: uniq };
    });
  }

  // 选择题的答案必须是给定选项之一；额外写的字进 text（相当于「自定义」）
  protected static _normalizeAnswers(row: MessageRow, answers: unknown): Answer[] {
    const qs = JSON.parse(row.questions_json) as QuestionItem[];
    const given = new Map<string, Record<string, unknown>>();
    for (const a of Array.isArray(answers) ? answers : []) {
      const r = (a ?? {}) as Record<string, unknown>;
      given.set(String(r.id ?? ''), r);
    }
    const out: Answer[] = [];
    for (const q of qs) {
      const a = given.get(q.id);
      if (!a) continue;
      const selected = (Array.isArray(a.selected) ? a.selected : []).map(String).filter((s) => q.options?.includes(s));
      const text = String(a.text ?? '').trim().slice(0, LimitConfig.REPLY_TEXT_MAX);
      const picked = q.type === 'single' ? selected.slice(0, 1) : q.type === 'text' ? [] : selected;
      if (picked.length || text) out.push({ id: q.id, selected: picked, text });
    }
    return out;
  }

  protected static _insert(accountId: string, kind: MessageKind, title: string, body: string, q: QuestionItem[], source: string | null): MessageRow {
    const id = Ids.id('m');
    db().prepare(
      `INSERT INTO message(id, account_id, kind, title, body, questions_json, reply_token, status, source, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'sent', ?, ?)`,
    ).run(id, accountId, kind, title, body, JSON.stringify(q), Ids.token(18), source ? source.slice(0, 80) : null, Date.now());
    return this._loadOwned(accountId, id)!;
  }

  // 投递：已绑定的微信 + 用户添加的全部渠道（并行）；一个都没成功时再发邮件兜底
  protected static async _deliver(row: MessageRow, account: AccountRow): Promise<void> {
    const url = `${AppConfig.PUBLIC_BASE}/r/${row.reply_token}`;
    const lang = (account.lang === 'en' ? 'en' : 'zh') as Lang;
    const questions = JSON.parse(row.questions_json) as QuestionItem[];
    const options = questions.length === 1 && questions[0].type === 'single' ? questions[0].options ?? [] : [];
    const errors: string[] = [];
    const ok: string[] = [];
    const wechat = async () => {
      if (!account.wechat_openid || !WechatOfficial.isConfigured()) return;
      try {
        await WechatOfficial.sendTemplate(account.wechat_openid, row.title, t(lang, row.kind === 'question' ? 'wx.status.question' : 'wx.status.notice'), url);
        ok.push('wechat');
        if (account.wechat_following !== 1) Account.setFollowing(account.id, true);
      } catch (e) {
        const msg = (e as Error).message;
        errors.push('wechat: ' + msg);
        if (msg.includes(':43004:')) Account.setFollowing(account.id, false);
      }
    };
    const [, results] = await Promise.all([wechat(), Channel.deliverAll(account.id, { kind: row.kind, title: row.title, body: row.body, url, replyToken: row.reply_token, options })]);
    for (const r of results) (r.ok ? ok : errors).push(r.ok ? r.kind : `${r.kind}: ${r.error}`);
    if (ok.length === 0 && account.email && Mailer.isConfigured()) {
      try {
        await Mailer.send(account.email, t(lang, row.kind === 'question' ? 'mail.msg.subject.question' : 'mail.msg.subject.notice', { title: row.title }),
          this._mailHtml(row, url, lang), `${row.title}\n\n${row.body}\n\n${url}`);
        ok.push('email');
      } catch (e) {
        errors.push('email: ' + (e as Error).message);
      }
    }
    this._markDelivery(row.id, ok.length ? ok.join(',') : null, errors.length ? errors.join('; ') : ok.length ? null : 'NO_CHANNEL');
  }

  private static _mailHtml(row: MessageRow, url: string, lang: Lang): string {
    const body = Text.escape(row.body).replace(/\n/g, '<br>');
    return `<h2>${Text.escape(row.title)}</h2><p>${body}</p>` +
      `<p><a href="${url}">${Text.escape(t(lang, 'mail.msg.open'))}</a></p><p><small>${Text.escape(t(lang, 'mail.msg.footer'))} ${AppConfig.PUBLIC_BASE}</small></p>`;
  }

  private static _markDelivery(id: string, channel: string | null, error: string | null): void {
    db().prepare("UPDATE message SET channel = ?, delivery_error = ?, status = CASE WHEN ? IS NULL THEN 'failed' ELSE status END WHERE id = ?")
      .run(channel, error ? error.slice(0, 500) : null, channel, id);
  }

  protected static _loadOwned(accountId: string, id: string): MessageRow | undefined {
    return db().prepare('SELECT * FROM message WHERE id = ? AND account_id = ?').get(id, accountId) as MessageRow | undefined;
  }
  protected static _loadByToken(token: string): MessageRow | undefined {
    if (!token) return undefined;
    return db().prepare('SELECT * FROM message WHERE reply_token = ?').get(token) as MessageRow | undefined;
  }

  private static _replies(messageId: string): ReplyView[] {
    const rows = db().prepare('SELECT text, answers_json, created_at FROM reply WHERE message_id = ? ORDER BY created_at').all(messageId) as ReplyRow[];
    return rows.map((r) => ({ text: r.text, answers: JSON.parse(r.answers_json) as Answer[], createdAt: r.created_at }));
  }

  protected static _view(row: MessageRow): MessageView {
    return {
      id: row.id, kind: row.kind, title: row.title, body: row.body,
      questions: JSON.parse(row.questions_json) as QuestionItem[],
      status: row.status, channel: row.channel, deliveryError: row.delivery_error, source: row.source,
      createdAt: row.created_at, replies: this._replies(row.id),
    };
  }
  protected static _pageView(row: MessageRow): ReplyPageView {
    return {
      refCode: Account.refCodeOf(row.account_id),
      kind: row.kind, title: row.title, body: row.body,
      questions: JSON.parse(row.questions_json) as QuestionItem[],
      source: row.source, createdAt: row.created_at, replies: this._replies(row.id),
    };
  }
  protected static _recentViews(accountId: string, limit: number): MessageView[] {
    const rows = db().prepare('SELECT * FROM message WHERE account_id = ? ORDER BY created_at DESC LIMIT ?').all(accountId, limit) as MessageRow[];
    return rows.map((r) => this._view(r));
  }
  protected static _countSince(accountId: string, since: number): number {
    const r = db().prepare("SELECT COUNT(*) n FROM message WHERE account_id = ? AND created_at >= ? AND status != 'failed'").get(accountId, since) as { n: number };
    return r.n;
  }
  // 额度按北京时间自然日重置
  protected static _todayStart(): number {
    const offset = 8 * 3600000;
    return Math.floor((Date.now() + offset) / 86400000) * 86400000 - offset;
  }
  protected static _insertReply(messageId: string, text: string, answers: Answer[]): void {
    const d = db();
    d.transaction(() => {
      d.prepare('INSERT INTO reply(id, message_id, text, answers_json, created_at) VALUES (?, ?, ?, ?, ?)')
        .run(Ids.id('r'), messageId, text, JSON.stringify(answers), Date.now());
      d.prepare("UPDATE message SET status = 'answered', answered_at = COALESCE(answered_at, ?) WHERE id = ?").run(Date.now(), messageId);
    })();
  }
}
