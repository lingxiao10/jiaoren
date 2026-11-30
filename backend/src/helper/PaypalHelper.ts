import { PayCredentials } from './PayCredentials';

// PayPal Orders v2 API（REST），与飞写 PaypalHelper 同一实现，只做 HTTP 细节
export class PaypalHelper {
  private static _tokenCache: { token: string; expiresAt: number } | null = null;

  static isConfigured(): boolean {
    const c = PayCredentials.paypal();
    return Boolean(c.clientId && c.clientSecret);
  }

  static async getAccessToken(): Promise<string> {
    if (!this.isConfigured()) throw new Error('PAYMENT_NOT_CONFIGURED:paypal');
    const cached = this._tokenCache;
    if (cached && cached.expiresAt > Date.now() + 5000) return cached.token;
    const c = PayCredentials.paypal();
    const basic = Buffer.from(`${c.clientId}:${c.clientSecret}`).toString('base64');
    const resp = await fetch(`${c.apiBase}/v1/oauth2/token`, {
      method: 'POST',
      headers: { Authorization: `Basic ${basic}`, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'grant_type=client_credentials',
      signal: AbortSignal.timeout(10000),
    });
    const data = (await resp.json()) as { access_token?: string; expires_in?: number; error_description?: string };
    if (!resp.ok || !data.access_token) throw new Error(`PAYPAL_AUTH_ERROR:${resp.status}:${data.error_description ?? ''}`);
    this._tokenCache = { token: data.access_token, expiresAt: Date.now() + Number(data.expires_in ?? 300) * 1000 };
    return data.access_token;
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  static async request(method: 'GET' | 'POST', path: string, bodyObj?: Record<string, unknown>): Promise<any> {
    const token = await this.getAccessToken();
    const resp = await fetch(`${PayCredentials.paypal().apiBase}${path}`, {
      method,
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: bodyObj ? JSON.stringify(bodyObj) : undefined,
      signal: AbortSignal.timeout(15000),
    });
    const text = await resp.text();
    const data = text ? JSON.parse(text) : {};
    if (!resp.ok) throw new Error(`PAYPAL_API_ERROR:${resp.status}:${data.message ?? text}`);
    return data;
  }
}
