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
  notification: { title: m.title, body: m.body, navigate: `${site}?open=${encodeURIComponent(m.store || 'hello')}`, icon: `${site}icons/icon-192.png`, tag: m.store || 'hello' },
});

const WEEK = 7 * 864e5 - 6 * 3600e3;
export function wants(sub, message, now) {
  if ((sub.muted || []).includes(message.store)) return false;
  if ((sub.sent || []).includes(message.id)) return false;
  if (sub.freq === 'weekly' && sub.lastSentAt && now - new Date(sub.lastSentAt) < WEEK) return false;
  return true;
}

export async function deliver({ messages, subs, vapid, site, now = new Date(), fetchImpl = fetch, testHost = '' }) {
  const result = { delivered: [], gone: [], failed: [] };
  for (const sub of subs) for (const m of messages) {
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
  if (!messages.length) { console.log('Nothing to say.'); process.exit(0); }
  const { subs } = await api(env.BACKEND_URL, env.BACKEND_SECRET, { action: 'list' });
  const targets = welcome ? subs.filter(s => !s.welcomedAt) : subs;
  const r = await deliver({ messages, subs: targets, vapid: { publicKey: vapidPublicKey, privateKey: env.VAPID_PRIVATE_KEY }, site: env.SITE_URL, testHost: env.LOOKOUT_TEST_HOST || '' });
  if (r.delivered.length || r.gone.length) await api(env.BACKEND_URL, env.BACKEND_SECRET, { action: 'sent', delivered: r.delivered, gone: r.gone });
  console.log(`Phones: ${targets.length}. Delivered: ${r.delivered.length}. Expired: ${r.gone.length}. Failed: ${r.failed.length}.`);
  for (const f of new Set(r.failed)) console.error(`::warning::${f}`);
  if (!welcome && !r.failed.length) { state.outbox = []; await writeFile(statePath, JSON.stringify(state) + '\n'); }
  if (r.failed.length) process.exitCode = 1;
}
