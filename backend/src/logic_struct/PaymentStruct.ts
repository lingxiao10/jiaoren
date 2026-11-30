import { AppError } from '../helper/AppError';
import { Account } from '../logic_realize/Account';
import type { OrderStatus, OrderView, PayChannel, PayItemId } from '../../../shared/types';

export interface PaymentOrderRow {
  aid: number;
  rid: string;
  out_trade_no: string;
  account_id: string;
  channel: PayChannel;
  item_id: PayItemId;
  days: number;
  amount_fen: number;
  currency: 'CNY' | 'USD';
  description: string;
  status: OrderStatus;
  channel_order_no: string | null;
  paypal_approve_url: string | null;
  idempotency_key: string;
  paid_at: number | null;
  created_at: number;
}

export interface JsapiInvokeParams {
  appId: string; timeStamp: string; nonceStr: string; package: string; signType: string; paySign: string;
}

// 支付骨架：与飞写同一套链路——
// 微信：先落一张待付单 → 普通二维码指向 /api/wallet/recharge-entry?order=<rid> → 用户微信扫一扫打开 →
//      公众号网页授权 snsapi_base 拿 openid → 这时才向微信下 JSAPI 单 → WeixinJSBridge 唤起支付。
// PayPal：当场下 CAPTURE 单，返回 approve 链接；用户同意后回 /api/wallet/paypal-return，查询时 capture 并发货。
// 到账只走 settlePaidOrder 一条路，_markOrderPaid 只有一次返回 true，天然只发一次货。
export class PaymentStruct {
  static async createItemOrder(accountId: string, itemId: string, channel: string, idempotencyKey: string): Promise<OrderView> {
    if (!accountId) throw new AppError('AUTH_REQUIRED', 401, 'Payment.createItemOrder: no account');
    if (channel !== 'wechat_jsapi' && channel !== 'paypal') throw new AppError('BAD_PARAM', 400, `Payment.createItemOrder: channel=${channel}`);
    if (!this._validKey(idempotencyKey)) throw new AppError('BAD_PARAM', 400, `Payment.createItemOrder: idempotencyKey=${idempotencyKey}`);
    const item = this._item(itemId);
    if (!item) throw new AppError('BAD_PARAM', 400, `Payment.createItemOrder: itemId=${itemId}`);
    if (!this._channelConfigured(channel)) throw new AppError('PAYMENT_NOT_CONFIGURED', 503, `Payment.createItemOrder: channel=${channel}`);
    const replay = this._findByKey(accountId, idempotencyKey);
    if (replay) return this._replay(replay, item.id, channel);
    const order = this._insertOrder(accountId, item.id, channel, idempotencyKey);
    if (channel === 'paypal') return this._createPaypalOrder(order);
    return this._wechatEntryView(order);
  }

  // 用户已在微信里打开入口页、拿到 openid，这时才向微信下 JSAPI 单
  static async jsapiForOrder(rid: string, openid: string): Promise<JsapiInvokeParams> {
    if (!rid) throw new AppError('BAD_PARAM', 400, 'Payment.jsapiForOrder: empty rid');
    if (!openid) throw new AppError('BAD_PARAM', 400, 'Payment.jsapiForOrder: empty openid');
    const order = this._loadOrder(rid);
    if (!order) throw new AppError('NOT_FOUND', 404, `Payment.jsapiForOrder: rid=${rid}`);
    if (order.status !== 'pending') throw new AppError('ORDER_NOT_PENDING', 409, `Payment.jsapiForOrder: status=${order.status}`);
    if (order.channel !== 'wechat_jsapi') throw new AppError('BAD_PARAM', 400, `Payment.jsapiForOrder: channel=${order.channel}`);
    return this._createWechatJsapi(order, openid);
  }

