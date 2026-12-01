import { Credentials } from './Credentials';
import { WechatTemplateConfig } from '../config/AppConfig';

type WxResp = { errcode?: number; errmsg?: string; [k: string]: unknown };
let qrCache: { url: string; at: number } | null = null;

// 公众号接口：stable_token（与通知中心、飞写并存不会互相顶掉）、模板消息、关注状态、关注二维码
export class WechatOfficial {
  static config() {
    return {
      appid: Credentials.env('JIAOREN_WECHAT_MP_APPID', 'wechatOfficial', 'ReminderConfig.appId'),
      secret: Credentials.env('JIAOREN_WECHAT_MP_SECRET', 'wechatOfficial', 'ReminderConfig.appSecret'),
      template: Credentials.env('JIAOREN_WECHAT_MP_TEMPLATE_ID', 'wechatOfficial', 'ReminderConfig.templateId'),
    };
  }

  static isConfigured(): boolean {
    const c = this.config();
    return Boolean(c.appid && c.secret && c.template);
  }

  private static async call(path: string, body?: object): Promise<WxResp> {
    const res = await fetch('https://api.weixin.qq.com/cgi-bin/' + path, {
      method: body ? 'POST' : 'GET',
      body: body ? JSON.stringify(body) : undefined,
      headers: body ? { 'content-type': 'application/json' } : undefined,
      signal: AbortSignal.timeout(10000),
    });
    const data = (await res.json()) as WxResp;
    if (!res.ok || data.errcode) throw new Error(`WECHAT_API:${data.errcode ?? res.status}:${data.errmsg ?? ''}`);
    return data;
  }

  static async token(): Promise<string> {
    const { appid, secret } = this.config();
    const data = await this.call('stable_token', { grant_type: 'client_credential', appid, secret });
    if (!data.access_token) throw new Error('WECHAT_API:no_token');
    return String(data.access_token);
  }

  static async sendTemplate(openid: string, title: string, status: string, url: string): Promise<string> {
    const token = await this.token();
    const now = new Date().toLocaleString('sv-SE', { timeZone: 'Asia/Shanghai' });
    const c = WechatTemplateConfig;
    const data = await this.call('message/template/send?access_token=' + encodeURIComponent(token), {
      touser: openid,
      template_id: this.config().template,
      url,
      data: {
        [c.TITLE_FIELD]: { value: Array.from(title).slice(0, c.TITLE_CHARS).join('') },
        [c.TIME_FIELD]: { value: now },
        [c.STATUS_FIELD]: { value: Array.from(status).slice(0, 5).join('') },
      },
    });
    return String(data.msgid ?? '');
  }

  static async isFollowing(openid: string): Promise<boolean> {
    const token = await this.token();
    const q = new URLSearchParams({ access_token: token, openid, lang: 'zh_CN' });
    const data = await this.call('user/info?' + q);
    return Number(data.subscribe) === 1;
  }

  // 永久带参二维码（扫码即关注公众号），一天刷新一次缓存
  static async followQrUrl(): Promise<string> {
    if (qrCache && Date.now() - qrCache.at < 86400000) return qrCache.url;
    const token = await this.token();
    const data = await this.call('qrcode/create?access_token=' + encodeURIComponent(token), {
      action_name: 'QR_LIMIT_STR_SCENE',
      action_info: { scene: { scene_str: 'jiaoren' } },
    });
    const url = 'https://mp.weixin.qq.com/cgi-bin/showqrcode?ticket=' + encodeURIComponent(String(data.ticket));
    qrCache = { url, at: Date.now() };
    return url;
  }
}

// 取不到关注二维码（公众号未配置或接口失败）时返回 null，页面就不展示这一块
export async function followQrUrlOrNull(): Promise<string | null> {
  if (!WechatOfficial.isConfigured()) return null;
  try {
    return await WechatOfficial.followQrUrl();
  } catch {
    return null;
  }
}

export async function isFollowingOrNull(openid: string): Promise<boolean | null> {
  try {
    return await WechatOfficial.isFollowing(openid);
  } catch {
    return null;
  }
}
