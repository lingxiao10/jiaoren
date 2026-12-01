// 前后端唯一共享的类型契约；接口变更必须同步 connect.md。
export type Envelope<T> = { ok: true; data: T } | { ok: false; code: string; msg: string };

export type Lang = 'zh' | 'en';
export type Channel = 'wechat' | 'email';
export type MessageKind = 'notice' | 'question';
export type MessageStatus = 'sent' | 'failed' | 'answered';
export type PlanId = 'free' | 'pro';
export type PayItemId = 'pro_month' | 'pro_year';
export type PayChannel = 'wechat_jsapi' | 'paypal';
export type OrderStatus = 'pending' | 'paid' | 'closed';

export interface QuestionItem {
  id: string;
  type: 'single' | 'multiple' | 'text';
  prompt: string;
  options?: string[];
}

export interface Answer {
  id: string;
  selected: string[];
  text: string;
}

export interface ReplyView {
  text: string;
  answers: Answer[];
  createdAt: number;
}

export interface MessageView {
  id: string;
  kind: MessageKind;
  title: string;
  body: string;
  questions: QuestionItem[];
  status: MessageStatus;
  channel: string | null;
  deliveryError: string | null;
  source: string | null;
  createdAt: number;
  replies: ReplyView[];
}

export interface ReplyPageView {
  refCode: string | null;
  kind: MessageKind;
  title: string;
  body: string;
  questions: QuestionItem[];
  source: string | null;
  createdAt: number;
  replies: ReplyView[];
}

export interface MeView {
  id: string;
  email: string | null;
  wechatBound: boolean;
  wechatFollowing: boolean | null;
  apiKey: string;
  plan: PlanId;
  proUntil: number | null;
  usedToday: number;
  dailyLimit: number;
  createdAt: number;
  refCode: string;
  bonusDaily: number;
  referrals: number;
}

export interface PayItemView {
  id: PayItemId;
  days: number;
  cny: number;
  usd: number;
}

export interface OrderView {
  rid: string;
  status: OrderStatus;
  channel: PayChannel;
  entryUrl?: string;
  qrDataUrl?: string;
  paypalApproveUrl?: string;
}

export interface TicketView {
  ticket: string;
  url: string;
  qrDataUrl: string;
}

export interface TicketStatusView {
  status: 'pending' | 'done' | 'expired';
}

export type ChannelKind = 'webpush' | 'telegram' | 'slack' | 'discord' | 'feishu' | 'dingtalk' | 'wecom' | 'bark' | 'ntfy' | 'webhook';

export interface ChannelView {
  id: string;
  kind: ChannelKind;
  label: string;
  enabled: boolean;
  lastOkAt: number | null;
  lastError: string | null;
  createdAt: number;
}

export interface SubTicketInfo {
  kind: 'webpush';
  vapidPublicKey: string;
}

export interface PublicConfigView {
  telegramBot: string | null;
  slackReady: boolean;
  wechatReady: boolean;
  paypalReady: boolean;
  officialQrUrl: string | null;
  /** Empty while all features are free. */
  items: PayItemView[];
  freeDailyLimit: number;
  proDailyLimit: number;
}