  // 前端轮询（不依赖回调是否送达）：仍 pending 时主动向渠道查一次
  static async queryOrder(rid: string): Promise<{ rid: string; status: OrderStatus }> {
    if (!rid) throw new AppError('BAD_PARAM', 400, 'Payment.queryOrder: empty rid');
    let order = this._loadOrder(rid);
    if (!order) throw new AppError('NOT_FOUND', 404, `Payment.queryOrder: rid=${rid}`);
    if (order.status === 'pending' && order.channel === 'wechat_jsapi') order = await this._syncWechatStatus(order);
    if (order.status === 'pending' && order.channel === 'paypal') order = await this._syncPaypalStatus(order);
    return { rid: order.rid, status: order.status };
  }

  static async handleWechatNotify(rawXml: string): Promise<void> {
    const n = this._verifyWechatNotify(rawXml);
    await this.settlePaidOrder(n.out_trade_no, n.transaction_id);
  }

  // 「这笔钱到账了」：微信回调、主动查单、PayPal capture 全部走这一条
  static async settlePaidOrder(outTradeNo: string, channelOrderNo: string): Promise<boolean> {
    if (!outTradeNo) throw new AppError('BAD_PARAM', 400, 'Payment.settlePaidOrder: empty outTradeNo');
    if (!channelOrderNo) throw new AppError('BAD_PARAM', 400, `Payment.settlePaidOrder: empty channelOrderNo, outTradeNo=${outTradeNo}`);
    const justPaid = this._markOrderPaid(outTradeNo, channelOrderNo);
    if (justPaid) this._settleOrder(outTradeNo);
    return justPaid;
  }

  // 发货：Pro 天数加到账号上（只在首次转 paid 那一次被调用）
  protected static _settleOrder(outTradeNo: string): void {
    const order = this._loadByTradeNo(outTradeNo);
    if (!order) throw new AppError('NOT_FOUND', 404, `Payment._settleOrder: outTradeNo=${outTradeNo}`);
    Account.extendPro(order.account_id, order.days);
  }

  protected static _validKey(_key: string): boolean { throw new Error('Not implemented'); }
  protected static _item(_id: string): { id: PayItemId; days: number; cny: number; usd: number } | undefined { throw new Error('Not implemented'); }
  protected static _channelConfigured(_channel: PayChannel): boolean { throw new Error('Not implemented'); }
  protected static _findByKey(_accountId: string, _key: string): PaymentOrderRow | undefined { throw new Error('Not implemented'); }
  protected static async _replay(_order: PaymentOrderRow, _itemId: PayItemId, _channel: PayChannel): Promise<OrderView> { throw new Error('Not implemented'); }
  protected static _insertOrder(_accountId: string, _itemId: PayItemId, _channel: PayChannel, _key: string): PaymentOrderRow { throw new Error('Not implemented'); }
  protected static async _createPaypalOrder(_order: PaymentOrderRow): Promise<OrderView> { throw new Error('Not implemented'); }
  protected static async _wechatEntryView(_order: PaymentOrderRow): Promise<OrderView> { throw new Error('Not implemented'); }
  protected static async _createWechatJsapi(_order: PaymentOrderRow, _openid: string): Promise<JsapiInvokeParams> { throw new Error('Not implemented'); }
  protected static _loadOrder(_rid: string): PaymentOrderRow | undefined { throw new Error('Not implemented'); }
  protected static _loadByTradeNo(_no: string): PaymentOrderRow | undefined { throw new Error('Not implemented'); }
  protected static async _syncWechatStatus(_order: PaymentOrderRow): Promise<PaymentOrderRow> { throw new Error('Not implemented'); }
  protected static async _syncPaypalStatus(_order: PaymentOrderRow): Promise<PaymentOrderRow> { throw new Error('Not implemented'); }
  protected static _verifyWechatNotify(_xml: string): { out_trade_no: string; transaction_id: string } { throw new Error('Not implemented'); }
  protected static _markOrderPaid(_outTradeNo: string, _channelOrderNo: string): boolean { throw new Error('Not implemented'); }
}
