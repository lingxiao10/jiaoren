import { h, copyText } from './Dom';
import { t } from '../i18n/trans';
import { snippets } from '../logic/Snippets';

// 各家工具的接入片段（官网和控制台共用；控制台里 key 已自动填好）
export function installBlock(key: string): HTMLElement {
  const s = snippets(key, t('install.rules_text'));
  const code = (text: string) => {
    const btn = h('button', { class: 'btn ghost sm copy' }, t('btn.copy'));
    btn.addEventListener('click', () => void copyText(text, btn, t('btn.copied'), t('btn.copy')));
    return h('div', { class: 'code' }, h('pre', {}, text), btn);
  };
  const tabs: Array<[string, HTMLElement]> = [
    ['Codex', h('div', {}, h('p', {}, t('install.codex')), code(s.codex))],
    ['Kilo Code', h('div', {}, h('p', {}, t('install.kilo')), code(s.kilo))],
    ['Claude.ai / ChatGPT', h('div', {}, h('p', {}, t('install.connector')), code(s.connector))],
    ['Claude Code', h('div', {}, h('p', {}, t('install.claude')), code(s.claude), h('p', {}, t('install.hooks')), code(s.hooks))],
    ['Cursor', h('div', {}, h('p', {}, t('install.cursor')), h('p', {}, h('a', { class: 'btn primary sm', href: s.cursorLink }, t('install.cursor_btn'))), code(s.cursor))],
    ['VS Code', h('div', {}, h('p', {}, t('install.vscode')), code(s.vscode))],
    ['Cherry Studio / Cline / Trae', h('div', {}, h('p', {}, t('install.other')), code(s.other))],
    ['curl', h('div', {}, h('p', {}, t('install.curl')), code(s.curl))],
  ];
  const panel = h('div', { class: 'tab-panel' });
  const bar = h('div', { class: 'tabs', role: 'tablist' });
  const select = (i: number) => {
    panel.replaceChildren(tabs[i][1]);
    [...bar.children].forEach((b, j) => b.classList.toggle('on', i === j));
  };
  tabs.forEach(([name], i) => bar.append(h('button', { class: 'tab', role: 'tab', onclick: () => select(i) }, name)));
  select(0);
  return h('div', { class: 'install' }, bar, panel, h('p', { class: 'muted' }, t('install.rules')), code(s.rules));
}
