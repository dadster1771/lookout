import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import * as webpush from 'web-push';
import { startBackend } from './fakes.mjs';
import { deliver, api, dropsFor } from '../src/send.mjs';

export const phone = (n = 1) => {
  const e = crypto.createECDH('prime256v1'); e.generateKeys();
  return { endpoint: `https://web.push.apple.com/phone${n}`, keys: { p256dh: e.getPublicKey('base64url'), auth: crypto.randomBytes(16).toString('base64url') } };
};
const post = async (b, body) => (await fetch(b.url, { method: 'POST', body: JSON.stringify(body) })).json();

test('backend: subscriptions, preferences, off switch, requests and secrets', async () => {
  const b = await startBackend();
  try {
    const p = phone();
    assert.equal((await post(b, { action: 'subscribe', subscription: p, muted: ['aritzia'], freq: 'weekly' })).ok, true);
    assert.equal((await post(b, { action: 'subscribe', subscription: p })).ok, true);
    for (const secret of [undefined, 'wrong']) assert.equal((await post(b, { action: 'list', secret })).error, 'not allowed');
    for (const action of ['setup', 'constructor', 'rows', '__proto__']) assert.equal((await post(b, { action })).ok, false);
    let { subs } = await api(b.url, b.secret, { action: 'list' });
    assert.equal(subs.length, 1); assert.deepEqual([subs[0].p256dh, subs[0].auth, subs[0].muted, subs[0].freq], [p.keys.p256dh, p.keys.auth, ['aritzia'], 'weekly']);
    await post(b, { action: 'prefs', endpoint: p.endpoint, muted: [], freq: 'every' });
    await post(b, { action: 'confirm', endpoint: p.endpoint });
    await api(b.url, b.secret, { action: 'sent', delivered: [{ endpoint: p.endpoint, id: 'hello' }, { endpoint: p.endpoint, id: 'm1' }] });
    [subs] = [(await api(b.url, b.secret, { action: 'list' })).subs];
    assert.ok(subs[0].confirmedAt && subs[0].welcomedAt && subs[0].lastSentAt); assert.deepEqual(subs[0].sent, ['m1']); assert.deepEqual(subs[0].muted, []); assert.equal(subs[0].p256dh, p.keys.p256dh);
    const q = phone(2); await post(b, { action: 'subscribe', subscription: q, replaces: p.endpoint });
    assert.deepEqual((await api(b.url, b.secret, { action: 'list' })).subs.map(s => s.endpoint), [q.endpoint]);
    await post(b, { action: 'unsubscribe', endpoint: q.endpoint }); assert.equal((await api(b.url, b.secret, { action: 'list' })).subs.length, 0);
    assert.equal((await post(b, { action: 'subscribe', subscription: { ...p, endpoint: 'https://evil.test/x' } })).ok, false);
    await post(b, { action: 'request', store: 'Lego', want: '=IMPORTXML("http://evil")' });
    assert.equal((await post(b, { action: 'request', store: '', want: 'x' })).ok, false);
    const row = b.sheets.requests.rows[1]; assert.equal(row[1], 'Lego'); assert.equal(row[2][0], "'");
  } finally { b.close(); }
});
test('a saved thing that got cheaper is one message, only for whoever saved it', async () => {
  const b = await startBackend(), p = phone(), day = '2027-01-02', it = (n, was, now, on = day) => ({ i: `gap:${n}`, n: `Tee ${n}`, p: now, y: [was, on] });
  try {
    await post(b, { action: 'subscribe', subscription: p, watch: ['gap:1', 'gap:2', 'aritzia:3:c', '=evil', 'x'.repeat(99)] });
    let [s] = (await api(b.url, b.secret, { action: 'list' })).subs; assert.deepEqual(s.watching, ['gap:1', 'gap:2', 'aritzia:3:c']);
    const items = [it(1, 50, 30), it(2, 40, 39.5), it(9, 90, 10)], [m, ...rest] = dropsFor(s, items, day);
    assert.equal(rest.length, 0); assert.equal(m.open, 'item:gap:1'); assert.equal(m.body, 'Tee 1 is $30.00, was $50.00.');
    assert.deepEqual(dropsFor(s, [it(1, 50, 30, '2027-01-01')], day), []); assert.equal(dropsFor(s, [it(1, 50, 30), it(2, 40, 20)], day)[0].title, '2 things you saved got cheaper');
    await post(b, { action: 'prefs', endpoint: p.endpoint, watch: [] }); [s] = (await api(b.url, b.secret, { action: 'list' })).subs; assert.deepEqual(s.watching, []);
  } finally { b.close(); }
});
test('sender: expired phones are removed, failures are reported, muted phones stay quiet', async () => {
  const vapid = webpush.generateVAPIDKeys(), m = [{ id: 'm', store: 'aritzia', title: 't', body: 'b' }];
  const sub = (n, o) => { const p = phone(n); return { endpoint: p.endpoint, ...p.keys, ...o }; }, hit = [];
  const r = await deliver({ messages: m, vapid, site: 'https://x.test/', subs: [sub(1), sub(2), sub(3), sub(4, { muted: ['aritzia'] }), sub(5, { sent: ['m'] })],
    fetchImpl: async (u, o) => { hit.push(o.headers); return new Response(null, { status: { 1: 201, 2: 410, 3: 500 }[u.at(-1)] }); } });
  assert.equal(hit.length, 3); assert.equal(r.delivered.length, 1); assert.equal(r.gone.length, 1); assert.equal(r.failed.length, 1);
  assert.equal(hit[0]['Content-Encoding'], 'aes128gcm'); assert.match(hit[0].Authorization, /^vapid t=/);
});
