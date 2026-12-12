import QRCode from 'qrcode';
import { db } from '../helper/Sqlite';
import { Ids } from '../helper/Ids';
import { Logger } from '../helper/Logger';
import { AppError } from '../helper/AppError';
import { WechatPayV2Helper } from '../helper/WechatPayV2Helper';
import { PaypalHelper } from '../helper/PaypalHelper';
import { AppConfig, PriceConfig } from '../config/AppConfig';
import { PaymentStruct, PaymentOrderRow, JsapiInvokeParams } from '../logic_struct/PaymentStruct';
import type { OrderView, PayChannel, PayItemId } from '../../../shared/types';

const DESC: Record<PayItemId, string> = { pro_month: 'TaskPing Pro 1 month', pro_year: 'TaskPing Pro 1 year' };

export class Payment extends PaymentStruct {
  static usageStats(d: import('../helper/Sqlite').DB, since: number, until: number, excluded: string[]) {
    return d.prepare(`SELECT count(*) orders, count(DISTINCT account_id) payers,
      coalesce(sum(CASE WHEN currency='CNY' THEN amount_fen ELSE 0 END),0) cny,
      coalesce(sum(CASE WHEN currency='USD' THEN amount_fen ELSE 0 END),0) usd, max(paid_at) lastPaid
      FROM payment_order WHERE paid_at >= ? AND paid_at < ? AND status='paid' AND account_id NOT IN (SELECT value FROM json_each(?))`).get(since, until, JSON.stringify(excluded));
  }

