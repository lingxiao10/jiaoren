import { proxyFetch } from './ProxyFetch';
import { AppConfig } from '../config/AppConfig';

type TgResp<T> = { ok: boolean; result: T; description?: string };
export type TgUpdate = {
  update_id: number;
  message?: { chat: { id: number; username?: string; first_name?: string }; text?: string };
  callback_query?: { id: string; data?: string; message?: { chat: { id: number }; message_id: number } };
};

let username: string | null = null;

// Telegram Bot API 薄封装（只做 HTTP），机器人令牌由环境变量提供；没配就整个渠道不出现
export class TelegramBot {
  static enabled(): boolean {
    return Boolean(AppConfig.TELEGRAM_TOKEN);
  }
  static async call<T>(method: string, body: object, timeoutMs = 15000): Promise<T> {
    const r = await proxyFetch(`https://api.telegram.org/bot${AppConfig.TELEGRAM_TOKEN}/${method}`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), timeoutMs,
    });
    const j = JSON.parse(r.text) as TgResp<T>;
    if (!j.ok) throw new Error(`TELEGRAM:${method}:${j.description ?? r.status}`);
    return j.result;
  }
  static async username(): Promise<string> {
    if (!username) username = (await this.call<{ username: string }>('getMe', {})).username;
    return username;
  }
}
