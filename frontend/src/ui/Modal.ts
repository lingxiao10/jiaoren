import { h } from './Dom';
import { t } from '../i18n/trans';

// 弹窗：不点遮罩关闭；标题栏和底部按钮固定，只有内容区滚动
export function openModal(title: string, body: HTMLElement, onClose: () => void, footer: HTMLElement[] = []): { close: () => void; body: HTMLElement } {
  const close = () => { overlay.remove(); onClose(); };
  const overlay = h('div', { class: 'overlay' },
    h('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true' },
      h('div', { class: 'modal-head' }, h('h2', {}, title), h('button', { class: 'btn ghost sm', 'aria-label': t('btn.close'), onclick: () => close() }, '✕')),
      h('div', { class: 'modal-body' }, body),
      h('div', { class: 'modal-foot' }, ...footer, h('button', { class: 'btn', onclick: () => close() }, t('btn.close'))),
    ),
  );
  document.body.append(overlay);
  return { close, body };
}
