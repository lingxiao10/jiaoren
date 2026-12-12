import { db } from '../helper/Sqlite';
import { Ids } from '../helper/Ids';
import { AccountStruct, AccountRow } from '../logic_struct/AccountStruct';

export class Account extends AccountStruct {
  static usageStats(d: import('../helper/Sqlite').DB, since: number, until: number, excluded: string[]) {
    return d.prepare(`SELECT count(*) registrations FROM account WHERE created_at >= ? AND created_at < ? AND id NOT IN (SELECT value FROM json_each(?))`).get(since, until, JSON.stringify(excluded));
  }

  static excludedIds(d: import('../helper/Sqlite').DB, timestamps: number[]): string[] {
    return d.prepare('SELECT id FROM account WHERE created_at IN (SELECT value FROM json_each(?))')
      .pluck().all(JSON.stringify(timestamps)) as string[];
  }

  protected static _load(id: string): AccountRow | undefined {
    return db().prepare('SELECT * FROM account WHERE id = ?').get(id) as AccountRow | undefined;
  }
  protected static _loadByKey(key: string): AccountRow | undefined {
    return db().prepare('SELECT * FROM account WHERE api_key = ?').get(key) as AccountRow | undefined;
  }
  protected static _loadByEmail(email: string): AccountRow | undefined {
    return db().prepare('SELECT * FROM account WHERE email = ?').get(email) as AccountRow | undefined;
  }
  protected static _loadByOpenid(openid: string): AccountRow | undefined {
    return db().prepare('SELECT * FROM account WHERE wechat_openid = ?').get(openid) as AccountRow | undefined;
  }
  protected static _insert(p: { email: string | null; openid: string | null; following: number | null }): AccountRow {
    const id = Ids.id('a');
    const now = Date.now();
    db().prepare(
      `INSERT INTO account(id, email, wechat_openid, wechat_following, api_key, ref_code, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(id, p.email, p.openid, p.following, Ids.apiKey(), Ids.refCode(), now, now);
    return this._load(id)!;
  }
  protected static _setOpenid(id: string, openid: string, following: boolean): void {
    db().prepare('UPDATE account SET wechat_openid = ?, wechat_following = ?, updated_at = ? WHERE id = ?')
      .run(openid, following ? 1 : 0, Date.now(), id);
  }
  protected static _setFollowing(id: string, following: boolean): void {
    db().prepare('UPDATE account SET wechat_following = ?, updated_at = ? WHERE id = ?').run(following ? 1 : 0, Date.now(), id);
  }
  protected static _rotateKey(id: string): void {
    db().prepare('UPDATE account SET api_key = ?, updated_at = ? WHERE id = ?').run(Ids.apiKey(), Date.now(), id);
  }
  protected static _loadByRef(code: string): AccountRow | undefined {
    return db().prepare('SELECT * FROM account WHERE ref_code = ?').get(code) as AccountRow | undefined;
  }
  protected static _linkReferral(id: string, inviterId: string): boolean {
    return db().prepare('UPDATE account SET referred_by = ?, updated_at = ? WHERE id = ? AND referred_by IS NULL')
      .run(inviterId, Date.now(), id).changes === 1;
  }
  protected static _countReferrals(id: string): number {
    return (db().prepare('SELECT COUNT(*) n FROM account WHERE referred_by = ?').get(id) as { n: number }).n;
  }
  protected static _setSource(id: string, source: string): void {
    db().prepare('UPDATE account SET signup_source = ?, updated_at = ? WHERE id = ? AND signup_source IS NULL').run(source, Date.now(), id);
  }
  protected static _setProUntil(id: string, until: number): void {
    db().prepare('UPDATE account SET pro_until = ?, updated_at = ? WHERE id = ?').run(until, Date.now(), id);
  }
}
