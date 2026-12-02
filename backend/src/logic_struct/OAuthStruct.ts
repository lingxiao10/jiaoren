import { AppError } from '../helper/AppError';
import { Account } from '../logic_realize/Account';
import type { AccountRow } from './AccountStruct';

export interface OAuthClientRow { id: string; name: string; redirect_uris_json: string; created_at: number }
export interface OAuthRequestRow {
  id: string; client_id: string; redirect_uri: string; code_challenge: string; state: string | null;
  account_id: string | null; code_hash: string | null; status: 'pending' | 'approved' | 'used' | 'denied';
  created_at: number; expires_at: number;
}
export interface TokenPair { access_token: string; token_type: 'Bearer'; expires_in: number; refresh_token: string; scope: string }

// MCP OAuth 2.1 骨架：动态注册 → 授权请求（用户在 /app 登录后同意）→ 授权码 + PKCE 换令牌 → 刷新。
// 唯一可写 oauth_client / oauth_request / oauth_token 的模块
export class OAuthStruct {
  static register(name: unknown, redirectUris: unknown): OAuthClientRow {
    const uris = this._validRedirects(redirectUris);
    if (uris.length === 0) throw new AppError('invalid_redirect_uri', 400, `OAuth.register: no valid redirect_uris, got=${JSON.stringify(redirectUris ?? null).slice(0, 200)}`);
    return this._insertClient(String(name ?? 'MCP client').slice(0, 80), uris);
  }

  // /oauth/authorize：校验参数，落一张待同意的请求，返回它的 id（前端用 /app?oauth=<id> 让用户登录并同意）
  static begin(p: { clientId: string; redirectUri: string; codeChallenge: string; method: string; state: string | null; responseType: string }): string {
    if (p.responseType !== 'code') throw new AppError('unsupported_response_type', 400, `OAuth.begin: response_type=${p.responseType}`);
    if (p.method !== 'S256' || !p.codeChallenge) throw new AppError('invalid_request', 400, 'OAuth.begin: PKCE S256 required');
    const client = this._loadClient(p.clientId);
    if (!client) throw new AppError('invalid_client', 400, `OAuth.begin: client=${p.clientId}`);
    if (!this._redirectAllowed(client, p.redirectUri)) throw new AppError('invalid_redirect_uri', 400, `OAuth.begin: redirect=${p.redirectUri}`);
    return this._insertRequest(client.id, p.redirectUri, p.codeChallenge, p.state);
  }

  // prompt=none（客户端要求静默授权）：我们一定要用户本人登录并点「允许」，按规范把 login_required 交回客户端
  static silent(requestId: string): string {
    const r = this._livePending(requestId);
    return this._redirectWith(r, { error: 'login_required' }, 'denied', '');
  }

  static describe(requestId: string): { clientName: string; redirectHost: string } {
    const r = this._livePending(requestId);
    return { clientName: this._loadClient(r.client_id)!.name, redirectHost: this._host(r.redirect_uri) };
  }

  // 用户在网页上点「允许」或「拒绝」后，返回要跳回客户端的地址
  static decide(requestId: string, account: AccountRow, allow: boolean): string {
    const r = this._livePending(requestId);
    if (!allow) return this._redirectWith(r, { error: 'access_denied' }, 'denied', account.id);
    return this._redirectWith(r, { code: '' }, 'approved', account.id);
  }

  static exchangeCode(clientId: string, code: string, redirectUri: string, verifier: string): TokenPair {
    if (!code || !verifier) throw new AppError('invalid_request', 400, 'OAuth.exchangeCode: missing code/verifier');
    const r = this._consumeCode(code);
    if (!r || r.client_id !== clientId || r.redirect_uri !== redirectUri || !this._pkceOk(verifier, r.code_challenge)) {
      throw new AppError('invalid_grant', 400, `OAuth.exchangeCode: client=${clientId}`);
    }
    return this._issue(r.account_id!, clientId);
  }

  static refresh(clientId: string, refreshToken: string): TokenPair {
    const accountId = this._consumeRefresh(refreshToken, clientId);
    if (!accountId) throw new AppError('invalid_grant', 400, 'OAuth.refresh: bad refresh token');
    return this._issue(accountId, clientId);
  }

  static accountOfAccessToken(token: string): AccountRow | null {
    const id = this._accessAccount(token);
    return id ? Account.byId(id) : null;
  }

  private static _livePending(requestId: string): OAuthRequestRow {
    const r = this._loadRequest(String(requestId ?? ''));
    if (!r || r.status !== 'pending' || r.expires_at < Date.now()) throw new AppError('TICKET_EXPIRED', 410, `OAuth: request=${requestId}`);
    return r;
  }

  protected static _validRedirects(_u: unknown): string[] { throw new Error('Not implemented'); }
  protected static _insertClient(_name: string, _uris: string[]): OAuthClientRow { throw new Error('Not implemented'); }
  protected static _loadClient(_id: string): OAuthClientRow | undefined { throw new Error('Not implemented'); }
  protected static _redirectAllowed(_c: OAuthClientRow, _uri: string): boolean { throw new Error('Not implemented'); }
  protected static _insertRequest(_clientId: string, _uri: string, _challenge: string, _state: string | null): string { throw new Error('Not implemented'); }
  protected static _loadRequest(_id: string): OAuthRequestRow | undefined { throw new Error('Not implemented'); }
  protected static _host(_uri: string): string { throw new Error('Not implemented'); }
  protected static _redirectWith(_r: OAuthRequestRow, _q: Record<string, string>, _status: 'approved' | 'denied', _accountId: string): string { throw new Error('Not implemented'); }
  protected static _consumeCode(_code: string): OAuthRequestRow | undefined { throw new Error('Not implemented'); }
  protected static _pkceOk(_verifier: string, _challenge: string): boolean { throw new Error('Not implemented'); }
  protected static _issue(_accountId: string, _clientId: string): TokenPair { throw new Error('Not implemented'); }
  protected static _consumeRefresh(_token: string, _clientId: string): string | null { throw new Error('Not implemented'); }
  protected static _accessAccount(_token: string): string | null { throw new Error('Not implemented'); }
}
