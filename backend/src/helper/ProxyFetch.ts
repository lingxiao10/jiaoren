import { fetch as ufetch, ProxyAgent } from 'undici';
import { AppConfig } from '../config/AppConfig';

let agent: ProxyAgent | null = null;

// 访问境外推送服务的统一出口：配置了代理就走代理，否则直连
export async function proxyFetch(url: string, init: { method?: string; headers?: Record<string, string>; body?: string; timeoutMs?: number } = {}): Promise<{ status: number; text: string }> {
  if (AppConfig.PROXY && !agent) agent = new ProxyAgent(AppConfig.PROXY);
  const res = await ufetch(url, {
    method: init.method ?? 'GET',
    headers: init.headers,
    body: init.body,
    signal: AbortSignal.timeout(init.timeoutMs ?? 12000),
    ...(agent ? { dispatcher: agent } : {}),
  });
  return { status: res.status, text: await res.text() };
}
