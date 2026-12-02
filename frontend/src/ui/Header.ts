import { h } from './Dom';
import { t, getLang, setLang } from '../i18n/trans';
import { currentTheme, setTheme } from '../logic/Theme';

// 顶栏：品牌 + 右上角语言与主题切换（即时生效，不刷新）
export function header(extra: Node[] = []): HTMLElement {
  const themeBtn = h('button', { class: 'btn ghost sm', onclick: () => {
    setTheme(currentTheme() === 'dark' ? 'light' : 'dark');
    themeBtn.textContent = currentTheme() === 'dark' ? t('theme.light') : t('theme.dark');
  } }, currentTheme() === 'dark' ? t('theme.light') : t('theme.dark'));
  const langBtn = h('button', { class: 'btn ghost sm', onclick: () => setLang(getLang() === 'zh' ? 'en' : 'zh') }, t('lang.switch'));
  return h('header', { class: 'top' },
    h('a', { class: 'brand', href: '/' }, h('span', { class: 'logo' }, '✓'), h('span', {}, t('brand.name')), h('small', {}, t('brand.tagline'))),
    h('nav', { class: 'top-actions' }, ...extra, langBtn, themeBtn),
  );
}
