import crypto from 'node:crypto';
import { PayCredentials } from './PayCredentials';

// 微信支付 V2 API（统一下单/查单），XML 协议 + MD5 签名。与飞写 WechatPayV2Helper 同一实现，
// 只做协议细节，不含订单业务逻辑。JSAPI 一律用公众号 appid（下单与网页授权同一身份）。
export class WechatPayV2Helper {
  static isConfigured(): boolean {
    const c = PayCredentials.wechat();
    return Boolean(c.mchId && c.v2Key && c.gzhAppId);
  }

  static isGzhConfigured(): boolean {
    const c = PayCredentials.wechat();
    return Boolean(c.mchId && c.v2Key && c.gzhAppId && c.gzhSecret);
  }

  // 公众号网页授权（snsapi_base）换 openid，JSAPI 支付必须用这个身份
  static async oauthGetOpenid(code: string): Promise<string> {
    const c = PayCredentials.wechat();
    if (!c.gzhAppId || !c.gzhSecret) throw new Error('PAYMENT_NOT_CONFIGURED:wechat_gzh');
    const q = new URLSearchParams({ appid: c.gzhAppId, secret: c.gzhSecret, code, grant_type: 'authorization_code' });
    const resp = await fetch(`https://api.weixin.qq.com/sns/oauth2/access_token?${q}`, { signal: AbortSignal.timeout(8000) });
    const data = (await resp.json()) as { openid?: string; errcode?: number; errmsg?: string };
    if (!data.openid) throw new Error(`WECHAT_OAUTH_FAIL:${data.errcode}:${data.errmsg}`);
    return data.openid;
  }

  static authorizeUrl(selfUrl: string, state: string): string {
    return (
      `https://open.weixin.qq.com/connect/oauth2/authorize?appid=${PayCredentials.wechat().gzhAppId}` +
      `&redirect_uri=${encodeURIComponent(selfUrl)}&response_type=code&scope=snsapi_base&state=${state}#wechat_redirect`
    );
  }

  static sign(params: Record<string, string | number>): string {
    const key = PayCredentials.wechat().v2Key;
    if (!key) throw new Error('WechatPayV2Helper.sign: empty v2Key');
    const keys = Object.keys(params)
      .filter((k) => params[k] !== undefined && params[k] !== '' && k !== 'sign')
      .sort();
    const query = keys.map((k) => `${k}=${params[k]}`).join('&');
    return crypto.createHash('md5').update(`${query}&key=${key}`, 'utf8').digest('hex').toUpperCase();
  }

  static buildXml(params: Record<string, string | number>): string {
    const body = Object.entries(params)
      .filter(([, v]) => v !== undefined && v !== '')
      .map(([k, v]) => `<${k}><![CDATA[${v}]]></${k}>`)
      .join('');
    return `<xml>${body}</xml>`;
  }

  // 扁平字段的最简 XML->对象解析（微信 V2 报文没有嵌套）
  static parseXml(xml: string): Record<string, string> {
    const out: Record<string, string> = {};
    const re = /<(\w+)>(?:<!\[CDATA\[([\s\S]*?)\]\]>|([^<]*))<\/\1>/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(xml))) out[m[1]] = m[2] !== undefined ? m[2] : m[3] ?? '';
    return out;
  }

  static async unifiedOrder(params: Record<string, string | number>): Promise<Record<string, string>> {
    if (!this.isConfigured()) throw new Error('PAYMENT_NOT_CONFIGURED:wechat');
    const c = PayCredentials.wechat();
    const full = { appid: c.gzhAppId, mch_id: c.mchId, nonce_str: crypto.randomBytes(16).toString('hex'), ...params };
    const xml = this.buildXml({ ...full, sign: this.sign(full) });
    const resp = await fetch('https://api.mch.weixin.qq.com/pay/unifiedorder', { method: 'POST', body: xml, signal: AbortSignal.timeout(10000) });
    const data = this.parseXml(await resp.text());
    if (data.return_code !== 'SUCCESS') throw new Error(`WECHATPAY_RETURN_FAIL:${data.return_msg}`);
    if (data.result_code !== 'SUCCESS') throw new Error(`WECHATPAY_RESULT_FAIL:${data.err_code}:${data.err_code_des}`);
    return data;
  }

  static async orderQuery(outTradeNo: string): Promise<Record<string, string>> {
    if (!this.isConfigured()) throw new Error('PAYMENT_NOT_CONFIGURED:wechat');
    const c = PayCredentials.wechat();
    const full = { appid: c.gzhAppId, mch_id: c.mchId, out_trade_no: outTradeNo, nonce_str: crypto.randomBytes(16).toString('hex') };
    const xml = this.buildXml({ ...full, sign: this.sign(full) });
    const resp = await fetch('https://api.mch.weixin.qq.com/pay/orderquery', { method: 'POST', body: xml, signal: AbortSignal.timeout(10000) });
    const data = this.parseXml(await resp.text());
    if (data.return_code !== 'SUCCESS') throw new Error(`WECHATPAY_RETURN_FAIL:${data.return_msg}`);
    return data;
  }

  // 前端 WeixinJSBridge.invoke('getBrandWCPayRequest', ...) 需要的调起参数
  static buildJsapiInvokeParams(prepayId: string) {
    const appId = PayCredentials.wechat().gzhAppId;
    const timeStamp = String(Math.floor(Date.now() / 1000));
    const nonceStr = crypto.randomBytes(16).toString('hex');
    const pkg = `prepay_id=${prepayId}`;
    const paySign = this.sign({ appId, nonceStr, package: pkg, signType: 'MD5', timeStamp });
    return { appId, timeStamp, nonceStr, package: pkg, signType: 'MD5', paySign };
  }

  static verifyNotifySign(data: Record<string, string>): boolean {
    const { sign, ...rest } = data;
    if (!sign) return false;
    return this.sign(rest) === sign;
  }
}
