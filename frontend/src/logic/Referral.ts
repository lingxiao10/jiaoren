// 邀请码只跟着当前窗口走（sessionStorage）：从带 ?ref= 的链接进来，登录后结算一次就清掉
const KEY = 'jr_ref';
export function captureRef(): void {
  const ref = new URLSearchParams(location.search).get('ref');
  if (ref) sessionStorage.setItem(KEY, ref.slice(0, 16));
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
