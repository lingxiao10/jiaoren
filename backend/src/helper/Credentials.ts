import fs from 'node:fs';
import { AppConfig } from '../config/AppConfig';

type Field = { field: string; value: unknown };
let cache: Record<string, Field[]> | null = null;

// 凭据来源：优先环境变量（开源部署用），其次本机凭据资料库文件；值只在内存里用，不打印
export class Credentials {
  static get(group: string, field: string): string {
    if (!cache) {
      cache = fs.existsSync(AppConfig.CREDENTIALS_FILE)
        ? (JSON.parse(fs.readFileSync(AppConfig.CREDENTIALS_FILE, 'utf8')) as { services: Record<string, Field[]> }).services
        : {};
    }
    const hit = (cache[group] ?? []).find((f) => f.field === field);
    return hit && typeof hit.value === 'string' ? hit.value : '';
  }
  static env(name: string, group: string, field: string): string {
    return process.env[name] ?? this.get(group, field);
  }
}
