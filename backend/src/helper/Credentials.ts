import fs from 'node:fs';
import { AppConfig } from '../config/AppConfig';

type Field = { field: string; value: unknown };
let cache: Record<string, Field[]> | null = null;

// 读本机凭据资料库（与飞写同一套公众号、商户号、PayPal、Resend 凭据），值只在内存里用，不打印
export class Credentials {
  static get(group: string, field: string): string {
    if (!cache) {
      const raw = JSON.parse(fs.readFileSync(AppConfig.CREDENTIALS_FILE, 'utf8')) as { services: Record<string, Field[]> };
      cache = raw.services;
    }
    const hit = (cache[group] ?? []).find((f) => f.field === field);
    return hit && typeof hit.value === 'string' ? hit.value : '';
  }
  static env(name: string, group: string, field: string): string {
    return process.env[name] ?? this.get(group, field);
  }
}
