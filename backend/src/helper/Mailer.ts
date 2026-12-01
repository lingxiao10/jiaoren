import { Credentials } from './Credentials';
import { MailConfig } from '../config/AppConfig';

// 邮件出口（Resend），只做 HTTP 细节
export class Mailer {
  static isConfigured(): boolean {
    return Boolean(Credentials.env('JIAOREN_RESEND_API_KEY', 'resend', 'EmailNotifyConfig.resendApiKey'));
  }

  static async send(to: string, subject: string, html: string, text: string): Promise<string> {
    const key = Credentials.env('JIAOREN_RESEND_API_KEY', 'resend', 'EmailNotifyConfig.resendApiKey');
    if (!key) throw new Error('MAIL_NOT_CONFIGURED');
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: MailConfig.FROM, to: [to], subject, html, text }),
      signal: AbortSignal.timeout(15000),
    });
    const data = (await res.json()) as { id?: string; message?: string };
    if (!res.ok || !data.id) throw new Error(`MAIL_SEND_FAIL:${res.status}:${data.message ?? ''}`);
    return data.id;
  }
}
