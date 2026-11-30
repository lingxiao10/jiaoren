import express from 'express';
import { HttpJson } from '../helper/HttpJson';
import { LimitConfig } from '../config/AppConfig';
import { Account } from '../logic_realize/Account';
import { Message } from '../logic_realize/Message';

// 给 AI / 脚本调用的 REST 接口（MCP 之外的另一个入口，Claude Code hooks、shell 脚本都能直接 curl）
export function agentRoutes(app: express.Express): void {
  app.post('/api/v1/notify', HttpJson.wrap('api.notify', (req) => {
    const account = Account.byApiKey(HttpJson.apiKey(req));
    return Message.create(account, { kind: 'notice', title: req.body?.title, body: req.body?.body, source: String(req.body?.source ?? 'api') });
  }));

  app.post('/api/v1/ask', HttpJson.wrap('api.ask', async (req, res) => {
    const account = Account.byApiKey(HttpJson.apiKey(req));
    const msg = await Message.create(account, {
      kind: 'question', title: req.body?.title ?? req.body?.question, body: req.body?.body ?? req.body?.details,
      options: req.body?.options, questions: req.body?.questions, source: String(req.body?.source ?? 'api'),
    });
    const wait = Math.min(Number(req.body?.wait_seconds ?? 0) || 0, LimitConfig.REST_WAIT_MAX_S);
    return Message.get(account.id, msg.id, wait * 1000, abortOn(res));
  }));

  app.get('/api/v1/messages/:id', HttpJson.wrap('api.message', (req, res) => {
    const account = Account.byApiKey(HttpJson.apiKey(req));
    const wait = Math.min(Number(req.query.wait ?? 0) || 0, LimitConfig.REST_WAIT_MAX_S);
    return Message.get(account.id, String(req.params.id), wait * 1000, abortOn(res));
  }));

  // Server酱风格的极简入口：GET/POST /send/<key>?title=...&desp=...，一行 curl 就能用
  const send = HttpJson.wrap('api.send', (req) => {
    const p = { ...(req.query as Record<string, unknown>), ...(req.body ?? {}) };
    return Message.create(Account.byApiKey(String(req.params.key)), {
      kind: 'notice', title: p.title ?? p.text, body: p.desp ?? p.body ?? '', source: 'send',
    });
  });
  app.get('/send/:key', send);
  app.post('/send/:key', send);
}

function abortOn(res: express.Response): AbortSignal {
  const ctl = new AbortController();
  res.on('close', () => ctl.abort());
  return ctl.signal;
}
