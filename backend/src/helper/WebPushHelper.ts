import fs from 'node:fs';
import path from 'node:path';
import webpush from 'web-push';
import { AppConfig } from '../config/AppConfig';

type Keys = { publicKey: string; privateKey: string };
let keys: Keys | null = null;

// 浏览器 / 手机网页推送（Web Push + VAPID）。密钥第一次用时生成，存在 data/ 下
export class WebPushHelper {
  static keys(): Keys {
    if (keys) return keys;
    if (fs.existsSync(AppConfig.VAPID_FILE)) {
      keys = JSON.parse(fs.readFileSync(AppConfig.VAPID_FILE, 'utf8')) as Keys;
    } else {
      keys = webpush.generateVAPIDKeys();
      fs.mkdirSync(path.dirname(AppConfig.VAPID_FILE), { recursive: true });
      fs.writeFileSync(AppConfig.VAPID_FILE, JSON.stringify(keys), { mode: 0o600 });
    }
    return keys;
  }

  static async send(subscription: webpush.PushSubscription, payload: object): Promise<void> {
    const k = this.keys();
    try {
      await webpush.sendNotification(subscription, JSON.stringify(payload), {
        vapidDetails: { subject: AppConfig.PUBLIC_BASE, publicKey: k.publicKey, privateKey: k.privateKey },
        TTL: 86400,
        timeout: 12000,
        ...(AppConfig.PROXY ? { proxy: AppConfig.PROXY } : {}),
      });
    } catch (e) {
      // 带上推送服务返回的状态码和正文，410/404 表示订阅已失效（由调用方停用）
      const w = e as { statusCode?: number; body?: string; message?: string };
      throw new Error(`HTTP ${w.statusCode ?? '?'} ${String(w.body ?? w.message ?? '').slice(0, 200)}`);
    }
  }
}
