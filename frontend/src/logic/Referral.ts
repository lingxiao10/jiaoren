// 邀请码只跟着当前窗口走（sessionStorage）：从带 ?ref= 的链接进来，登录后结算一次就清掉
const KEY = 'jr_ref';
const SRC = 'jr_src';
export function captureRef(): void {
  const q = new URLSearchParams(location.search);
  const ref = q.get('ref');
  if (ref) sessionStorage.setItem(KEY, ref.slice(0, 16));
  const src = [q.get('utm_source'), q.get('utm_campaign') ?? q.get('from')].filter(Boolean).join(':');
  if (src && !sessionStorage.getItem(SRC)) sessionStorage.setItem(SRC, src.slice(0, 60));
  if (!sessionStorage.getItem(SRC) && document.referrer && !document.referrer.startsWith(location.origin)) {
    sessionStorage.setItem(SRC, 'ref:' + new URL(document.referrer).hostname);
  }
}
export function pendingSource(): string | null {
  return sessionStorage.getItem(SRC);
}
export function clearSource(): void {
  sessionStorage.removeItem(SRC);
}
export function pendingRef(): string | null {
  return sessionStorage.getItem(KEY);
}
export function clearRef(): void {
  sessionStorage.removeItem(KEY);
}
export function inviteUrl(code: string): string {
  return `${location.origin}/?ref=${encodeURIComponent(code)}`;
}
