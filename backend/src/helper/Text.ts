// 纯文本工具：HTML 转义、按字符截断（中文按字算）
export class Text {
  static escape(s: string): string {
    return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
  }
  static cut(s: string, n: number): string {
    const chars = Array.from(s);
    return chars.length <= n ? s : chars.slice(0, n - 1).join('') + '…';
  }
  static isCode6(s: string): boolean {
    return /^\d{6}$/.test(s);
  }
  static isEmail(s: string): boolean {
    return /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,24}$/.test(s);
  }
}
