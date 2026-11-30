import crypto from 'node:crypto';

export class Ids {
  // 按时间有序的短 id：毫秒时间戳 36 进制 + 随机后缀
  static id(prefix = ''): string {
    return prefix + Date.now().toString(36) + crypto.randomBytes(5).toString('hex');
  }
  // 不可猜的令牌（回复链接、会话、票据）
  static token(bytes = 24): string {
    return crypto.randomBytes(bytes).toString('base64url');
  }
  static apiKey(): string {
    return 'jr_' + crypto.randomBytes(20).toString('base64url');
  }
  static refCode(): string {
    return crypto.randomBytes(4).toString('hex');
  }
  static digits(n: number): string {
    let s = '';
    for (let i = 0; i < n; i++) s += crypto.randomInt(0, 10).toString();
    return s;
  }
}
