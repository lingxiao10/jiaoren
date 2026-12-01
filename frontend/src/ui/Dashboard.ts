import { h, mount, copyText, fmtTime } from './Dom';
import { header } from './Header';
import { footer } from './Landing';
import { installBlock } from './Install';
import { loginCard } from './Login';
import { consentCard, pendingOAuth } from './Consent';
import { openPay } from './PayModal';
import { t, getLang, errText } from '../i18n/trans';
import { Api, ApiError } from '../api/Api';
import { poll } from '../logic/Poller';
import { pendingRef, clearRef, inviteUrl, pendingSource, clearSource } from '../logic/Referral';
import type { MeView, MessageView, PublicConfigView } from '../../../shared/types';

// 控制台：未登录显示登录卡；登录后 Key、接收方式、用量与升级、接入片段、最近消息
export async function renderDashboard(root: HTMLElement, cfg: PublicConfigView | null): Promise<void> {
  const me = await Api.me().catch(() => null);
  const rerender = () => void renderDashboard(root, cfg);
  const oauth = pendingOAuth();
  if (!me) {
    mount(root, header(), h('main', { class: 'app' }, oauth ? h('p', { class: 'muted center' }, t('oauth.login_first')) : null, loginCard(cfg, rerender)), footer());
    return;
  }
  if (oauth) {
    mount(root, header(), h('main', { class: 'app' }, await consentCard(oauth)), footer());
    return;
  }
  const ref = pendingRef();
  const source = pendingSource();
  if (ref || source) {
    clearRef();
    clearSource();
    const r = await Api.applyReferral(ref ?? '', source ?? '').catch(() => null);
    if (r?.applied) { rerender(); return; }
  }
  const logout = h('button', { class: 'btn ghost sm', onclick: async () => { await Api.logout().catch(() => null); rerender(); } }, t('btn.logout'));
  mount(root, header([logout]), h('main', { class: 'app' },
    keyCard(me, rerender), channelCard(me, cfg, rerender), planCard(me, cfg, rerender), inviteCard(me),
    h('section', { class: 'card' }, h('h2', {}, t('dash.install')), installBlock(me.apiKey)),
    messagesCard(),
  ), footer());
}

function keyCard(me: MeView, rerender: () => void): HTMLElement {
  const copy = h('button', { class: 'btn sm' }, t('btn.copy'));
  copy.addEventListener('click', () => void copyText(me.apiKey, copy, t('btn.copied'), t('btn.copy')));
  const rotate = h('button', { class: 'btn ghost sm', onclick: async () => {
    if (!confirm(t('dash.key.rotate_confirm'))) return;
    await Api.rotateKey().catch(() => null);
    rerender();
  } }, t('btn.rotate'));
  return h('section', { class: 'card' }, h('h2', {}, t('dash.key')),
    h('div', { class: 'keyrow' }, h('code', { class: 'key' }, me.apiKey), copy, rotate),
    h('p', { class: 'muted' }, t('dash.key.hint')));
}

function channelCard(me: MeView, cfg: PublicConfigView | null, rerender: () => void): HTMLElement {
  const box = h('div');
  const status = h('p', { class: 'status', role: 'status' });
  const lines: HTMLElement[] = [];
  if (me.wechatBound) lines.push(h('p', { class: 'ok' }, '✓ ' + t('dash.bind.done')));
  if (me.wechatBound && me.wechatFollowing === false && cfg?.officialQrUrl) {
    lines.push(h('p', { class: 'warn' }, t('dash.bind.follow')), h('img', { class: 'qr', src: cfg.officialQrUrl, alt: 'QR' }));
  }
  if (me.email) lines.push(h('p', {}, t('dash.channel.email', { email: me.email })));
  if (!me.wechatBound && !me.email) lines.push(h('p', { class: 'warn' }, t('dash.channel.none')));
  if (!me.wechatBound && cfg?.wechatReady) {
    lines.push(h('button', { class: 'btn', onclick: async () => {
      const tk = await Api.bindWechat().catch((e) => { status.textContent = errText(e instanceof ApiError ? e.code : 'INTERNAL'); return null; });
      if (!tk) return;
      box.replaceChildren(h('p', {}, t('dash.bind.scan')), h('img', { class: 'qr', src: tk.qrDataUrl, alt: 'QR' }));
      poll(async () => {
        const r = await Api.pollBind(tk.ticket);
        if (r.status === 'done') { rerender(); return true; }
        return r.status === 'expired';
      }, 2000, 9 * 60000, () => undefined);
    } }, t('dash.bind.start')));
  }
  const test = h('button', { class: 'btn primary', onclick: async () => {
    status.textContent = t('status.sending'); status.className = 'status';
    await Api.test(getLang())
      .then((m) => { status.textContent = m.status === 'failed' ? t('msg.failed', { reason: m.deliveryError ?? '' }) : t('dash.test.sent'); status.className = m.status === 'failed' ? 'status err' : 'status ok'; })
      .catch((e) => { status.textContent = errText(e instanceof ApiError ? e.code : 'INTERNAL'); status.className = 'status err'; });
  } }, t('btn.test'));
  return h('section', { class: 'card' }, h('h2', {}, t('dash.channels')), ...lines, box,
    h('p', { class: 'muted' }, t('dash.channel.order')), h('div', { class: 'row' }, test), status);
}

