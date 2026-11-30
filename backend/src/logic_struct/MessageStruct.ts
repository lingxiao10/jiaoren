import { AppError } from '../helper/AppError';
import { Waiter } from '../helper/Waiter';
import { LimitConfig } from '../config/AppConfig';
import { Account } from '../logic_realize/Account';
import type { AccountRow } from './AccountStruct';
import type { Answer, MessageKind, MessageView, QuestionItem, ReplyPageView } from '../../../shared/types';

export interface MessageRow {
  id: string;
  account_id: string;
  kind: MessageKind;
  title: string;
  body: string;
  questions_json: string;
  reply_token: string;
  status: 'sent' | 'failed' | 'answered';
  channel: 'wechat' | 'email' | null;
  delivery_error: string | null;
  source: string | null;
  created_at: number;
  answered_at: number | null;
}

export interface CreateInput {
  kind: MessageKind;
  title: unknown;
  body?: unknown;
  options?: unknown;
  questions?: unknown;
  source?: string | null;
}

// 消息模块骨架：唯一可写 message / reply 表的模块。AI 发通知、发提问、等回复；人在回复页作答
export class MessageStruct {
  static async create(account: AccountRow, input: CreateInput): Promise<MessageView> {
    if (input.kind !== 'notice' && input.kind !== 'question') throw new AppError('BAD_PARAM', 400, `Message.create: kind=${String(input.kind)}`);
    const title = String(input.title ?? '').trim();
    const body = String(input.body ?? '');
    if (!title || title.length > LimitConfig.TITLE_MAX) throw new AppError('BAD_TITLE', 400, `Message.create: title length=${title.length}`);
    if (body.length > LimitConfig.BODY_MAX) throw new AppError('BAD_BODY', 400, `Message.create: body length=${body.length}`);
    const questions = this._normalizeQuestions(input.questions, input.options);
    const used = this.countToday(account.id);
    if (used >= Account.planOf(account).dailyLimit) throw new AppError('QUOTA_EXCEEDED', 429, `Message.create: account=${account.id} used=${used}`);
    const row = this._insert(account.id, input.kind, title, body, questions, input.source ?? null);
    await this._deliver(row, account);
    return this._view(this._loadOwned(account.id, row.id)!);
  }

  // 取一条消息；还没人回复且 waitMs>0 时长等（被回复唤醒或超时），连接断开立刻返回
  static async get(accountId: string, id: string, waitMs: number, signal?: AbortSignal): Promise<MessageView> {
    if (!id) throw new AppError('BAD_PARAM', 400, 'Message.get: empty id');
    const row = this._loadOwned(accountId, id);
    if (!row) throw new AppError('NOT_FOUND', 404, `Message.get: id=${id}`);
    if (row.status === 'answered' || !(waitMs > 0)) return this._view(row);
    await Waiter.wait('msg:' + row.id, waitMs, signal);
    return this._view(this._loadOwned(accountId, id)!);
  }

  static recent(accountId: string, limit: number): MessageView[] {
    const n = Math.min(Math.max(Number(limit) || 20, 1), 100);
    return this._recentViews(accountId, n);
  }

  static countToday(accountId: string): number {
    return this._countSince(accountId, this._todayStart());
  }

  static replyPage(token: string): ReplyPageView {
    const row = this._loadByToken(String(token ?? ''));
    if (!row) throw new AppError('NOT_FOUND', 404, 'Message.replyPage: unknown token');
    return this._pageView(row);
  }

  static submitReply(token: string, text: unknown, answers: unknown): ReplyPageView {
    const row = this._loadByToken(String(token ?? ''));
    if (!row) throw new AppError('NOT_FOUND', 404, 'Message.submitReply: unknown token');
    const s = String(text ?? '').trim();
    if (s.length > LimitConfig.REPLY_TEXT_MAX) throw new AppError('BAD_REPLY', 400, `Message.submitReply: text length=${s.length}`);
    const normalized = this._normalizeAnswers(row, answers);
    if (!s && normalized.length === 0) throw new AppError('EMPTY_REPLY', 400, 'Message.submitReply: nothing to submit');
    this._insertReply(row.id, s, normalized);
    Waiter.wake('msg:' + row.id);
    return this._pageView(this._loadByToken(row.reply_token)!);
  }

  protected static _normalizeQuestions(_questions: unknown, _options: unknown): QuestionItem[] { throw new Error('Not implemented'); }
  protected static _normalizeAnswers(_row: MessageRow, _answers: unknown): Answer[] { throw new Error('Not implemented'); }
  protected static _insert(_accountId: string, _kind: MessageKind, _title: string, _body: string, _q: QuestionItem[], _source: string | null): MessageRow { throw new Error('Not implemented'); }
  protected static async _deliver(_row: MessageRow, _account: AccountRow): Promise<void> { throw new Error('Not implemented'); }
  protected static _loadOwned(_accountId: string, _id: string): MessageRow | undefined { throw new Error('Not implemented'); }
  protected static _loadByToken(_token: string): MessageRow | undefined { throw new Error('Not implemented'); }
  protected static _view(_row: MessageRow): MessageView { throw new Error('Not implemented'); }
  protected static _pageView(_row: MessageRow): ReplyPageView { throw new Error('Not implemented'); }
  protected static _recentViews(_accountId: string, _limit: number): MessageView[] { throw new Error('Not implemented'); }
  protected static _countSince(_accountId: string, _since: number): number { throw new Error('Not implemented'); }
  protected static _todayStart(): number { throw new Error('Not implemented'); }
  protected static _insertReply(_messageId: string, _text: string, _answers: Answer[]): void { throw new Error('Not implemented'); }
}
