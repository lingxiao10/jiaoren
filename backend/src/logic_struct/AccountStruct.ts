import { AppError } from '../helper/AppError';
import { Text } from '../helper/Text';
import { LimitConfig } from '../config/AppConfig';
import type { MeView, PlanId } from '../../../shared/types';

export interface AccountRow {
  id: string;
  email: string | null;
  wechat_openid: string | null;
  wechat_following: number | null;
  api_key: string;
  pro_until: number | null;
  lang: string;
  ref_code: string;
  referred_by: string | null;
  bonus_daily: number;
  signup_source: string | null;
  created_at: number;
  updated_at: number;
}

// 账号模块骨架：唯一可写 account 表的模块
export class AccountStruct {
  static byId(id: string): AccountRow {
    if (!id) throw new AppError('BAD_PARAM', 400, 'Account.byId: empty id');
    const row = this._load(id);
    if (!row) throw new AppError('NOT_FOUND', 404, `Account.byId: id=${id}`);
    return row;
  }

  static byApiKey(key: string): AccountRow {
    if (!key || !key.startsWith('jr_')) throw new AppError('BAD_KEY', 401, 'Account.byApiKey: malformed key');
    const row = this._loadByKey(key);
    if (!row) throw new AppError('BAD_KEY', 401, 'Account.byApiKey: unknown key');
    return row;
  }

  static findOrCreateByEmail(email: string): AccountRow {
    const e = String(email ?? '').trim().toLowerCase();
    if (!Text.isEmail(e)) throw new AppError('BAD_EMAIL', 400, `Account.findOrCreateByEmail: email=${email}`);
    return this._loadByEmail(e) ?? this._insert({ email: e, openid: null, following: null });
  }

  static findOrCreateByOpenid(openid: string, following: boolean): AccountRow {
    if (!openid) throw new AppError('BAD_PARAM', 400, 'Account.findOrCreateByOpenid: empty openid');
    const row = this._loadByOpenid(openid);
    if (!row) return this._insert({ email: null, openid, following: following ? 1 : 0 });
    this._setFollowing(row.id, following);
    return this.byId(row.id);
  }

  static bindOpenid(accountId: string, openid: string, following: boolean): AccountRow {
    if (!openid) throw new AppError('BAD_PARAM', 400, 'Account.bindOpenid: empty openid');
    const owner = this._loadByOpenid(openid);
    if (owner && owner.id !== accountId) throw new AppError('WECHAT_TAKEN', 409, `Account.bindOpenid: openid owned by ${owner.id}`);
    this._setOpenid(this.byId(accountId).id, openid, following);
    return this.byId(accountId);
  }

  static setFollowing(accountId: string, following: boolean): void {
    this._setFollowing(this.byId(accountId).id, following);
  }

  static rotateKey(accountId: string): AccountRow {
    this._rotateKey(this.byId(accountId).id);
    return this.byId(accountId);
  }

  // 续期：从「现在」和「原到期日」里取较晚的那个往后加，叠买不吃亏
  static extendPro(accountId: string, days: number): number {
    if (!(days > 0)) throw new AppError('BAD_PARAM', 400, `Account.extendPro: days=${days}`);
    const row = this.byId(accountId);
    const until = Math.max(Date.now(), row.pro_until ?? 0) + days * 86400000;
    this._setProUntil(row.id, until);
    return until;
  }

  static planOf(row: AccountRow): { plan: PlanId; dailyLimit: number } {
    const pro = (row.pro_until ?? 0) > Date.now();
    return { plan: pro ? 'pro' : 'free', dailyLimit: (pro ? LimitConfig.PRO_DAILY : LimitConfig.FREE_DAILY) + (row.bonus_daily ?? 0) };
  }

  // 双向邀请：只给刚注册（窗口期内）、还没被邀请过、不是自己邀请自己的新账号生效；双方各加额度（有上限）
  static applyReferral(accountId: string, code: string): boolean {
    const me = this.byId(accountId);
    const c = String(code ?? '').trim().toLowerCase();
    if (!c || me.referred_by || me.ref_code === c) return false;
    if (Date.now() - me.created_at > LimitConfig.REFERRAL_WINDOW_MIN * 60000) return false;
    const inviter = this._loadByRef(c);
    if (!inviter) return false;
    this._linkReferral(me.id, inviter.id, LimitConfig.REFERRAL_BONUS, LimitConfig.REFERRAL_BONUS_CAP);
    return true;
  }

  // 首次来源只记一次，且只记刚注册（窗口期内）的账号
  static setSourceOnce(accountId: string, source: string): void {
    const me = this.byId(accountId);
    const s = String(source ?? '').trim().slice(0, 60);
    if (!s || me.signup_source || Date.now() - me.created_at > LimitConfig.REFERRAL_WINDOW_MIN * 60000) return;
    this._setSource(me.id, s);
  }

  static refCodeOf(accountId: string): string {
    return this.byId(accountId).ref_code;
  }

  static view(row: AccountRow, usedToday: number): MeView {
    const referrals = this._countReferrals(row.id);
    const p = this.planOf(row);
    return {
      id: row.id,
      email: row.email,
      wechatBound: Boolean(row.wechat_openid),
      wechatFollowing: row.wechat_following === null ? null : row.wechat_following === 1,
      apiKey: row.api_key,
      plan: p.plan,
      proUntil: row.pro_until,
      usedToday,
      dailyLimit: p.dailyLimit,
      createdAt: row.created_at,
      refCode: row.ref_code,
      bonusDaily: row.bonus_daily ?? 0,
      referrals,
    };
  }

  protected static _load(_id: string): AccountRow | undefined { throw new Error('Not implemented'); }
  protected static _loadByKey(_key: string): AccountRow | undefined { throw new Error('Not implemented'); }
  protected static _loadByEmail(_email: string): AccountRow | undefined { throw new Error('Not implemented'); }
  protected static _loadByOpenid(_openid: string): AccountRow | undefined { throw new Error('Not implemented'); }
  protected static _insert(_p: { email: string | null; openid: string | null; following: number | null }): AccountRow { throw new Error('Not implemented'); }
  protected static _setOpenid(_id: string, _openid: string, _following: boolean): void { throw new Error('Not implemented'); }
  protected static _setFollowing(_id: string, _following: boolean): void { throw new Error('Not implemented'); }
  protected static _rotateKey(_id: string): void { throw new Error('Not implemented'); }
  protected static _loadByRef(_code: string): AccountRow | undefined { throw new Error('Not implemented'); }
  protected static _linkReferral(_id: string, _inviterId: string, _bonus: number, _cap: number): void { throw new Error('Not implemented'); }
  protected static _countReferrals(_id: string): number { throw new Error('Not implemented'); }
  protected static _setSource(_id: string, _source: string): void { throw new Error('Not implemented'); }
  protected static _setProUntil(_id: string, _until: number): void { throw new Error('Not implemented'); }
}