function planCard(me: MeView, cfg: PublicConfigView | null, rerender: () => void): HTMLElement {
  const plan = me.plan === 'pro' && me.proUntil ? t('dash.plan.pro', { date: new Date(me.proUntil).toLocaleDateString() }) : t('dash.plan.free');
  const buy = (cfg?.items ?? []).map((item) => h('div', { class: 'buy' },
    h('b', {}, t(item.id === 'pro_month' ? 'pay.item.pro_month' : 'pay.item.pro_year')),
    cfg?.wechatReady ? h('button', { class: 'btn primary sm', onclick: () => void openPay(item, 'wechat_jsapi', rerender) }, `${t('pay.channel.wechat')} ¥${item.cny}`) : null,
    cfg?.paypalReady ? h('button', { class: 'btn sm', onclick: () => void openPay(item, 'paypal', rerender) }, `${t('pay.channel.paypal')} $${item.usd}`) : null,
  ));
  return h('section', { class: 'card' }, h('h2', {}, t('dash.plan')),
    h('p', {}, h('b', {}, plan), ' · ', t('dash.plan.used', { used: me.usedToday, limit: me.dailyLimit })),
    h('p', { class: 'muted' }, t('dash.upgrade', { n: cfg?.proDailyLimit ?? 500 })), ...buy);
}

function messagesCard(): HTMLElement {
  const list = h('div', { class: 'msgs' }, h('p', { class: 'muted' }, t('status.loading')));
  const load = async () => {
    const items = await Api.messages(20).catch(() => [] as MessageView[]);
    list.replaceChildren(...(items.length ? items.map(row) : [h('p', { class: 'muted' }, t('dash.messages.empty'))]));
  };
  void load();
  return h('section', { class: 'card' }, h('div', { class: 'card-head' }, h('h2', {}, t('dash.messages')), h('button', { class: 'btn ghost sm', onclick: () => void load() }, t('btn.refresh'))), list);
}

function row(m: MessageView): HTMLElement {
  const state = m.status === 'answered' ? t('msg.answered') : m.status === 'failed' ? t('msg.failed', { reason: m.deliveryError ?? '' }) : t('msg.sent', { channel: m.channel ?? '-' });
  const reply = m.replies[m.replies.length - 1];
  const answer = reply ? [...reply.answers.flatMap((a) => [...a.selected, a.text]), reply.text].filter(Boolean).join(' · ') : '';
  return h('div', { class: 'msg' },
    h('div', { class: 'msg-top' }, h('span', { class: 'tag' }, t(m.kind === 'question' ? 'msg.question' : 'msg.notice')), h('b', {}, m.title)),
    h('div', { class: 'muted small' }, `${fmtTime(m.createdAt)} · ${state}`),
    answer ? h('div', { class: 'answer' }, '↳ ' + answer) : null);
}

function inviteCard(me: MeView): HTMLElement {
  const url = inviteUrl(me.refCode);
  const copy = h('button', { class: 'btn sm' }, t('btn.copy'));
  copy.addEventListener('click', () => void copyText(url, copy, t('btn.copied'), t('btn.copy')));
  return h('section', { class: 'card' }, h('h2', {}, t('dash.invite')),
    h('p', {}, t('dash.invite.desc', { n: 10 })),
    h('div', { class: 'keyrow' }, h('code', { class: 'key' }, url), copy),
    h('p', { class: 'muted' }, t('dash.invite.stats', { count: me.referrals, bonus: me.bonusDaily })));
}
