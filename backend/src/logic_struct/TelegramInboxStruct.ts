import { Channel } from '../logic_realize/Channel';
import { Message } from '../logic_realize/Message';
import type { TgUpdate } from '../helper/TelegramBot';

// Telegram 收件骨架：/start <票据> 绑定；点选项按钮 a:<回复令牌>:<序号> 直接作答
export class TelegramInboxStruct {
  static handle(u: TgUpdate): Promise<void> {
    if (u.message?.text?.startsWith('/start')) return this._onStart(u.message.chat.id, u.message.text.slice(6).trim(), u.message.chat.username ?? u.message.chat.first_name ?? '');
    if (u.callback_query?.data?.startsWith('a:')) return this._onAnswer(u.callback_query);
    return Promise.resolve();
  }

  protected static async _onStart(chatId: number, ticket: string, name: string): Promise<void> {
    const ok = ticket ? Channel.completeTelegram(ticket, chatId, name) : false;
    await this._say(chatId, ok ? 'bound' : 'unbound');
  }

  protected static async _onAnswer(q: NonNullable<TgUpdate['callback_query']>): Promise<void> {
    const [, token, idx] = String(q.data).split(':');
    const page = Message.replyPage(token);
    const choice = page.questions[0]?.options?.[Number(idx)];
    if (choice) Message.submitReply(token, '', [{ id: page.questions[0].id, selected: [choice], text: '' }]);
    await this._ack(q, choice ?? '');
  }

  protected static async _say(_chatId: number, _what: 'bound' | 'unbound'): Promise<void> { throw new Error('Not implemented'); }
  protected static async _ack(_q: NonNullable<TgUpdate['callback_query']>, _choice: string): Promise<void> { throw new Error('Not implemented'); }
}
