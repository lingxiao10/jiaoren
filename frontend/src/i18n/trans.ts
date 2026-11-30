import raw from './trans.json';

export type Lang = keyof (typeof raw)[keyof typeof raw]; // 'zh' | 'en'
export type TransKey = keyof typeof raw; // key 写错 → 编译期报错
let lang: Lang = (localStorage.getItem('lang') as Lang) || (navigator.language.startsWith('zh') ? 'zh' : 'en');
export function getLang(): Lang { return lang; }
export function setLang(next: Lang): void {
  if (!next) throw new Error(`setLang: invalid lang=${next}`);
  lang = next;
  localStorage.setItem('lang', next);
  document.documentElement.lang = next;
  window.dispatchEvent(new CustomEvent('langchange'));
}
export function t(key: TransKey, params?: Record<string, string | number>): string {
  const e = raw[key];
  if (!e) throw new Error(`t: unknown key=${String(key)}`);
  const s = e[lang] ?? e.zh;
  return params ? s.replace(/\{(\w+)\}/g, (_m, k) => String(params[k] ?? `{${k}}`)) : s;
}
export function errText(code: string): string {
  const key = ('err.' + code) as TransKey;
  return key in raw ? t(key) : t('err.INTERNAL');
}
