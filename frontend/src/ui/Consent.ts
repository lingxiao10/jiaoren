import { h } from './Dom';
import { t, errText } from '../i18n/trans';
import { Api, ApiError } from '../api/Api';

// OAuth 同意页：某个 AI 客户端（Claude、ChatGPT…）请求以你的身份用通知助手；上下文只来自地址栏 ?oauth=<id>
export async function consentCard(id: string): Promise<HTMLElement> {
  const info = await Api.oauthRequest(id).catch((e) => e as ApiError);
  if (info instanceof ApiError) return h('section', { class: 'card login' }, h('h2', {}, t('oauth.title_generic')), h('p', { class: 'status err' }, errText(info.code)));
  const status = h('p', { class: 'status', role: 'status' });
  const go = (allow: boolean) => async () => {
    status.textContent = t('status.sending'); status.className = 'status';
    const r = await Api.oauthDecide(id, allow).catch((e) => e as ApiError);
    if (r instanceof ApiError) { status.textContent = errText(r.code); status.className = 'status err'; return; }
    location.href = r.redirect;
  };
  return h('section', { class: 'card login' },
    h('h2', {}, t('oauth.title', { client: info.clientName })),
    h('p', {}, t('oauth.desc')),
    h('p', { class: 'muted' }, t('oauth.back', { host: info.redirectHost })),
    h('div', { class: 'row' }, h('button', { class: 'btn primary', onclick: go(true) }, t('oauth.allow')), h('button', { class: 'btn', onclick: go(false) }, t('oauth.deny'))),
    status);
}

export function pendingOAuth(): string | null {
  return new URLSearchParams(location.search).get('oauth');
}
