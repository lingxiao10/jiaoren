import express from 'express';
import { z } from 'zod';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { HttpJson } from '../helper/HttpJson';
import { Logger } from '../helper/Logger';
import { AppConfig, LimitConfig } from '../config/AppConfig';
import { Account } from '../logic_realize/Account';
import { Message } from '../logic_realize/Message';
import { OAuth } from '../logic_realize/OAuth';
import type { AccountRow } from '../logic_struct/AccountStruct';
import type { MessageView } from '../../../shared/types';

const SIGNUP = `${AppConfig.PUBLIC_BASE}/app`;
type Extra = { signal: AbortSignal; _meta?: { progressToken?: string | number }; sendNotification: (n: never) => Promise<void> };

// 远程 MCP（Streamable HTTP，无状态）：initialize / tools/list 不需要 key（目录站和检查器可以直接看到工具），
// 真正调用工具时才要 key——放在 Authorization: Bearer 或 URL 的 ?key= 里
export function mcpRoute(app: express.Express): void {
  app.post('/mcp', async (req, res) => {
    const key = HttpJson.apiKey(req);
    const account = key ? safeAccount(key) : null;
    // 两级鉴权：只读的发现请求（initialize / tools/list / ping / 通知）不要凭据，目录站和 Glama 才能收录、评分；
    // 真正干活（调工具）必须有凭据，否则按 MCP 授权规范回 401 + WWW-Authenticate，客户端 SDK 据此走 OAuth
    if (!account && !(!key && isDiscoveryOnly(req.body))) {
      res.status(401)
        .set('WWW-Authenticate', `Bearer resource_metadata="${AppConfig.PUBLIC_BASE}/.well-known/oauth-protected-resource"${key ? ', error="invalid_token"' : ''}`)
        .json({ jsonrpc: '2.0', error: { code: -32001, message: `Authentication required. Sign in via OAuth, or get a free API key at ${SIGNUP} and send it as Authorization: Bearer <key> (or ?key=).` }, id: null });
      return;
    }
    const server = buildServer(account, true, String(req.headers['user-agent'] ?? '').slice(0, 60));
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
    res.on('close', () => { void transport.close(); void server.close(); });
    try {
      await server.connect(transport);
      await transport.handleRequest(req, res, req.body);
    } catch (e) {
      Logger.error('mcp', (e as Error).stack ?? String(e));
      if (!res.headersSent) res.status(500).json({ jsonrpc: '2.0', error: { code: -32603, message: 'Internal error' }, id: null });
    }
  });
  const notAllowed = (_req: express.Request, res: express.Response) => {
    res.status(405).set('Allow', 'POST').json({ jsonrpc: '2.0', error: { code: -32000, message: 'Method not allowed. This is a stateless Streamable HTTP endpoint: use POST.' }, id: null });
  };
  app.get('/mcp', notAllowed);
  app.delete('/mcp', notAllowed);
}

const DISCOVERY = new Set(['initialize', 'tools/list', 'ping', 'resources/list', 'prompts/list']);
function isDiscoveryOnly(body: unknown): boolean {
  const msgs = Array.isArray(body) ? body : [body];
  return msgs.length > 0 && msgs.every((m) => {
    const method = String((m as { method?: unknown })?.method ?? '');
    return DISCOVERY.has(method) || method.startsWith('notifications/');
  });
}

function safeAccount(key: string): AccountRow | null {
  try {
    if (key.startsWith('jra_')) return OAuth.accountOfAccessToken(key);
    return Account.byApiKey(key);
  } catch {
    return null;
  }
}

function text(s: string, isError = false) {
  return { content: [{ type: 'text' as const, text: s }], ...(isError ? { isError: true } : {}) };
}

function describe(m: MessageView): string {
  const lines = [`id: ${m.id}`, `status: ${m.status}`, `delivered_via: ${m.channel ?? 'none'}`];
  if (m.deliveryError && !m.channel) lines.push(`delivery_error: ${m.deliveryError}`);
  if (m.replies.length === 0 && m.kind === 'question') lines.push('reply: (none yet) — call get_reply with this id later to check again.');
  m.replies.forEach((r, i) => {
    lines.push(`reply_${i + 1}_at: ${new Date(r.createdAt).toISOString()}`);
    r.answers.forEach((a) => lines.push(`answer[${a.id}]: ${[...a.selected, a.text].filter(Boolean).join(' | ')}`));
    if (r.text) lines.push(`reply_${i + 1}_text: ${r.text}`);
  });
  return lines.join('\n');
}

// 长等待期间每 20 秒发一次进度通知，避免客户端把长时间没动静的调用当成超时
async function waitWithProgress(accountId: string, id: string, seconds: number, extra: Extra): Promise<MessageView> {
  const token = extra._meta?.progressToken;
  let n = 0;
  const timer = token === undefined ? null : setInterval(() => {
    n++;
    void extra.sendNotification({ method: 'notifications/progress', params: { progressToken: token, progress: n, message: 'waiting for the human to reply' } } as never).catch(() => undefined);
  }, 20000);
  try {
    return await Message.get(accountId, id, seconds * 1000, extra.signal);
  } finally {
    if (timer) clearInterval(timer);
  }
}

