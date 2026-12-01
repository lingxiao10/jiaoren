import crypto from 'node:crypto';
import { db } from '../helper/Sqlite';
import { Ids } from '../helper/Ids';
import { Hash } from '../helper/Hash';
import { LimitConfig } from '../config/AppConfig';
import { OAuthStruct, OAuthClientRow, OAuthRequestRow, TokenPair } from '../logic_struct/OAuthStruct';

export class OAuth extends OAuthStruct {
  // https、本机回环 http、客户端自定义协议（cursor:// vscode:// 等）可以；javascript/data/file 一律拒绝
  protected static _validRedirects(u: unknown): string[] {
    const list = Array.isArray(u) ? u : [];
    const banned = ['javascript:', 'data:', 'file:', 'vbscript:', 'blob:'];
    return list.map(String).filter((s) => {
      try {
        const x = new URL(s);
        if (x.protocol === 'https:') return true;
        if (x.protocol === 'http:') return ['localhost', '127.0.0.1', '[::1]'].includes(x.hostname);
        return !banned.includes(x.protocol);
      } catch {
        return false;
      }
    }).slice(0, 10);
  }
  protected static _insertClient(name: string, uris: string[]): OAuthClientRow {
    const id = 'jrc_' + Ids.token(16);
    db().prepare('INSERT INTO oauth_client(id, name, redirect_uris_json, created_at) VALUES (?, ?, ?, ?)').run(id, name, JSON.stringify(uris), Date.now());
    return this._loadClient(id)!;
  }
  protected static _loadClient(id: string): OAuthClientRow | undefined {
    return db().prepare('SELECT * FROM oauth_client WHERE id = ?').get(id) as OAuthClientRow | undefined;
  }
  protected static _redirectAllowed(c: OAuthClientRow, uri: string): boolean {
    return (JSON.parse(c.redirect_uris_json) as string[]).includes(uri);
  }
  protected static _insertRequest(clientId: string, uri: string, challenge: string, state: string | null): string {
    const id = Ids.token(18);
    const now = Date.now();
    db().prepare('INSERT INTO oauth_request(id, client_id, redirect_uri, code_challenge, state, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(id, clientId, uri, challenge, state, now, now + LimitConfig.OAUTH_REQUEST_MINUTES * 60000);
    return id;
  }
  protected static _loadRequest(id: string): OAuthRequestRow | undefined {
    return db().prepare('SELECT * FROM oauth_request WHERE id = ?').get(id) as OAuthRequestRow | undefined;
  }
  protected static _host(uri: string): string {
    try { return new URL(uri).host || uri; } catch { return uri; }
  }
  protected static _redirectWith(r: OAuthRequestRow, q: Record<string, string>, status: 'approved' | 'denied', accountId: string): string {
    const url = new URL(r.redirect_uri);
    let codeHash: string | null = null;
    if ('code' in q) {
      const code = Ids.token(24);
      codeHash = Hash.sha256(code);
      url.searchParams.set('code', code);
    } else {
      for (const [k, v] of Object.entries(q)) url.searchParams.set(k, v);
    }
    if (r.state) url.searchParams.set('state', r.state);
    db().prepare('UPDATE oauth_request SET status = ?, account_id = ?, code_hash = ? WHERE id = ? AND status = ?').run(status, accountId, codeHash, r.id, 'pending');
    return url.toString();
  }
  protected static _consumeCode(code: string): OAuthRequestRow | undefined {
    const d = db();
    return d.transaction(() => {
      const r = d.prepare("SELECT * FROM oauth_request WHERE code_hash = ? AND status = 'approved' AND expires_at > ?").get(Hash.sha256(code), Date.now()) as OAuthRequestRow | undefined;
      if (r) d.prepare("UPDATE oauth_request SET status = 'used' WHERE id = ?").run(r.id);
      return r;
    })();
  }
  protected static _pkceOk(verifier: string, challenge: string): boolean {
    const computed = crypto.createHash('sha256').update(verifier).digest('base64url');
    return Hash.equal(computed, challenge);
  }
  protected static _issue(accountId: string, clientId: string): TokenPair {
    const access = 'jra_' + Ids.token(32);
    const refresh = 'jrr_' + Ids.token(32);
    const now = Date.now();
    const ins = db().prepare('INSERT INTO oauth_token(id, account_id, client_id, kind, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?)');
    db().transaction(() => {
      ins.run(Hash.sha256(access), accountId, clientId, 'access', now, now + LimitConfig.OAUTH_ACCESS_DAYS * 86400000);
      ins.run(Hash.sha256(refresh), accountId, clientId, 'refresh', now, now + LimitConfig.OAUTH_REFRESH_DAYS * 86400000);
    })();
    return { access_token: access, token_type: 'Bearer', expires_in: LimitConfig.OAUTH_ACCESS_DAYS * 86400, refresh_token: refresh, scope: 'jiaoren' };
  }
  // 刷新令牌用一次就作废（轮换）
  protected static _consumeRefresh(token: string, clientId: string): string | null {
    const d = db();
    return d.transaction(() => {
      const r = d.prepare("SELECT account_id FROM oauth_token WHERE id = ? AND kind = 'refresh' AND client_id = ? AND expires_at > ?")
        .get(Hash.sha256(String(token ?? '')), clientId, Date.now()) as { account_id: string } | undefined;
      if (r) d.prepare('DELETE FROM oauth_token WHERE id = ?').run(Hash.sha256(String(token)));
      return r?.account_id ?? null;
    })();
  }
  protected static _accessAccount(token: string): string | null {
    const r = db().prepare("SELECT account_id FROM oauth_token WHERE id = ? AND kind = 'access' AND expires_at > ?").get(Hash.sha256(token), Date.now()) as { account_id: string } | undefined;
    return r?.account_id ?? null;
  }
}
