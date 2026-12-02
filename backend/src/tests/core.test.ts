// 核心逻辑测试：临时数据库、无凭据（不会真的发微信/邮件/推送）
import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jiaoren-test-'));
process.env.JIAOREN_DB_FILE = path.join(dir, 'test.db');
process.env.JIAOREN_VAPID_FILE = path.join(dir, 'vapid.json');
process.env.JIAOREN_CREDENTIALS_FILE = path.join(dir, 'none.json');
process.env.JIAOREN_WECHATPAY_V2_KEY = 'testkey1234567890testkey12345678';
process.env.JIAOREN_LOG_LEVEL = 'error';

/* eslint-disable @typescript-eslint/no-require-imports */
const { Migrations } = require('../logic_realize/Migrations') as typeof import('../logic_realize/Migrations');
const { Account } = require('../logic_realize/Account') as typeof import('../logic_realize/Account');
const { Message } = require('../logic_realize/Message') as typeof import('../logic_realize/Message');
const { OAuth } = require('../logic_realize/OAuth') as typeof import('../logic_realize/OAuth');
const { Channel } = require('../logic_realize/Channel') as typeof import('../logic_realize/Channel');
const { WechatPayV2Helper } = require('../helper/WechatPayV2Helper') as typeof import('../helper/WechatPayV2Helper');
const { db } = require('../helper/Sqlite') as typeof import('../helper/Sqlite');
Migrations.up();

const expectCode = (fn: () => unknown, code: string) => assert.throws(fn, (e: { code?: string }) => e.code === code);

test('账号：免费额度与双向邀请', () => {
  const a = Account.findOrCreateByEmail('Alice@Example.com');
  assert.equal(a.email, 'alice@example.com');
  assert.equal(Account.planOf(a).dailyLimit, null);
  assert.equal(Account.applyReferral(a.id, a.ref_code), false, '不能邀请自己');
  const b = Account.findOrCreateByEmail('bob@example.com');
  assert.equal(Account.applyReferral(b.id, a.ref_code), true);
  assert.equal(Account.applyReferral(b.id, a.ref_code), false, '只能生效一次');
  assert.equal(Account.planOf(Account.byId(a.id)).dailyLimit, null);
  assert.equal(Account.planOf(Account.byId(b.id)).dailyLimit, null);
  expectCode(() => Account.findOrCreateByEmail('not-an-email'), 'BAD_EMAIL');
  expectCode(() => Account.byApiKey('nope'), 'BAD_KEY');
});

test('消息：只投递给本人；没有渠道时记为失败且不占额度', async () => {
  const a = Account.findOrCreateByEmail('carol@example.com');
  db().prepare('UPDATE account SET email = NULL WHERE id = ?').run(a.id);
  const m = await Message.create(Account.byId(a.id), { kind: 'question', title: '部署吗？', options: ['部署', '先别'] });
  assert.equal(m.status, 'failed');
  assert.equal(m.deliveryError, 'NO_CHANNEL');
  assert.equal(m.questions[0].type, 'single');
  assert.deepEqual(m.questions[0].options, ['部署', '先别']);
  assert.equal(Message.countToday(a.id), 0);
  await assert.rejects(Message.create(Account.byId(a.id), { kind: 'notice', title: '' }), (e: { code?: string }) => e.code === 'BAD_TITLE');
});

test('超过原有每日 20 条后仍能继续发送通知和提问', async () => {
  const account = Account.findOrCreateByEmail('unlimited@example.com');
  db().prepare('UPDATE account SET email = NULL WHERE id = ?').run(account.id);
  const sender = Account.byId(account.id);
  for (let i = 0; i < 22; i++) {
    const message = await Message.create(sender, { kind: i % 2 ? 'question' : 'notice', title: 'Test' });
    // Simulate successful delivery in the isolated database.
    db().prepare("UPDATE message SET status = 'sent' WHERE id = ?").run(message.id);
  }
  assert.equal(Message.countToday(account.id), 22);
});

test('回复：选项必须是给定的；回复后状态变为已回复', async () => {
  const a = Account.findOrCreateByEmail('dave@example.com');
  const m = await Message.create(a, { kind: 'question', title: '选一个', options: ['A', 'B'] });
  const token = (db().prepare('SELECT reply_token FROM message WHERE id = ?').get(m.id) as { reply_token: string }).reply_token;
  expectCode(() => Message.submitReply(token, '', [{ id: 'choice', selected: ['C'] }]), 'EMPTY_REPLY');
  const page = Message.submitReply(token, '理由', [{ id: 'choice', selected: ['B'] }]);
  assert.deepEqual(page.replies[0].answers, [{ id: 'choice', selected: ['B'], text: '' }]);
  const got = await Message.get(a.id, m.id, 0);
  assert.equal(got.status, 'answered');
  const other = Account.findOrCreateByEmail('eve@example.com');
  await assert.rejects(Message.get(other.id, m.id, 0), (e: { code?: string }) => e.code === 'NOT_FOUND', '别人读不到');
});

