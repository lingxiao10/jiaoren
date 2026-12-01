import { h, mount } from './Dom';
import { header } from './Header';
import { t, errText } from '../i18n/trans';
import { Api, ApiError } from '../api/Api';
import { pushState, subscribe } from '../logic/Push';

// 手机或电脑浏览器扫码后打开：一键开启推送；iPhone 先提示添加到主屏幕
export async function renderSubscribe(root: HTMLElement, ticket: string): Promise<void> {
  const info = await Api.subInfo(ticket).catch((e) => e as ApiError);
  const main = h('main', { class: 'reply' }, h('p', { class: 'eyebrow' }, t('sub.eyebrow')), h('h1', {}, t('sub.title')));
  mount(root, header(), main);
  if (info instanceof ApiError) { main.append(h('p', { class: 'status err' }, errText(info.code))); return; }
  const state = pushState();
  if (state === 'ios-install') { main.append(h('p', {}, t('sub.ios'))); return; }
  if (state === 'unsupported') { main.append(h('p', { class: 'status err' }, t('sub.unsupported'))); return; }
  const status = h('p', { class: 'status', role: 'status' });
  const btn = h('button', { class: 'btn primary block' }, t('sub.enable')) as HTMLButtonElement;
  btn.addEventListener('click', async () => {
    btn.disabled = true;
    status.textContent = t('status.sending'); status.className = 'status';
    const r = await subscribe(ticket, info.vapidPublicKey).catch((e) => (e instanceof ApiError ? e : new ApiError('PUSH_FAILED', 0)));
    if (r === 'ok') { status.textContent = t('sub.done'); status.className = 'status ok'; btn.remove(); return; }
    btn.disabled = false;
    status.textContent = r === 'denied' ? t('sub.denied') : errText(r.code);
    status.className = 'status err';
  });
  main.append(h('p', {}, t('sub.desc')), btn, status);
}
