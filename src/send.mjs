// Sends what the daily run decided to say, or (--welcome) greets newly added phones.
// Subscriptions are read from the private Sheet at run time and are never written to disk or logged.
import * as webpush from 'web-push';
import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const HOSTS = /(^|\.)(push\.apple\.com|fcm\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com)$/;
export const allowedEndpoint = (u, extra = '') => { try { const x = new URL(u); return (x.protocol === 'https:' && HOSTS.test(x.hostname)) || (!!extra && x.host === extra); } catch { return false; } };

export async function api(url, secret, body, fetchImpl = fetch) {
  const res = await fetchImpl(url, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ ...body, secret }), signal: AbortSignal.timeout(60000) });
  const json = await res.json().catch(() => null);
  if (!json?.ok) throw new Error(`Sheet backend said: ${json?.error || 'HTTP ' + res.status}`);
  return json;
}

// `web_push: 8030` lets recent iPhones show the notification even if the service worker is asleep.
export const payload = (m, site) => JSON.stringify({
  web_push: 8030,
  notification: { title: m.title, body: m.body, navigate: `${site}?open=${encodeURIComponent(m.open || m.store || 'hello')}`, icon: `${site}icons/icon-192.png`, tag: m.store || 'hello' },
});

const WEEK = 7 * 864e5 - 6 * 3600e3;
export function wants(sub, message, now) {
  if ((sub.muted || []).includes(message.store)) return false;
  if ((sub.sent || []).includes(message.id)) return false;
  if (sub.freq === 'weekly' && sub.lastSentAt && now - new Date(sub.lastSentAt) < WEEK) return false;
  return true;
}

// Someone who saved a thing hears when that very thing gets cheaper. One message a day at most.
export function dropsFor(sub, items, today) {
  const mine = new Set(sub.watching || []), cut = i => i.y[0] - i.p;
  const list = items.filter(i => mine.has(i.i) && i.y?.[1] === today && cut(i) >= 2 && cut(i) / i.y[0] >= 0.05).sort((a, b) => cut(b) - cut(a));
  if (!list.length) return [];
  const [i] = list, cash = n => '$' + n.toFixed(2), line = x => `${x.n} is ${cash(x.p)}, was ${cash(x.y[0])}`;
  return [{ id: `drop-${today}`, store: 'saved', open: list.length > 1 ? 'saved' : `item:${i.i}`, title: list.length > 1 ? `${list.length} things you saved got cheaper` : 'Something you saved got cheaper', body: list.slice(0, 2).map(line).join('. ') + '.' }];
}

export async function deliver({ messages, personal = () => [], subs, vapid, site, now = new Date(), fetchImpl = fetch, testHost = '' }) {
  const result = { delivered: [], gone: [], failed: [] };
  for (const sub of subs) for (const m of [...messages, ...personal(sub)]) {
    if (m.id !== 'hello' && !wants(sub, m, now)) continue;
    if (!allowedEndpoint(sub.endpoint, testHost)) { result.gone.push(sub.endpoint); break; }
    try {
      const req = webpush.generateRequestDetails({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, payload(m, site),
        { vapidDetails: { subject: site.startsWith('https:') ? site : 'https://example.com/', publicKey: vapid.publicKey, privateKey: vapid.privateKey }, TTL: 86400, urgency: 'high', contentEncoding: 'aes128gcm' });
      const res = await fetchImpl(req.endpoint, { method: 'POST', headers: req.headers, body: req.body, signal: AbortSignal.timeout(30000) });
      if (res.status === 404 || res.status === 410) { result.gone.push(sub.endpoint); break; }
      if (!res.ok) throw new Error(`push service answered ${res.status}`);
      result.delivered.push({ endpoint: sub.endpoint, id: m.id });
    } catch (e) { result.failed.push(e.message); }
  }
  return result;
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const env = process.env, welcome = process.argv.includes('--welcome');
  const statePath = env.LOOKOUT_STATE || 'state/state.json';
  if (!env.BACKEND_URL || !env.BACKEND_SECRET || !env.VAPID_PRIVATE_KEY) { console.log('Notifications are not set up yet. Nothing sent.'); process.exit(0); }
  const { vapidPublicKey } = JSON.parse(await readFile(env.LOOKOUT_CONFIG || 'site/config.json', 'utf8'));
  const state = JSON.parse(await readFile(statePath, 'utf8').catch(() => '{"outbox":[]}'));
  const messages = welcome ? [{ id: 'hello', title: 'You\'re all set', body: 'This is what a sale alert will look like. You\'ll only hear from us when something is worth it.' }] : state.outbox || [];
  const { subs } = await api(env.BACKEND_URL, env.BACKEND_SECRET, { action: 'list' });
  const targets = welcome ? subs.filter(s => !s.welcomedAt) : subs;
  let items = [];
  if (!welcome) for (const id of new Set(targets.flatMap(s => s.watching || []).map(x => x.split(':')[0]))) if (/^[a-z0-9-]+$/.test(id)) items.push(...JSON.parse(await readFile(`site/data/${id}.json`, 'utf8').catch(() => '[]')));
  const today = new Date().toISOString().slice(0, 10);
  if (!messages.length && !items.length) { console.log('Nothing to say.'); process.exit(0); }
  const r = await deliver({ messages, personal: s => (welcome ? [] : dropsFor(s, items, today)), subs: targets, vapid: { publicKey: vapidPublicKey, privateKey: env.VAPID_PRIVATE_KEY }, site: env.SITE_URL, testHost: env.LOOKOUT_TEST_HOST || '' });
  if (r.delivered.length || r.gone.length) await api(env.BACKEND_URL, env.BACKEND_SECRET, { action: 'sent', delivered: r.delivered, gone: r.gone });
  console.log(`Phones: ${targets.length}. Delivered: ${r.delivered.length}. Expired: ${r.gone.length}. Failed: ${r.failed.length}.`);
  for (const f of new Set(r.failed)) console.error(`::warning::${f}`);
  if (!welcome && !r.failed.length) { state.outbox = []; await writeFile(statePath, JSON.stringify(state) + '\n'); }
  if (r.failed.length) process.exitCode = 1;
}