test('OAuth：PKCE、授权码一次性、刷新令牌轮换', () => {
  expectCode(() => OAuth.register('x', ['javascript:alert(1)']), 'invalid_redirect_uri');
  const c = OAuth.register('Test client', ['http://127.0.0.1:9999/cb']);
  const verifier = crypto.randomBytes(32).toString('base64url');
  const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
  expectCode(() => OAuth.begin({ clientId: c.id, redirectUri: 'http://127.0.0.1:9999/cb', codeChallenge: challenge, method: 'plain', state: null, responseType: 'code' }), 'invalid_request');
  expectCode(() => OAuth.begin({ clientId: c.id, redirectUri: 'https://evil.example/cb', codeChallenge: challenge, method: 'S256', state: null, responseType: 'code' }), 'invalid_redirect_uri');
  const id = OAuth.begin({ clientId: c.id, redirectUri: 'http://127.0.0.1:9999/cb', codeChallenge: challenge, method: 'S256', state: 's1', responseType: 'code' });
  const me = Account.findOrCreateByEmail('frank@example.com');
  const back = new URL(OAuth.decide(id, me, true));
  assert.equal(back.searchParams.get('state'), 's1');
  const code = back.searchParams.get('code')!;
  expectCode(() => OAuth.exchangeCode(c.id, code, 'http://127.0.0.1:9999/cb', 'wrong-verifier'), 'invalid_grant');
  const id2 = OAuth.begin({ clientId: c.id, redirectUri: 'http://127.0.0.1:9999/cb', codeChallenge: challenge, method: 'S256', state: null, responseType: 'code' });
  const code2 = new URL(OAuth.decide(id2, me, true)).searchParams.get('code')!;
  const tok = OAuth.exchangeCode(c.id, code2, 'http://127.0.0.1:9999/cb', verifier);
  assert.equal(OAuth.accountOfAccessToken(tok.access_token)?.id, me.id);
  expectCode(() => OAuth.exchangeCode(c.id, code2, 'http://127.0.0.1:9999/cb', verifier), 'invalid_grant');
  const t2 = OAuth.refresh(c.id, tok.refresh_token);
  assert.notEqual(t2.access_token, tok.access_token);
  expectCode(() => OAuth.refresh(c.id, tok.refresh_token), 'invalid_grant');
  const id3 = OAuth.begin({ clientId: c.id, redirectUri: 'http://127.0.0.1:9999/cb', codeChallenge: challenge, method: 'S256', state: 's3', responseType: 'code' });
  const silent = new URL(OAuth.silent(id3));
  assert.equal(silent.searchParams.get('error'), 'login_required');
  assert.equal(silent.searchParams.get('state'), 's3');
  assert.equal(silent.searchParams.get('code'), null);
});

test('渠道：地址前缀校验、拒绝内网地址', () => {
  const a = Account.findOrCreateByEmail('grace@example.com');
  expectCode(() => Channel.addUrl(a.id, 'slack', 'https://evil.example.com/x', ''), 'BAD_CHANNEL_URL');
  expectCode(() => Channel.addUrl(a.id, 'webhook', 'https://127.0.0.1/hook', ''), 'BAD_CHANNEL_URL');
  expectCode(() => Channel.addUrl(a.id, 'webhook', 'http://example.com/hook', ''), 'BAD_CHANNEL_URL');
  expectCode(() => Channel.addUrl(a.id, 'whatsapp', 'https://example.com', ''), 'BAD_CHANNEL');
  const ok = Channel.addUrl(a.id, 'ntfy', 'https://ntfy.sh/some-secret-topic', '');
  assert.equal(ok.kind, 'ntfy');
  assert.equal(Channel.list(a.id).length, 1);
  const other = Account.findOrCreateByEmail('heidi@example.com');
  expectCode(() => Channel.remove(other.id, ok.id), 'NOT_FOUND');
});

test('微信支付 V2：签名与回调验签', () => {
  const params = { appid: 'wx1', mch_id: '1', nonce_str: 'abc', body: '测试', out_trade_no: 'JR1', total_fee: 990 };
  const sign = WechatPayV2Helper.sign(params);
  assert.match(sign, /^[0-9A-F]{32}$/);
  assert.equal(WechatPayV2Helper.verifyNotifySign({ ...Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)])), sign }), true);
  assert.equal(WechatPayV2Helper.verifyNotifySign({ ...Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)])), total_fee: '1', sign }), false);
  const xml = WechatPayV2Helper.buildXml({ a: '1', b: '<x>' });
  assert.deepEqual(WechatPayV2Helper.parseXml(xml), { a: '1', b: '<x>' });
});
