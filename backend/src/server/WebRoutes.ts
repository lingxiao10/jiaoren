import express from 'express';
import QRCode from 'qrcode';
import { HttpJson } from '../helper/HttpJson';
import { followQrUrlOrNull, WechatOfficial } from '../helper/WechatOfficial';
import { WechatPayV2Helper } from '../helper/WechatPayV2Helper';
import { PaypalHelper } from '../helper/PaypalHelper';
import { TelegramBot } from '../helper/TelegramBot';
import { AppConfig, LimitConfig, PriceConfig } from '../config/AppConfig';
import { t } from '../i18n/trans';
import { Auth } from '../logic_realize/Auth';
import { Account } from '../logic_realize/Account';
import { Message } from '../logic_realize/Message';
import { Payment } from '../logic_realize/Payment';
import type { Lang, PublicConfigView, TicketView } from '../../../shared/types';

const COOKIE = 'jr_sid';

// 网页控制台与回复页用的接口：登录态放 HttpOnly Cookie，其余上下文都由请求参数携带
export function webRoutes(app: express.Express): void {
  const session = (req: express.Request) => HttpJson.cookie(req, COOKIE);
  const me = (req: express.Request) => Auth.requireSession(session(req));
  const setSession = (res: express.Response, token: string) =>
    res.setHeader('Set-Cookie', `${COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${LimitConfig.SESSION_DAYS * 86400}`);
  const view = (accountId: string) => Account.view(Account.byId(accountId), Message.countToday(accountId));
  const ticketView = async (id: string): Promise<TicketView> => {
    const url = `${AppConfig.WECHAT_ENTRY_BASE}${AppConfig.WX_PAGE_PREFIX}/t/${id}`;
    return { ticket: id, url, qrDataUrl: await QRCode.toDataURL(url, { margin: 1, width: 240 }) };
  };
  const lang = (v: unknown): Lang => (v === 'en' ? 'en' : 'zh');

  app.get('/api/health', (_req, res) => { res.json({ ok: true, data: { status: 'ok' } }); });

  app.get('/api/config', HttpJson.wrap('web.config', async (): Promise<PublicConfigView> => ({
    telegramBot: TelegramBot.enabled() ? await TelegramBot.username().catch(() => null) : null,
    slackReady: Boolean(AppConfig.SLACK_CLIENT_ID && AppConfig.SLACK_CLIENT_SECRET),
    wechatReady: WechatOfficial.isConfigured() && WechatPayV2Helper.isGzhConfigured(),
    paypalReady: PaypalHelper.isConfigured(),
    officialQrUrl: await followQrUrlOrNull(),
    items: PriceConfig.ITEMS.map((i) => ({ ...i })),
    freeDailyLimit: LimitConfig.FREE_DAILY,
    proDailyLimit: LimitConfig.PRO_DAILY,
  })));

  app.post('/api/auth/email/start', HttpJson.wrap('auth.emailStart', async (req) => {
    await Auth.startEmail(req.body?.email, lang(req.body?.lang), HttpJson.clientIp(req));
    return { sent: true };
  }));
  app.post('/api/auth/email/verify', HttpJson.wrap('auth.emailVerify', (req, res) => {
    const token = Auth.verifyEmail(req.body?.email, req.body?.code);
    setSession(res, token);
    return view(Auth.requireSession(token).id);
  }));
  app.post('/api/auth/wechat/ticket', HttpJson.wrap('auth.wechatTicket', () => ticketView(Auth.createTicket('login', null).id)));
  app.get('/api/auth/wechat/ticket/:id', HttpJson.wrap('auth.wechatPoll', (req, res) => {
    const r = Auth.pollTicket(String(req.params.id));
    if (r.session) setSession(res, r.session);
    return { status: r.status };
  }));
  app.post('/api/auth/logout', HttpJson.wrap('auth.logout', (req, res) => {
    Auth.logout(session(req));
    res.setHeader('Set-Cookie', `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`);
    return { done: true };
  }));

  app.get('/api/me', HttpJson.wrap('me.get', (req) => view(me(req).id)));
  app.post('/api/me/rotate-key', HttpJson.wrap('me.rotateKey', (req) => {
    const a = Account.rotateKey(me(req).id);
    return view(a.id);
  }));
  app.post('/api/me/referral', HttpJson.wrap('me.referral', (req) => {
    const id = me(req).id;
    if (req.body?.source) Account.setSourceOnce(id, String(req.body.source));
    return { applied: Account.applyReferral(id, String(req.body?.code ?? '')), me: view(id) };
  }));
  app.post('/api/me/bind-wechat', HttpJson.wrap('me.bindWechat', (req) => ticketView(Auth.createTicket('bind', me(req).id).id)));
  app.get('/api/me/bind-wechat/:id', HttpJson.wrap('me.bindPoll', (req) => {
    me(req);
    return { status: Auth.pollTicket(String(req.params.id)).status };
  }));
  app.post('/api/me/test', HttpJson.wrap('me.test', (req) => {
    const l = lang(req.body?.lang);
    return Message.create(me(req), { kind: 'notice', title: t(l, 'test.title'), body: t(l, 'test.body'), source: 'dashboard' });
  }));
  app.get('/api/me/messages', HttpJson.wrap('me.messages', (req) => Message.recent(me(req).id, Number(req.query.limit ?? 20))));

  app.post('/api/pay/order', HttpJson.wrap('pay.order', (req) =>
    Payment.createItemOrder(me(req).id, String(req.body?.item ?? ''), String(req.body?.channel ?? ''), String(req.body?.idempotencyKey ?? ''))));
  app.get('/api/cashier/order-status', HttpJson.wrap('pay.status', (req) => Payment.queryOrder(String(req.query.rid ?? ''))));

  app.get('/api/reply/:token', HttpJson.wrap('reply.get', (req) => Message.replyPage(String(req.params.token))));
  app.post('/api/reply/:token', HttpJson.wrap('reply.post', (req) =>
    Message.submitReply(String(req.params.token), req.body?.text, req.body?.answers)));
}
