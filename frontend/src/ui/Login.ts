import { h } from './Dom';
import { t, getLang, errText } from '../i18n/trans';
import { Api, ApiError } from '../api/Api';
import { poll } from '../logic/Poller';
import type { PublicConfigView } from '../../../shared/types';

// 登录卡片：微信扫码（同时绑定接收微信）或邮箱验证码
export function loginCard(cfg: PublicConfigView | null, onDone: () => void): HTMLElement {
  const status = h('p', { class: 'status', role: 'status' });
  const fail = (e: unknown) => { status.textContent = errText(e instanceof ApiError ? e.code : 'INTERNAL'); status.className = 'status err'; };

  const email = h('input', { type: 'email', placeholder: t('login.email_ph'), autocomplete: 'email' }) as HTMLInputElement;
  const code = h('input', { inputmode: 'numeric', maxlength: '6', placeholder: t('login.code_ph') }) as HTMLInputElement;
  const sendBtn = h('button', { class: 'btn' }, t('btn.send_code')) as HTMLButtonElement;
  const verifyBtn = h('button', { class: 'btn primary' }, t('btn.verify')) as HTMLButtonElement;
  sendBtn.addEventListener('click', async () => {
    sendBtn.disabled = true;
    status.textContent = t('status.sending'); status.className = 'status';
    await Api.emailStart(email.value.trim(), getLang())
      .then(() => { status.textContent = t('login.code_sent', { email: email.value.trim() }); code.focus(); })
      .catch(fail);
    sendBtn.disabled = false;
  });
  verifyBtn.addEventListener('click', async () => {
    verifyBtn.disabled = true;
    await Api.emailVerify(email.value.trim(), code.value.trim()).then(onDone).catch(fail);
    verifyBtn.disabled = false;
  });
  const emailPane = h('div', { class: 'pane' }, h('p', { class: 'muted' }, t('login.email_hint')),
    h('div', { class: 'row' }, email, sendBtn), h('div', { class: 'row' }, code, verifyBtn));

  const wxPane = h('div', { class: 'pane' });
  let stop: (() => void) | null = null;
  const loadQr = async () => {
    stop?.();
    if (!cfg?.wechatReady) { wxPane.replaceChildren(h('p', { class: 'muted' }, t('login.wechat_off'))); return; }
    wxPane.replaceChildren(h('p', { class: 'muted' }, t('status.loading')));
    const tk = await Api.wechatTicket().catch((e) => { fail(e); return null; });
    if (!tk) return;
    wxPane.replaceChildren(h('p', { class: 'muted' }, t('login.wechat_hint')), h('img', { class: 'qr', src: tk.qrDataUrl, alt: 'QR' }));
    stop = poll(async () => {
      const r = await Api.pollTicket(tk.ticket);
      if (r.status === 'done') { onDone(); return true; }
      if (r.status === 'expired') { void loadQr(); return true; }
      return false;
    }, 2000, 9 * 60000, () => void loadQr());
  };

  const tabs = h('div', { class: 'tabs' });
  const panel = h('div');
  const show = (i: number) => {
    [...tabs.children].forEach((b, j) => b.classList.toggle('on', i === j));
    panel.replaceChildren(i === 0 ? wxPane : emailPane);
    if (i === 0) void loadQr(); else stop?.();
  };
  tabs.append(h('button', { class: 'tab', onclick: () => show(0) }, t('login.wechat')), h('button', { class: 'tab', onclick: () => show(1) }, t('login.email')));
  show(cfg?.wechatReady && getLang() === 'zh' ? 0 : 1);
  return h('section', { class: 'card login' }, h('h2', {}, t('login.title')), tabs, panel, status);
}
