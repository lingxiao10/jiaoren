import crypto from 'node:crypto';

export class Hash {
  static sha256(s: string): string {
    return crypto.createHash('sha256').update(s, 'utf8').digest('hex');
  }
  static equal(a: string, b: string): boolean {
    const x = Buffer.from(a);
    const y = Buffer.from(b);
    return x.length === y.length && crypto.timingSafeEqual(x, y);
  }
}
