import raw from './trans.json';
import type { Lang } from '../../../shared/types';

export type TransKey = keyof typeof raw;

// 后端唯一文案出口：语言由调用方按请求头或账号设置传入，不存全局「当前语言」
export function t(lang: Lang, key: TransKey, params?: Record<string, string | number>): string {
  const e = raw[key];
  if (!e) throw new Error(`t: unknown key=${String(key)}`);
  const s = e[lang] ?? e.zh;
  return params ? s.replace(/\{(\w+)\}/g, (_m, k) => String(params[k] ?? `{${k}}`)) : s;
}

export function langOf(acceptLanguage: string | undefined): Lang {
  return /^\s*zh/i.test(acceptLanguage ?? '') || !acceptLanguage ? 'zh' : 'en';
}
