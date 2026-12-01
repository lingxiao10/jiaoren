import type {
  Envelope, MeView, MessageView, OrderStatus, OrderView, PayChannel, PayItemId, PublicConfigView,
  ReplyPageView, TicketStatusView, TicketView, Answer, ChannelView, SubTicketInfo,
} from '../../../shared/types';

// 唯一的后端调用出口：只做 HTTP 与信封解析，不写业务判断
export class ApiError extends Error {
  constructor(public code: string, public http: number) {
    super(code);
  }
}

async function call<T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      method,
      credentials: 'same-origin',
      headers: body === undefined ? undefined : { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError('NETWORK', 0);
  }
  const env = (await res.json().catch(() => null)) as Envelope<T> | null;
  if (!env) throw new ApiError('INTERNAL', res.status);
  if (!env.ok) throw new ApiError(env.code, res.status);
  return env.data;
}

export const Api = {
  config: () => call<PublicConfigView>('GET', '/api/config'),
  me: () => call<MeView>('GET', '/api/me'),
  emailStart: (email: string, lang: string) => call<{ sent: boolean }>('POST', '/api/auth/email/start', { email, lang }),
  emailVerify: (email: string, code: string) => call<MeView>('POST', '/api/auth/email/verify', { email, code }),
  wechatTicket: () => call<TicketView>('POST', '/api/auth/wechat/ticket', {}),
  pollTicket: (id: string) => call<TicketStatusView>('GET', `/api/auth/wechat/ticket/${encodeURIComponent(id)}`),
  logout: () => call<{ done: boolean }>('POST', '/api/auth/logout', {}),
  applyReferral: (code: string, source: string) => call<{ applied: boolean; me: MeView }>('POST', '/api/me/referral', { code, source }),
  oauthRequest: (id: string) => call<{ clientName: string; redirectHost: string }>('GET', `/api/oauth/request/${encodeURIComponent(id)}`),
  oauthDecide: (id: string, allow: boolean) => call<{ redirect: string }>('POST', '/api/oauth/decide', { id, allow }),
  channels: () => call<ChannelView[]>('GET', '/api/me/channels'),
  addChannel: (kind: string, url: string, label: string) => call<ChannelView>('POST', '/api/me/channels', { kind, url, label }),
  toggleChannel: (id: string, enabled: boolean) => call<ChannelView>('POST', `/api/me/channels/${encodeURIComponent(id)}/enabled`, { enabled }),
  deleteChannel: (id: string) => call<{ done: boolean }>('POST', `/api/me/channels/${encodeURIComponent(id)}/delete`, {}),
  testChannel: (id: string, lang: string) => call<{ ok: boolean; error: string | null }>('POST', `/api/me/channels/${encodeURIComponent(id)}/test`, { lang }),
  channelTicket: (kind: string) => call<TicketView>('POST', '/api/me/channel-tickets', { kind }),
  channelTicketStatus: (id: string) => call<TicketStatusView>('GET', `/api/me/channel-tickets/${encodeURIComponent(id)}`),
  subInfo: (ticket: string) => call<SubTicketInfo>('GET', `/api/sub/${encodeURIComponent(ticket)}`),
  subComplete: (ticket: string, subscription: unknown, label: string) => call<{ done: boolean }>('POST', `/api/sub/${encodeURIComponent(ticket)}`, { subscription, label }),
  rotateKey: () => call<MeView>('POST', '/api/me/rotate-key', {}),
  bindWechat: () => call<TicketView>('POST', '/api/me/bind-wechat', {}),
  pollBind: (id: string) => call<TicketStatusView>('GET', `/api/me/bind-wechat/${encodeURIComponent(id)}`),
  test: (lang: string) => call<MessageView>('POST', '/api/me/test', { lang }),
  messages: (limit: number) => call<MessageView[]>('GET', `/api/me/messages?limit=${limit}`),
  payOrder: (item: PayItemId, channel: PayChannel, idempotencyKey: string) =>
    call<OrderView>('POST', '/api/pay/order', { item, channel, idempotencyKey }),
  orderStatus: (rid: string) => call<{ rid: string; status: OrderStatus }>('GET', `/api/cashier/order-status?rid=${encodeURIComponent(rid)}`),
  reply: (token: string) => call<ReplyPageView>('GET', `/api/reply/${encodeURIComponent(token)}`),
  sendReply: (token: string, text: string, answers: Answer[]) => call<ReplyPageView>('POST', `/api/reply/${encodeURIComponent(token)}`, { text, answers }),
};
