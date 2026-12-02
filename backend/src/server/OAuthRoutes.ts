import express from 'express';
import { HttpJson } from '../helper/HttpJson';
import { AppError } from '../helper/AppError';
import { AppConfig } from '../config/AppConfig';
import { Auth } from '../logic_realize/Auth';
import { OAuth } from '../logic_realize/OAuth';

const B = AppConfig.PUBLIC_BASE;

// MCP 授权（OAuth 2.1 + PKCE + 动态注册）：给 Claude.ai、ChatGPT 这类只认 OAuth 的客户端用；API key 方式照旧
export function oauthRoutes(app: express.Express): void {
  // 远程客户端在浏览器或别的域名里发起，开放跨域；返回 401 时要能读到 WWW-Authenticate
  app.use(['/mcp', '/oauth', '/.well-known'], (req, res, next) => {
    res.set({
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Authorization, Content-Type, Mcp-Session-Id, Mcp-Protocol-Version, X-Api-Key',
      'Access-Control-Expose-Headers': 'WWW-Authenticate, Mcp-Session-Id',
    });
    if (req.method === 'OPTIONS') { res.status(204).end(); return; }
    next();
  });

  const resource = (_req: express.Request, res: express.Response) => {
    res.json({ resource: `${B}/mcp`, authorization_servers: [B], bearer_methods_supported: ['header'], scopes_supported: ['jiaoren'], resource_documentation: `${B}/llms.txt` });
  };
  app.get('/.well-known/oauth-protected-resource', resource);
  app.get('/.well-known/oauth-protected-resource/mcp', resource);

  const server = (_req: express.Request, res: express.Response) => {
    res.json({
      issuer: B,
      authorization_endpoint: `${B}/oauth/authorize`,
      token_endpoint: `${B}/oauth/token`,
      registration_endpoint: `${B}/oauth/register`,
      response_types_supported: ['code'],
      grant_types_supported: ['authorization_code', 'refresh_token'],
      code_challenge_methods_supported: ['S256'],
      token_endpoint_auth_methods_supported: ['none'],
      scopes_supported: ['jiaoren'],
    });
  };
  app.get('/.well-known/oauth-authorization-server', server);
  app.get('/.well-known/oauth-authorization-server/mcp', server);

  app.post('/oauth/register', HttpJson.oauth('oauth.register', (req, res) => {
    const c = OAuth.register(req.body?.client_name, req.body?.redirect_uris);
    res.status(201);
    return {
      client_id: c.id, client_name: c.name, redirect_uris: JSON.parse(c.redirect_uris_json), client_id_issued_at: Math.floor(c.created_at / 1000),
      token_endpoint_auth_method: 'none', grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'],
    };
  }));

  // 落一张待同意的请求，交给 /app 页面：没登录先登录，登录后显示「允许 / 拒绝」
  app.get('/oauth/authorize', HttpJson.oauth('oauth.authorize', (req, res) => {
    const q = req.query as Record<string, string | undefined>;
    const id = OAuth.begin({
      clientId: String(q.client_id ?? ''), redirectUri: String(q.redirect_uri ?? ''), codeChallenge: String(q.code_challenge ?? ''),
      method: String(q.code_challenge_method ?? ''), state: q.state ? String(q.state) : null, responseType: String(q.response_type ?? ''),
    });
    if (q.prompt === 'none') { res.redirect(OAuth.silent(id)); return; }
    res.redirect(`/app?oauth=${encodeURIComponent(id)}`);
  }));

  app.post('/oauth/token', express.urlencoded({ extended: false }), HttpJson.oauth('oauth.token', (req) => {
    const b = req.body ?? {};
    if (b.grant_type === 'authorization_code') return OAuth.exchangeCode(String(b.client_id ?? ''), String(b.code ?? ''), String(b.redirect_uri ?? ''), String(b.code_verifier ?? ''));
    if (b.grant_type === 'refresh_token') return OAuth.refresh(String(b.client_id ?? ''), String(b.refresh_token ?? ''));
    throw new AppError('unsupported_grant_type', 400, `oauth.token: grant_type=${String(b.grant_type)}`);
  }));

  app.get('/api/oauth/request/:id', HttpJson.wrap('oauth.describe', (req) => OAuth.describe(String(req.params.id))));
  app.post('/api/oauth/decide', HttpJson.wrap('oauth.decide', (req) => {
    const me = Auth.requireSession(HttpJson.cookie(req, 'jr_sid'));
    return { redirect: OAuth.decide(String(req.body?.id ?? ''), me, req.body?.allow === true) };
  }));
}
