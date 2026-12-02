import express from 'express';
import { HttpJson } from '../helper/HttpJson';
import { WebPushHelper } from '../helper/WebPushHelper';
import { AppConfig } from '../config/AppConfig';
import { Auth } from '../logic_realize/Auth';
import { Channel } from '../logic_realize/Channel';
import { t, langOf } from '../i18n/trans';
import { Html } from '../helper/Html';
import { Logger } from '../helper/Logger';
import type { SubTicketInfo } from '../../../shared/types';

// 多渠道订阅接口：控制台增删测；扫码页（/s/<票据>）提交手机/浏览器推送订阅
export function channelRoutes(app: express.Express): void {
  const me = (req: express.Request) => Auth.requireSession(HttpJson.cookie(req, 'jr_sid'));
  app.get('/api/me/channels', HttpJson.wrap('channel.list', (req) => Channel.list(me(req).id)));
  app.post('/api/me/channels', HttpJson.wrap('channel.add', (req) =>
    Channel.addUrl(me(req).id, String(req.body?.kind ?? ''), String(req.body?.url ?? ''), String(req.body?.label ?? ''))));
  app.post('/api/me/channels/:id/enabled', HttpJson.wrap('channel.toggle', (req) => Channel.setEnabled(me(req).id, String(req.params.id), req.body?.enabled === true)));
  app.post('/api/me/channels/:id/delete', HttpJson.wrap('channel.delete', (req) => { Channel.remove(me(req).id, String(req.params.id)); return { done: true }; }));
  app.post('/api/me/channels/:id/test', HttpJson.wrap('channel.test', (req) => {
    const lang = req.body?.lang === 'en' ? 'en' : 'zh';
    return Channel.test(me(req).id, String(req.params.id), { kind: 'notice', title: t(lang, 'test.title'), body: t(lang, 'test.body'), url: `${AppConfig.PUBLIC_BASE}/app`, replyToken: '', options: [] });
  }));
  app.post('/api/me/channel-tickets', HttpJson.wrap('channel.ticket', async (req) => Channel.ticketView(Channel.createTicket(me(req).id, String(req.body?.kind ?? '')))));
  app.get('/api/me/channel-tickets/:id', HttpJson.wrap('channel.ticketStatus', (req) => ({ status: Channel.ticketStatus(me(req).id, String(req.params.id)) })));
  // iPhone 要先「添加到主屏幕」才能收推送；按票据生成清单，让主屏幕图标直接打开这张订阅页
  // Slack 授权回跳：换到频道 webhook 后提示用户回到控制台（控制台在轮询票据状态）
  app.get('/slack/callback', async (req, res) => {
    const lang = langOf(req.headers['accept-language']);
    try {
      if (req.query.error) throw new Error(String(req.query.error));
      await Channel.completeSlack(String(req.query.state ?? ''), String(req.query.code ?? ''));
      res.type('html').send(Html.page(lang, 'Slack', Html.p(lang === 'en' ? 'Slack added. You can close this tab and go back to TaskPing.' : 'Slack 已添加，可以关闭这个页面回到通知助手控制台。')));
    } catch (e) {
      Logger.warn('slack.callback', (e as Error).message);
      res.status(400).type('html').send(Html.page(lang, 'Slack', Html.p((lang === 'en' ? 'Could not add Slack: ' : '添加 Slack 失败：') + (e as Error).message)));
    }
  });
  app.get('/api/sub/:ticket/manifest', (req, res) => {
    res.type('application/manifest+json').json({
      name: '通知助手 TaskPing', short_name: '通知助手', start_url: `/s/${encodeURIComponent(String(req.params.ticket))}`, display: 'standalone',
      background_color: '#f4ecd8', theme_color: '#b4451f',
      icons: [{ src: '/icon-192.png', sizes: '192x192', type: 'image/png' }, { src: '/icon-512.png', sizes: '512x512', type: 'image/png' }],
    });
  });
  app.get('/api/sub/:ticket', HttpJson.wrap('sub.info', (req): SubTicketInfo => ({ kind: Channel.livePendingKind(String(req.params.ticket)), vapidPublicKey: WebPushHelper.keys().publicKey })));
  app.post('/api/sub/:ticket', HttpJson.wrap('sub.complete', (req) => {
    Channel.completeWebPush(String(req.params.ticket), req.body?.subscription, String(req.body?.label ?? ''));
    return { done: true };
  }));
}
