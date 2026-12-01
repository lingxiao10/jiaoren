// 进程内滑动窗口限流（防止接口被拿来批量骚扰，例如往任意邮箱发验证码）；重启清零即可接受
const hits = new Map<string, number[]>();

export class RateLimit {
  static allow(key: string, limit: number, windowMs: number): boolean {
    const now = Date.now();
    const list = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
    if (list.length >= limit) { hits.set(key, list); return false; }
    list.push(now);
    hits.set(key, list);
    return true;
  }
}