export function buildServer(account: AccountRow | null, keyGiven: boolean, ua: string): McpServer {
  const server = new McpServer(
    { name: 'jiaoren', title: '通知助手 · TaskPing', version: '0.2.1', websiteUrl: AppConfig.PUBLIC_BASE } as never,
    { instructions: 'TaskPing lets you reach the human who owns this API key on their phone (WeChat or email). Use notify for status updates the human should see while away from the computer; use ask when you need a decision, an approval before a risky or irreversible step, or information only the human has. Keep titles short (they show on the lock screen) and put details in body.' },
  );
  const need = () => text(keyGiven
    ? `Invalid TaskPing API key. Check the key at ${SIGNUP}`
    : `No TaskPing API key. The human must sign up at ${SIGNUP} (free), copy the key, and add it to this MCP server config (Authorization: Bearer <key>, or ?key=<key> in the URL).`, true);
  const source = `mcp ${ua}`.trim();
  const clampWait = (w: number | undefined) => Math.min(Math.max(w ?? LimitConfig.WAIT_DEFAULT_S, 0), LimitConfig.WAIT_MAX_S);

  server.registerTool('notify', {
    title: 'Notify your human',
    description: 'Send a push notification to your human (the owner of this API key) on WeChat or email, e.g. when a long task finishes, fails, or needs attention while they are away from the computer. Returns immediately; does not wait for a reply. 任务完成时，将结果发送给绑定的用户。',
    inputSchema: {
      title: z.string().min(1).max(LimitConfig.TITLE_MAX).describe('Short headline shown in the push notification (keep under ~20 Chinese chars / 40 latin chars)'),
      body: z.string().max(LimitConfig.BODY_MAX).optional().describe('Details, plain text or Markdown'),
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
  }, async (args) => {
    if (!account) return need();
    const m = await Message.create(account, { kind: 'notice', title: args.title, body: args.body, source });
    return text(describe(m), m.status === 'failed');
  });

  server.registerTool('ask', {
    title: 'Ask your human and wait for the answer',
    description: 'Ask your human a question on their phone (WeChat or email) and wait for the answer. Use it for approvals before risky or irreversible actions, choosing between options, or information only the human has. Never ask for passwords or secrets. Waits up to wait_seconds (default 120, max 290); if there is no answer yet it returns status "sent" with an id — keep working on something else and call get_reply later. 向用户提问并等待回复（可给选项）。',
    inputSchema: {
      question: z.string().min(1).max(LimitConfig.TITLE_MAX).describe('The question, short (shown in the push notification)'),
      details: z.string().max(LimitConfig.BODY_MAX).optional().describe('Context the human needs to answer: what you did, what you propose, risks'),
      options: z.array(z.string().min(1).max(LimitConfig.OPTION_MAX)).max(LimitConfig.OPTIONS_MAX).optional().describe('Choices for a single-choice answer, e.g. ["Approve", "Reject"]. The human can still add a free-text note.'),
      questions: z.array(z.object({
        id: z.string().max(40),
        type: z.enum(['single', 'multiple', 'text']),
        prompt: z.string().max(300),
        options: z.array(z.string().max(LimitConfig.OPTION_MAX)).max(LimitConfig.OPTIONS_MAX).optional(),
      })).max(LimitConfig.QUESTIONS_MAX).optional().describe('Advanced: a small form with several questions (overrides options)'),
      wait_seconds: z.number().int().min(0).max(LimitConfig.WAIT_MAX_S).optional().describe('How long to block waiting for the answer (default 120)'),
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
  }, async (args, extra) => {
    if (!account) return need();
    const m = await Message.create(account, { kind: 'question', title: args.question, body: args.details, options: args.options, questions: args.questions, source });
    if (m.status === 'failed') return text(describe(m), true);
    return text(describe(await waitWithProgress(account.id, m.id, clampWait(args.wait_seconds), extra as unknown as Extra)));
  });

  server.registerTool('get_reply', {
    title: 'Check for the human’s reply',
    description: 'Get the status and replies of a message sent earlier with ask or notify, optionally waiting for a reply (wait_seconds, default 120, max 290). 查看或等待用户对之前消息的回复。',
    inputSchema: {
      id: z.string().min(1).max(60).describe('The id returned by ask or notify'),
      wait_seconds: z.number().int().min(0).max(LimitConfig.WAIT_MAX_S).optional(),
    },
    annotations: { readOnlyHint: true, openWorldHint: true },
  }, async (args, extra) => {
    if (!account) return need();
    return text(describe(await waitWithProgress(account.id, args.id, clampWait(args.wait_seconds), extra as unknown as Extra)));
  });

  return server;
}
