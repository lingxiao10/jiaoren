import { h } from './Dom';
import { openModal } from './Modal';
import { t, errText } from '../i18n/trans';
import { Api, ApiError } from '../api/Api';
import { poll } from '../logic/Poller';
import { idemKey } from '../logic/Ids';
import type { PayChannel, PayItemView } from '../../../shared/types';

// 收银台：标题只写「买什么 + 多少钱」；微信=扫码进公众号网页支付，PayPal=跳 PayPal 收银台；3 秒轮询、10 分钟上限
export async function openPay(item: PayItemView, channel: PayChannel, onPaid: () => void): Promise<void> {
  const price = channel === 'paypal' ? `$${item.usd}` : `¥${item.cny}`;
  const name = t(item.id === 'pro_month' ? 'pay.item.pro_month' : 'pay.item.pro_year');
  const body = h('div', { class: 'pay' }, h('p', { class: 'status' }, t('status.loading')));
  let stop: (() => void) | null = null;
  let rid = '';
  let finished = false;
  const status = (text: string, cls = 'status') => body.querySelector('.status')!.replaceWith(h('p', { class: cls }, text));
  const succeed = () => { finished = true; stop?.(); body.replaceChildren(h('p', { class: 'status ok' }, t('pay.paid'))); onPaid(); };
  const check = async () => {
    if (!rid) return false;
    const r = await Api.orderStatus(rid);
    if (r.status === 'paid') { succeed(); return true; }
    return false;
  };
  const recheck = h('button', { class: 'btn', onclick: () => void check() }, t('pay.recheck'));
  const m = openModal(t('pay.title', { item: name, price }), body, () => {
    stop?.();
    // 关闭前问一次服务端：已经付了就按成功收场，不把关闭当取消
    if (!finished && rid) void check();
  }, [recheck]);
  try {
    const order = await Api.payOrder(item.id, channel, idemKey('pay'));
    rid = order.rid;
    if (channel === 'paypal' && order.paypalApproveUrl) {
      window.open(order.paypalApproveUrl, '_blank', 'noopener');
      body.replaceChildren(h('p', { class: 'muted' }, t('pay.paypal_wait')),
        h('p', {}, h('a', { href: order.paypalApproveUrl, target: '_blank', rel: 'noopener' }, t('pay.paypal_open'))),
        h('p', { class: 'status' }, ''), h('p', { class: 'muted' }, t('pay.closed_hint')));
    } else {
      const inWechat = /micromessenger/i.test(navigator.userAgent);
      body.replaceChildren(
        h('p', {}, t('pay.scan')),
        h('img', { class: 'qr', src: order.qrDataUrl ?? '', alt: 'QR' }),
        h('p', { class: 'muted' }, t('pay.save_qr')),
        h('p', { class: 'status' }, ''),
        h('p', { class: 'muted' }, t('pay.closed_hint')),
      );
      // 已经在微信里：直接跳入口页付款（二维码在本机扫不了）
      if (inWechat && order.entryUrl) body.prepend(h('p', {}, h('a', { class: 'btn primary', href: order.entryUrl }, t('pay.open_in_wechat'))));
    }
    stop = poll(check, 3000, 10 * 60000, () => status(t('pay.pending_long'), 'status warn'));
  } catch (e) {
    body.replaceChildren(h('p', { class: 'status err' }, errText(e instanceof ApiError ? e.code : 'INTERNAL')));
  }
  void m;
}
