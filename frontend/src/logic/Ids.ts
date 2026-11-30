// 前端生成幂等键：同一次下单意图重试用同一个键
export function idemKey(prefix: string): string {
  return `${prefix}:${crypto.randomUUID()}`;
}