  protected static _validKey(key: string): boolean {
    return typeof key === 'string' && /^[\x21-\x7e]{1,128}$/.test(key);
  }
  protected static _item(id: string) {
    return PriceConfig.ITEMS.find((i) => i.id === id);
  }
  protected static _channelConfigured(channel: PayChannel): boolean {
    return channel === 'paypal' ? PaypalHelper.isConfigured() : WechatPayV2Helper.isGzhConfigured();
  }
  protected static _findByKey(accountId: string, key: string): PaymentOrderRow | undefined {
    return db().prepare('SELECT * FROM payment_order WHERE account_id = ? AND idempotency_key = ?').get(accountId, key) as PaymentOrderRow | undefined;
  }
  // 同一个幂等键再来一次：同一件事就回原单，换了商品或渠道就是冲突
  protected static async _replay(order: PaymentOrderRow, itemId: PayItemId, channel: PayChannel): Promise<OrderView> {
    if (order.item_id !== itemId || order.channel !== channel) {
      throw new AppError('IDEMPOTENCY_KEY_CONFLICT', 409, `Payment._replay: rid=${order.rid}`);
    }
    if (order.channel === 'paypal') {
      return { rid: order.rid, status: order.status, channel: order.channel, ...(order.paypal_approve_url ? { paypalApproveUrl: order.paypal_approve_url } : {}) };
    }
    return this._wechatEntryView(order);
  }
  protected static _insertOrder(accountId: string, itemId: PayItemId, channel: PayChannel, key: string): PaymentOrderRow {
    const item = this._item(itemId)!;
    const rid = Ids.id('o');
    const amountFen = Math.round((channel === 'paypal' ? item.usd : item.cny) * 100);
    db().prepare(
      `INSERT INTO payment_order(rid, out_trade_no, account_id, channel, item_id, days, amount_fen, currency, description, idempotency_key, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(rid, `JR${rid}`, accountId, channel, item.id, item.days, amountFen, channel === 'paypal' ? 'USD' : 'CNY', DESC[item.id], key, Date.now());
    return this._loadOrder(rid)!;
  }

  // 微信：入口地址 + 它的普通二维码（手机微信里直接打开，电脑上微信扫一扫）
  protected static async _wechatEntryView(order: PaymentOrderRow): Promise<OrderView> {
    const entryUrl = `${AppConfig.WECHAT_ENTRY_BASE}${AppConfig.PAY_ENTRY_PATH}?order=${order.rid}`;
    return {
      rid: order.rid, status: order.status, channel: 'wechat_jsapi', entryUrl,
      qrDataUrl: await QRCode.toDataURL(entryUrl, { margin: 1, width: 260 }),
    };
  }

  protected static async _createWechatJsapi(order: PaymentOrderRow, openid: string): Promise<JsapiInvokeParams> {
    const data = await WechatPayV2Helper.unifiedOrder({
      body: order.description,
      out_trade_no: order.out_trade_no,
      total_fee: order.amount_fen,
      spbill_create_ip: '127.0.0.1',
      notify_url: `${AppConfig.PUBLIC_BASE}/api/payment/wechat-notify`,
      trade_type: 'JSAPI',
      openid,
    });
    if (!data.prepay_id) throw new Error('Payment._createWechatJsapi: wechat response missing prepay_id');
    return WechatPayV2Helper.buildJsapiInvokeParams(data.prepay_id);
  }

  protected static async _createPaypalOrder(order: PaymentOrderRow): Promise<OrderView> {
    const base = AppConfig.PUBLIC_BASE;
    const data = await PaypalHelper.request('POST', '/v2/checkout/orders', {
      intent: 'CAPTURE',
      purchase_units: [{ reference_id: order.out_trade_no, description: order.description, amount: { currency_code: 'USD', value: (order.amount_fen / 100).toFixed(2) } }],
      application_context: {
        brand_name: 'TaskPing',
        user_action: 'PAY_NOW',
        shipping_preference: 'NO_SHIPPING',
        return_url: `${base}/api/wallet/paypal-return?rid=${order.rid}`,
        cancel_url: `${base}/api/wallet/paypal-return?rid=${order.rid}&cancelled=1`,
      },
    });
    const approveUrl = (data.links as { rel: string; href: string }[] | undefined)?.find((l) => l.rel === 'approve' || l.rel === 'payer-action')?.href;
    if (!approveUrl) throw new Error('Payment._createPaypalOrder: paypal response missing approve link');
    db().prepare('UPDATE payment_order SET channel_order_no = ?, paypal_approve_url = ? WHERE rid = ?').run(data.id, approveUrl, order.rid);
    return { rid: order.rid, status: order.status, channel: 'paypal', paypalApproveUrl: approveUrl };
  }

  protected static _loadOrder(rid: string): PaymentOrderRow | undefined {
    return db().prepare('SELECT * FROM payment_order WHERE rid = ?').get(rid) as PaymentOrderRow | undefined;
  }
  protected static _loadByTradeNo(no: string): PaymentOrderRow | undefined {
    return db().prepare('SELECT * FROM payment_order WHERE out_trade_no = ?').get(no) as PaymentOrderRow | undefined;
  }

  protected static async _syncWechatStatus(order: PaymentOrderRow): Promise<PaymentOrderRow> {
    if (!WechatPayV2Helper.isConfigured()) return order;
    try {
      const data = await WechatPayV2Helper.orderQuery(order.out_trade_no);
      if (data.trade_state === 'SUCCESS') await this.settlePaidOrder(order.out_trade_no, data.transaction_id);
    } catch (e) {
      // 还没在微信下单（用户没扫码）时查单会报 ORDERNOTEXIST，照常返回 pending
      Logger.debug('Payment._syncWechatStatus', `rid=${order.rid}: ${(e as Error).message}`);
    }
    return this._loadOrder(order.rid)!;
  }

  protected static async _syncPaypalStatus(order: PaymentOrderRow): Promise<PaymentOrderRow> {
    if (!PaypalHelper.isConfigured() || !order.channel_order_no) return order;
    let data = await PaypalHelper.request('GET', `/v2/checkout/orders/${order.channel_order_no}`);
    // 用户点了同意后是 APPROVED，钱还没划走，必须 capture 一次才变 COMPLETED
    if (data.status === 'APPROVED') {
      try {
        const cap = await PaypalHelper.request('POST', `/v2/checkout/orders/${order.channel_order_no}/capture`);
        if (cap.status === 'COMPLETED') data = { ...data, status: 'COMPLETED' };
      } catch (e) {
        // 返回页和控制台轮询可能同时 capture：另一方已扣款时 PayPal 报错，以重新查到的最终状态为准
        Logger.info('Payment._syncPaypalStatus', `capture failed, re-query rid=${order.rid}: ${(e as Error).message}`);
        data = await PaypalHelper.request('GET', `/v2/checkout/orders/${order.channel_order_no}`);
      }
    }
    if (data.status === 'COMPLETED') await this.settlePaidOrder(order.out_trade_no, order.channel_order_no);
    return this._loadOrder(order.rid)!;
  }

  // V2 通知是 XML 明文，只需验签
  protected static _verifyWechatNotify(xml: string): { out_trade_no: string; transaction_id: string } {
    if (!xml) throw new Error('Payment._verifyWechatNotify: empty body');
    const data = WechatPayV2Helper.parseXml(xml);
    if (data.return_code !== 'SUCCESS' || data.result_code !== 'SUCCESS') throw new Error(`WECHATPAY_NOTIFY_FAIL:${data.return_msg ?? data.err_code_des}`);
    if (!WechatPayV2Helper.verifyNotifySign(data)) throw new Error('WECHATPAY_NOTIFY_BAD_SIGN');
    const order = this._loadByTradeNo(data.out_trade_no);
    if (!order || Number(data.total_fee) !== order.amount_fen) throw new Error(`WECHATPAY_NOTIFY_MISMATCH:${data.out_trade_no}`);
    return { out_trade_no: data.out_trade_no, transaction_id: data.transaction_id };
  }

  // changes===1 说明「这一次是我把它从 pending 改成 paid 的」，回调与轮询撞车时只有一个拿到 true
  protected static _markOrderPaid(outTradeNo: string, channelOrderNo: string): boolean {
    return db().prepare("UPDATE payment_order SET status = 'paid', channel_order_no = ?, paid_at = ? WHERE out_trade_no = ? AND status = 'pending'")
      .run(channelOrderNo, Date.now(), outTradeNo).changes > 0;
  }
}
