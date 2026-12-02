import express from 'express';
import { Html } from '../helper/Html';
import { Logger } from '../helper/Logger';
import { Text } from '../helper/Text';
import { HttpJson } from '../helper/HttpJson';
import { WechatPayV2Helper } from '../helper/WechatPayV2Helper';
import { followQrUrlOrNull, isFollowingOrNull } from '../helper/WechatOfficial';
import { AppConfig } from '../config/AppConfig';
import { t, langOf } from '../i18n/trans';
import { Auth } from '../logic_realize/Auth';

// 手机微信扫码后打开的页面：网页授权拿 openid → 完成登录或绑定 → 没关注公众号就给关注二维码
export function wechatRoutes(app: express.Express): void {
  app.get('/w/t/:ticket', async (req, res) => {
    const l = langOf(req.headers['accept-language']);
    const title = t(l, 'page.wx.title');
    try {
      if (!HttpJson.isWechat(req)) { res.type('html').send(Html.page(l, title, Html.p(t(l, 'page.wx.open_in_wechat')))); return; }
      const code = String(req.query.code ?? '');
      if (!code) {
        res.redirect(WechatPayV2Helper.authorizeUrl(`${AppConfig.WECHAT_ENTRY_BASE}${AppConfig.WX_PAGE_PREFIX}/t/${encodeURIComponent(String(req.params.ticket))}`, 'ticket'));
        return;
      }
      const openid = await WechatPayV2Helper.oauthGetOpenid(code);
      const following = await isFollowingOrNull(openid);
      const done = Auth.completeTicket(String(req.params.ticket), openid, following === true);
      let inner = Html.p(t(l, done.purpose === 'bind' ? 'page.wx.bind_ok' : 'page.wx.login_ok'));
      const qr = following === true ? null : await followQrUrlOrNull();
      if (qr) inner += Html.p(t(l, 'page.wx.follow')) + Html.img(qr, 'QR');
      inner += Html.p(t(l, 'page.wx.pin'));
      res.type('html').send(Html.page(l, title, inner));
    } catch (e) {
      Logger.warn('wechat.ticket', (e as Error).message);
      const expired = (e as { code?: string }).code === 'TICKET_EXPIRED';
      if (!res.headersSent) {
        res.status(expired ? 410 : 500).type('html').send(Html.page(l, title, Html.p(expired ? t(l, 'page.wx.expired') : t(l, 'page.wx.error', { reason: (e as Error).message }))));
      }
    }
  });
}
