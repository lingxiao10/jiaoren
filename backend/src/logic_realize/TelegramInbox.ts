import { TelegramBot, TgUpdate } from '../helper/TelegramBot';
import { Logger } from '../helper/Logger';
import { TelegramInboxStruct } from '../logic_struct/TelegramInboxStruct';

const TEXT = {
  bound: '✅ 已绑定通知助手 TaskPing：你的 AI 发来的通知和提问会出现在这里。\n✅ Linked to TaskPing: your agent\'s notices and questions will arrive here.',
  unbound: '这个链接已失效，请回到 jiaoren.xfeixie.com 控制台重新扫码。\nThis link has expired. Scan again from the TaskPing dashboard.',
};

export class TelegramInbox extends TelegramInboxStruct {
  protected static async _say(chatId: number, what: 'bound' | 'unbound'): Promise<void> {
    await TelegramBot.call('sendMessage', { chat_id: chatId, text: TEXT[what] });
  }
  protected static async _ack(q: NonNullable<TgUpdate['callback_query']>, choice: string): Promise<void> {
    await TelegramBot.call('answerCallbackQuery', { callback_query_id: q.id, text: choice ? `✓ ${choice}` : '已失效 / expired' });
    if (choice && q.message) {
      await TelegramBot.call('editMessageReplyMarkup', { chat_id: q.message.chat.id, message_id: q.message.message_id, reply_markup: { inline_keyboard: [[{ text: `✓ ${choice}`, callback_data: 'noop' }]] } }).catch(() => undefined);
    }
  }

  // 长轮询收件（不需要公网回调地址）；出错退避后继续
  static start(): void {
    if (!TelegramBot.enabled()) return;
    let offset = 0;
    const loop = async (): Promise<void> => {
      for (;;) {
        try {
          const ups = await TelegramBot.call<TgUpdate[]>('getUpdates', { offset, timeout: 25, allowed_updates: ['message', 'callback_query'] }, 35000);
          for (const u of ups) {
            offset = u.update_id + 1;
            await this.handle(u).catch((e) => Logger.warn('TelegramInbox', (e as Error).message));
          }
        } catch (e) {
          Logger.warn('TelegramInbox', (e as Error).message);
          await new Promise((r) => setTimeout(r, 5000));
        }
      }
    };
    void loop();
    Logger.info('TelegramInbox', 'polling started');
  }
}
