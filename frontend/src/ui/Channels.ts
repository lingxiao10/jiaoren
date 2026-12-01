import { h, fmtTime } from './Dom';
import { t, getLang, errText, TransKey } from '../i18n/trans';
import { Api, ApiError } from '../api/Api';
import { poll } from '../logic/Poller';
import type { ChannelView, PublicConfigView } from '../../../shared/types';

const PASTE = ['slack', 'discord', 'feishu', 'dingtalk', 'wecom', 'bark', 'ntfy', 'webhook'] as const;

// 「消息还能发到哪」：已添加的渠道（暂停 / 测试 / 删除）+ 添加新渠道（扫码或粘贴地址）
export function channelsPanel(cfg: PublicConfigView | null): HTMLElement {
  const list = h('div', { class: 'msgs' });
  const add = h('div', { class: 'ch-add' });
  const status = h('p', { class: 'status', role: 'status' });
  const fail = (e: unknown) => { status.textContent = errText(e instanceof ApiError ? e.code : 'INTERNAL'); status.className = 'status err'; };
  const name = (k: string) => t(`ch.kind.${k}` as TransKey);

  const load = async () => {
    const items = await Api.channels().catch(() => [] as ChannelView[]);
    list.replaceChildren(...(items.length ? items.map(row) : [h('p', { class: 'muted' }, t('ch.none'))]));
  };
  const row = (c: ChannelView) => {
    const st = c.lastError ? t('ch.err', { err: c.lastError.slice(0, 80) }) : c.lastOkAt ? t('ch.ok_at', { time: fmtTime(c.lastOkAt) }) : '';
    return h('div', { class: 'msg' },
      h('div', { class: 'msg-top' }, h('span', { class: 'tag' }, name(c.kind)), h('b', {}, c.label || name(c.kind)), c.enabled ? null : h('span', { class: 'muted small' }, t('ch.paused'))),
      st ? h('div', { class: 'muted small' }, st) : null,
      h('div', { class: 'row' },
        h('button', { class: 'btn sm', onclick: async () => {
          status.textContent = t('status.sending'); status.className = 'status';
          const r = await Api.testChannel(c.id, getLang()).catch((e) => { fail(e); return null; });
          if (r) { status.textContent = r.ok ? t('dash.test.sent') : t('ch.err', { err: r.error ?? '' }); status.className = r.ok ? 'status ok' : 'status err'; }
          void load();
        } }, t('ch.test')),
        h('button', { class: 'btn ghost sm', onclick: async () => { await Api.toggleChannel(c.id, !c.enabled).catch(fail); void load(); } }, c.enabled ? t('ch.pause') : t('ch.resume')),
        h('button', { class: 'btn ghost sm', onclick: async () => { if (confirm(t('ch.delete_confirm'))) { await Api.deleteChannel(c.id).catch(fail); void load(); } } }, t('ch.delete'))));
  };

  const scan = async (kind: 'webpush' | 'telegram' | 'slack') => {
    const tk = await Api.channelTicket(kind).catch((e) => { fail(e); return null; });
    if (!tk) return;
    if (kind === 'slack') {
      window.open(tk.url, '_blank', 'noopener');
      add.replaceChildren(h('p', {}, t('ch.slack_wait')), h('p', {}, h('a', { class: 'btn primary', href: tk.url, target: '_blank', rel: 'noopener' }, t('ch.slack_btn'))));
    } else {
      add.replaceChildren(h('p', {}, t(kind === 'webpush' ? 'ch.scan_push' : 'ch.scan_tg')), h('img', { class: 'qr', src: tk.qrDataUrl, alt: 'QR' }),
        h('p', { class: 'small' }, h('a', { href: tk.url, target: '_blank', rel: 'noopener' }, t('ch.open_here'))));
    }
    poll(async () => {
      const r = await Api.channelTicketStatus(tk.ticket);
      if (r.status === 'done') { add.replaceChildren(h('p', { class: 'ok' }, '✓ ' + t('ch.added'))); void load(); return true; }
      return r.status === 'expired';
    }, 2500, 15 * 60000, () => undefined);
  };
  const paste = (kind: string) => {
    const url = h('input', { type: 'url', placeholder: t('ch.url_ph') }) as HTMLInputElement;
    const label = h('input', { placeholder: t('ch.label_ph'), maxlength: '40' }) as HTMLInputElement;
    const save = h('button', { class: 'btn primary' }, t('ch.add')) as HTMLButtonElement;
    save.addEventListener('click', async () => {
      save.disabled = true;
      const r = await Api.addChannel(kind, url.value.trim(), label.value.trim()).catch((e) => { fail(e); return null; });
      save.disabled = false;
      if (r) { add.replaceChildren(h('p', { class: 'ok' }, '✓ ' + t('ch.added'))); status.textContent = ''; void load(); }
    });
    add.replaceChildren(h('p', { class: 'muted' }, t(`ch.howto.${kind}` as TransKey)), url, h('div', { class: 'row' }, label, save));
  };

  const kinds = h('div', { class: 'tabs' },
    h('button', { class: 'tab', onclick: () => void scan('webpush') }, name('webpush')),
    cfg?.telegramBot ? h('button', { class: 'tab', onclick: () => void scan('telegram') }, name('telegram')) : null,
    ...PASTE.map((k) => h('button', { class: 'tab', onclick: () => (k === 'slack' && cfg?.slackReady ? void scan('slack') : paste(k)) }, name(k))));
  void load();
  return h('div', { class: 'channels' }, h('h3', {}, t('ch.title')), list, h('p', { class: 'muted' }, t('ch.add_hint')), kinds, add, status);
}
