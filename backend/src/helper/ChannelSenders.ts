import { proxyFetch } from './ProxyFetch';
import { WebPushHelper } from './WebPushHelper';
import { TelegramBot } from './TelegramBot';
import { Text } from './Text';
import { ChannelConfig } from '../config/AppConfig';
import type webpush from 'web-push';

export interface SendInput { kind: 'notice' | 'question'; title: string; body: string; url: string; replyToken: string; options: string[] }

// 各渠道的投递细节（只管协议和格式，不含业务判断）。失败一律抛错，由调用方记录
export class ChannelSenders {
  static text(m: SendInput, withUrl = true): string {
    const head = (m.kind === 'question' ? '❓ ' : '🔔 ') + m.title;
    const body = m.body ? '\n' + Text.cut(m.body, ChannelConfig.BODY_CHARS) : '';
    const opts = m.options.length ? '\n' + m.options.map((o, i) => `${i + 1}. ${o}`).join('\n') : '';
    return head + body + opts + (withUrl ? `\n${m.kind === 'question' ? '回复 / Reply' : '查看 / Open'}: ${m.url}` : '');
  }

  private static async post(url: string, payload: object, okCheck?: (t: string) => boolean): Promise<void> {
    const r = await proxyFetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload) });
    if (r.status >= 300 || (okCheck && !okCheck(r.text))) throw new Error(`HTTP ${r.status} ${r.text.slice(0, 120)}`);
  }

  static async send(kind: string, cfg: Record<string, unknown>, m: SendInput): Promise<void> {
    const url = String(cfg.url ?? '');
    if (kind === 'slack') return this.post(url, { text: `*${m.title}*\n${this.text(m).split('\n').slice(1).join('\n')}` });
    if (kind === 'discord') return this.post(url, { content: Text.cut(this.text(m), 1900) });
    if (kind === 'feishu') return this.post(url, { msg_type: 'text', content: { text: this.text(m) } }, (t) => !/"code":\s*[1-9]/.test(t));
    if (kind === 'dingtalk') return this.post(url, { msgtype: 'text', text: { content: '通知助手 ' + this.text(m) } }, (t) => /"errcode":\s*0/.test(t));
    if (kind === 'wecom') return this.post(url, { msgtype: 'text', text: { content: this.text(m) } }, (t) => /"errcode":\s*0/.test(t));
    if (kind === 'bark') return this.post(url.replace(/\/+$/, ''), { title: m.title, body: Text.cut(m.body || m.title, 300), url: m.url, group: 'TaskPing' });
    if (kind === 'webhook') return this.post(url, { event: 'jiaoren.message', kind: m.kind, title: m.title, body: m.body, options: m.options, url: m.url });
    if (kind === 'ntfy') {
      // ntfy 的 JSON 发布接口：标题可以是中文（请求头里不行）
      const u = new URL(url);
      return this.post(u.origin, { topic: u.pathname.replace(/^\/+/, ''), title: m.title, message: this.text(m, false), click: m.url, tags: ['bell'] });
    }
    if (kind === 'webpush') return WebPushHelper.send(cfg.subscription as webpush.PushSubscription, { title: m.title, body: Text.cut(m.body || '', 200), url: m.url });
    if (kind === 'telegram') {
      // 选择题直接在 Telegram 里点按钮作答；回复页链接作为兜底
      const rows = m.options.slice(0, 8).map((o, i) => [{ text: o, callback_data: `a:${m.replyToken}:${i}` }]);
      await TelegramBot.call('sendMessage', {
        chat_id: cfg.chatId, text: this.text(m, false), disable_web_page_preview: true,
        reply_markup: { inline_keyboard: [...rows, [{ text: m.kind === 'question' ? '✍️ 回复 / Reply' : '🔗 打开 / Open', url: m.url }]] },
      });
      return;
    }
    throw new Error(`unknown channel kind ${kind}`);
  }
}
