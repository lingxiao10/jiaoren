import express from 'express';
import { HttpJson } from '../helper/HttpJson';
import { Html } from '../helper/Html';
import { Logger } from '../helper/Logger';
import { Text } from '../helper/Text';
import { WechatPayV2Helper } from '../helper/WechatPayV2Helper';
import { AppConfig } from '../config/AppConfig';
import { t, langOf } from '../i18n/trans';
import { Payment } from '../logic_realize/Payment';
import type { Lang } from '../../../shared/types';

// 支付相关的直出页面与回调，路径与飞写一致（JSAPI 支付授权目录只需配置 /api/wallet/）
export function payRoutes(app: express.Express): void {
  const lang = (req: express.Request): Lang => (req.query.lang === 'en' ? 'en' : req.query.lang === 'zh' ? 'zh' : langOf(req.headers['accept-language']));

  // 充值入口页（微信内打开）：网页授权拿 openid → 用那张待付单下 JSAPI 单 → 唤起支付
  app.get('/api/wallet/recharge-entry', async (req, res) => {
    const l = lang(req);
    try {
      const orderRid = String(req.query.order ?? '');
      if (!orderRid) { res.status(400).send('missing order'); return; }
      const code = String(req.query.code ?? '');
      if (!code) {
        res.redirect(WechatPayV2Helper.authorizeUrl(`${AppConfig.WECHAT_ENTRY_BASE}${AppConfig.PAY_ENTRY_PATH}?order=${encodeURIComponent(orderRid)}`, 'recharge'));
        return;
      }
      const openid = await WechatPayV2Helper.oauthGetOpenid(code);
      const p = await Payment.jsapiForOrder(orderRid, openid);
      const msgs = { ok: t(l, 'page.pay.ok'), fail: t(l, 'page.pay.fail', { reason: '{r}' }) };
      res.type('html').send(Html.page(l, t(l, 'page.pay.title'), Html.p(t(l, 'page.pay.invoking'), 'status'), `
        var p = ${Html.json(p)}, m = ${Html.json(msgs)};
        function pay() {
          WeixinJSBridge.invoke('getBrandWCPayRequest', p, function (r) {
            document.getElementById('status').textContent =
              r.err_msg === 'get_brand_wcpay_request:ok' ? m.ok : m.fail.replace('{r}', r.err_msg);
          });
        }
        if (typeof WeixinJSBridge === 'undefined') document.addEventListener('WeixinJSBridgeReady', pay, false);
        else pay();`));
    } catch (e) {
      Logger.warn('wallet.rechargeEntry', (e as Error).message);
      if (!res.headersSent) res.status(500).type('html').send(Html.page(l, t(l, 'page.pay.title'), Html.p(t(l, 'page.pay.order_error', { reason: (e as Error).message }))));
    }
  });

  // 微信异步通知（V2 XML）：必须原样回 <xml><return_code>SUCCESS</return_code>
  app.post('/api/payment/wechat-notify', express.text({ type: '*/xml' }), async (req, res) => {
    res.type('application/xml');
    try {
      await Payment.handleWechatNotify(String(req.body ?? ''));
      res.send('<xml><return_code><![CDATA[SUCCESS]]></return_code><return_msg><![CDATA[OK]]></return_msg></xml>');
    } catch (e) {
      const msg = Text.escape((e as Error).message);
      res.send(`<xml><return_code><![CDATA[FAIL]]></return_code><return_msg><![CDATA[${msg}]]></return_msg></xml>`);
    }
  });

  // PayPal 付款后的返回页：只触发订单查询（查询时 capture 并发货），把结局告诉用户
  app.get('/api/wallet/paypal-return', (req, res) => {
    const l = lang(req);
    const rid = String(req.query.rid ?? '');
    const cancelled = String(req.query.cancelled ?? '') === '1';
    const m = { pending: t(l, 'page.paypal.pending'), paid: t(l, 'page.paypal.paid'), failed: t(l, 'page.paypal.failed') };
    res.type('html').send(Html.page(l, t(l, 'page.paypal.title'),
      Html.p(cancelled ? t(l, 'page.paypal.cancelled') : m.pending, 'status') + `<p><a class="srv-link" href="/app">Jiaoren</a></p>`, `
      var rid = ${Html.json(rid)}, cancelled = ${cancelled ? 'true' : 'false'}, m = ${Html.json(m)};
      var el = document.getElementById('status'), tries = 0;
      function tick() {
        tries++;
        fetch('/api/cashier/order-status?rid=' + encodeURIComponent(rid)).then(function (r) { return r.json(); })
          .then(function (j) {
            var st = j && j.ok && j.data ? j.data.status : '';
            if (st === 'paid') { el.textContent = m.paid; return; }
            if (tries < 15) setTimeout(tick, 2000); else el.textContent = m.failed;
          })
          .catch(function () { if (tries < 15) setTimeout(tick, 2000); else el.textContent = m.failed; });
      }
      if (!cancelled && rid) tick();`));
  });
}
