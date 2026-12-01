import { h, mount, fmtTime, copyText } from './Dom';
import { header } from './Header';
import { renderMarkdown } from './Markdown';
import { t, errText } from '../i18n/trans';
import { Api, ApiError } from '../api/Api';
import type { Answer, QuestionItem, ReplyPageView } from '../../../shared/types';

// 回复页（手机微信里打开）：题目、选项、补充说明，提交后 AI 立刻拿到；不需要登录，链接本身不可猜
export async function renderReply(root: HTMLElement, token: string): Promise<void> {
  mount(root, header(), h('main', { class: 'reply' }, h('p', { class: 'muted' }, t('status.loading'))));
  const page = await Api.reply(token).catch((e) => e as ApiError);
  if (page instanceof ApiError) {
    mount(root, header(), h('main', { class: 'reply' }, h('p', { class: 'status err' }, errText(page.code))));
    return;
  }
  draw(root, token, page, false);
}

function draw(root: HTMLElement, token: string, page: ReplyPageView, justSent: boolean): void {
  const forms = page.questions.map(question);
  const text = h('textarea', { rows: '3', placeholder: page.questions.length ? t('reply.custom') : t('reply.placeholder') }) as HTMLTextAreaElement;
  const status = h('p', { class: 'status', role: 'status' });
  const submit = h('button', { class: 'btn primary block' }, t('btn.submit')) as HTMLButtonElement;
  submit.addEventListener('click', async () => {
    submit.disabled = true;
    status.textContent = t('status.sending'); status.className = 'status';
    const answers = forms.map((f) => f.read()).filter((a): a is Answer => a !== null);
    const next = await Api.sendReply(token, text.value, answers).catch((e) => e as ApiError);
    submit.disabled = false;
    if (next instanceof ApiError) { status.textContent = errText(next.code); status.className = 'status err'; return; }
    draw(root, token, next, true);
  });
  const forward = h('button', { class: 'btn block' }, t('reply.forward'));
  forward.addEventListener('click', async () => {
    const url = location.href;
    if (navigator.share) { await navigator.share({ title: page.title, text: t('reply.forward_text'), url }).catch(() => undefined); return; }
    await copyText(url, forward, t('reply.forward_copied'), t('reply.forward'));
  });
  const history = page.replies.map((r) => h('div', { class: 'done-reply' },
    h('p', { class: 'muted small' }, t('reply.answered_at', { time: fmtTime(r.createdAt) })),
    h('p', {}, [...r.answers.flatMap((a) => [...a.selected, a.text]), r.text].filter(Boolean).join(' · '))));
  mount(root, header(), h('main', { class: 'reply' },
    h('p', { class: 'eyebrow' }, t('reply.title')),
    h('h1', {}, page.title),
    h('p', { class: 'muted small' }, t('reply.from', { source: page.source ?? 'AI', time: fmtTime(page.createdAt) })),
    page.body ? renderMarkdown(page.body) : null,
    justSent ? h('p', { class: 'status ok' }, t('reply.done')) : null,
    ...history,
    page.replies.length ? h('p', { class: 'muted' }, t('reply.more')) : null,
    ...forms.map((f) => f.el), text, submit, status, forward,
    h('a', { class: 'powered', href: `/?from=reply${page.refCode ? '&ref=' + encodeURIComponent(page.refCode) : ''}` }, t('reply.powered')),
  ));
}

function question(q: QuestionItem): { el: HTMLElement; read: () => Answer | null } {
  if (q.type === 'text') {
    const ta = h('textarea', { rows: '2' }) as HTMLTextAreaElement;
    return { el: h('fieldset', {}, h('legend', {}, q.prompt), ta), read: () => (ta.value.trim() ? { id: q.id, selected: [], text: ta.value.trim() } : null) };
  }
  const type = q.type === 'multiple' ? 'checkbox' : 'radio';
  const inputs = (q.options ?? []).map((o) => {
    const input = h('input', { type, name: 'q_' + q.id, value: o }) as HTMLInputElement;
    return { input, el: h('label', { class: 'opt' }, input, h('span', {}, o)) };
  });
  return {
    el: h('fieldset', {}, q.prompt ? h('legend', {}, q.prompt) : null, ...inputs.map((i) => i.el)),
    read: () => {
      const selected = inputs.filter((i) => i.input.checked).map((i) => i.input.value);
      return selected.length ? { id: q.id, selected, text: '' } : null;
    },
  };
}
