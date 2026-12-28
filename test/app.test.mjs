import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import crypto from 'node:crypto';
import * as webpush from 'web-push';
import { chromium, devices } from 'playwright';
import { serve } from './serve.mjs';
import { startBackend } from './fakes.mjs';
import { run } from '../src/run.mjs';
import { files } from '../src/collect.mjs';
import { api, deliver } from '../src/send.mjs';
import { algoliaHit, priced, onStyle, stores } from './fixtures/make.mjs';
import { readFile, mkdir } from 'node:fs/promises';
const ece = createRequire(import.meta.url)('http_ece');

const root = fileURLToPath(new URL('../site', import.meta.url)), shots = process.env.SHOTS;
const config = JSON.parse(await readFile(new URL('../config/watches.json', import.meta.url)));
const vapid = webpush.generateVAPIDKeys();
let site, backend, browser, data;
// A small drawn placeholder stands in for the stores' photos, so tests need no internet.
const PIC = i => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 400"><rect width="300" height="400" fill="hsl(${i * 47 % 360} 22% 82%)"/><path d="M90 90l40-25q20 25 40 0l40 25 30 60-35 18-10-20v190H105V148l-10 20-35-18Z" fill="hsl(${i * 47 % 360} 25% 45%)"/></svg>`;

before(async () => {
  if (shots) await mkdir(shots, { recursive: true });
  const types = [['Coat', 'The Slouch Coat', 298], ['Sweater', 'Merino Crew Sweater', 98], ['Dress', 'Satin Slip Dress', 148], ['Pant', 'Effortless Pant', 128], ['T-Shirt', 'Contour Tee', 40], ['Blouse', 'Relaxed Poplin Shirt', 88]], tiers = [20, 25, 30, 40, 50, 60];
  const aritzia = Array.from({ length: 2700 }, (_, i) => { const [s, n, m] = types[i % 6]; return algoliaHit(20000 + i, { subDept: [s], name: n, price: priced(m, tiers[(i * 7 + (i / 6 | 0)) % 6]) }); });
  const wj = Array.from({ length: 700 }, () => onStyle('womens jeans', 1, { name: 'High-Waisted OG Straight Ankle Jeans', regular: 54.99, flag: '2 Days Only Deal' }));
  const mj = Array.from({ length: 600 }, () => onStyle('mens jeans', 1, { name: 'Straight Built-In Flex Jeans', regular: 49.99 }));
  const world = { aritzia, women: [...wj, ...Array.from({ length: 1800 }, () => onStyle('womens tops', 1, { pct: 20, flag: 'Extra 15% Off $80+' })), ...Array.from({ length: 60 }, () => onStyle('womens tops', 1, { name: 'Clearance Top', pct: 60, priceType: 'M' }))], men: [...mj, ...Array.from({ length: 1700 }, () => onStyle('mens tees', 1, { pct: 0 }))], cids: { 85729: wj, 5199: mj }, deals: { Women: [['50% Off Almost All Jeans', 85729]], Men: [['50% Off Almost All Jeans', 5199]] } };
  data = (await run({ config, state: { stores: {}, outbox: [] }, fetchImpl: stores(world).fetchImpl }));
  backend = await startBackend();
  site = await serve(root, { ...Object.fromEntries(Object.entries(files(data.data)).map(([k, v]) => ['/data/' + k, JSON.stringify(v)])), '/config.json': JSON.stringify({ api: backend.url, vapidPublicKey: vapid.publicKey }) });
  browser = await chromium.launch({ channel: 'chromium' });
});
after(async () => { await browser?.close(); site?.close(); backend?.close(); });

const IPHONE = devices['iPhone 14'].userAgent.replace(/OS \d+_\d+/, 'OS 18_5');
const keys = (() => { const e = crypto.createECDH('prime256v1'); e.generateKeys(); return { e, auth: crypto.randomBytes(16) }; })();
async function open({ installed = true, ua, path = '#deals', offlineApi = false } = {}) {
  const ctx = await browser.newContext({ ...devices['iPhone 14'], userAgent: ua || IPHONE, permissions: ['notifications'] });
  await ctx.route(/content\.gapinc\.com|assets\.aritzia\.com/, r => r.fulfill({ contentType: 'image/svg+xml', body: PIC(+(r.request().url().match(/(\d{4,5})/)?.[1] || 0)) }));
  await ctx.route(/gapcanada\.ca\/browse|aritzia\.com\/en\/product/, r => r.fulfill({ contentType: 'text/html', body: '<title>product</title>' }));
  // Stands in for TikTok's player, which only says it is ready when it was asked to autoplay. One video was deleted, and one is refused by the phone (Low Power Mode).
  await ctx.route(/www\.tiktok\.com\/player/, r => {
    const u = r.request().url(), said = /7542580587668819230/.test(u) ? "{type:'onPlayerError',value:{errorCode:1001}}" : /7287265928230882565/.test(u) ? (/autoplay=1/.test(u) ? "{type:'onPlayerReady'}" : '') : /autoplay=1/.test(u) ? "{type:'onPlayerReady'},{type:'onStateChange',value:1}" : '';
    return r.fulfill({ contentType: 'text/html', body: `<body style="margin:0;background:linear-gradient(#b98,#435);color:#fff">video<script>const say=m=>parent.postMessage({'x-tiktok-player':true,...m},'*');parent.postMessage('[tea-sdk]ready','*');[${said}].forEach(say);window.got=[];addEventListener('message',e=>{got.push(e.data.type);if(${/StateChange/.test(said)}&&e.data.type==='pause')say({type:'onStateChange',value:2});if(${/StateChange/.test(said)}&&e.data.type==='play')say({type:'onStateChange',value:1})})</script>` });
  });
  await ctx.addInitScript(({ installed, p256dh, auth }) => {
    if (installed) Object.defineProperty(navigator, 'standalone', { value: true });
    // The browser's push service is not reachable from a test, so only that one step is stood in for.
    const store = { get v() { return localStorage.getItem('_sub'); } };
    const make = endpoint => ({ endpoint, toJSON: () => ({ endpoint, keys: { p256dh, auth } }), unsubscribe: async () => { localStorage.removeItem('_sub'); return true; } });
    PushManager.prototype.getSubscription = async () => (store.v ? make(store.v) : null);
    PushManager.prototype.subscribe = async () => { const e = 'https://web.push.apple.com/' + Math.random().toString(36).slice(2); localStorage.setItem('_sub', e); return make(e); };
  }, { installed, p256dh: keys.e.getPublicKey('base64url'), auth: keys.auth.toString('base64url') });
  const page = await ctx.newPage(); page.setDefaultTimeout(8000); const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  if (offlineApi) await page.route(backend.url + '**', r => r.abort());
  await page.goto(site.url + path);
  await page.waitForSelector('.store, .card, .line, .chip');
  return { ctx, page, errors };
}
const shot = (page, name) => (shots ? page.screenshot({ path: `${shots}/${name}.png` }) : null);
const tabTo = (page, t) => (['stores', 'alerts', 'say', 'sizes'].includes(t) ? page.tap('#tabs [data-tab=you]').then(() => page.tap(`.line.as:has-text("${{ stores: 'Stores', alerts: 'Alerts', say: 'Your say', sizes: 'My sizes' }[t]}")`)) : page.tap(`#tabs [data-tab=${t}]`));

test('deals: loads about 4,000 items, stays quick, and finds a coat in one tap', async () => {
  assert.ok(data.data.items.length >= 6000, `${data.data.items.length} items`);
  const { ctx, page, errors } = await open();
  assert.match(await page.textContent('.stores'), /Up to 60% off.*50% off women's and men's jeans/s);
  await shot(page, 'deals');
  const t = await page.evaluate(async () => { const b = [...document.querySelectorAll('.chip')].find(x => x.textContent === 'Coats & Jackets'); const s = performance.now(); b.click(); document.body.offsetHeight; return performance.now() - s; });
  assert.ok(t < 400, `filtering took ${t | 0} ms`);
  assert.ok((await page.locator('.grid .card').count()) <= 72);
  for (const m of await page.locator('.grid .photo > span:first-child').allTextContents()) assert.equal(m, 'Coats & Jackets');
  await shot(page, 'category');
  const before = await page.locator('.grid .card').count();
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight)); await page.waitForFunction(n => document.querySelectorAll('.grid .card').length > n, before);
  const loaded = await page.evaluate(() => performance.getEntriesByType('resource').filter(r => /gapinc|aritzia/.test(r.name)).length);
  assert.ok(loaded < 200, `${loaded} pictures requested`);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  assert.deepEqual(errors, []); await ctx.close();
});
test('deals: rows swipe sideways with a real touch gesture', async () => {
  const { ctx, page } = await open();
  const row = page.locator('.row').first(); await row.evaluate(e => e.scrollIntoView({ block: 'center' })); const b = await row.boundingBox();
  const cdp = await ctx.newCDPSession(page);
  const touch = (type, x) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: x == null ? [] : [{ x, y: b.y + 90 }] });
  await touch('touchStart', 340); for (let x = 320; x >= 60; x -= 20) { await touch('touchMove', x); await page.waitForTimeout(16); } await touch('touchEnd');
  await page.waitForTimeout(500);
  assert.ok(await row.evaluate(e => e.scrollLeft) > 100); await ctx.close();
});
test('deals: discount, person, sort, clearance and store filters', async () => {
  const { ctx, page } = await open();
  const chip = n => page.locator('.chip', { hasText: n }).first();
  await chip('Coats & Jackets').tap(); await chip('50%+').tap();
  for (const o of await page.locator('.off').allTextContents()) assert.ok(parseInt(o) >= 50);
  await page.selectOption('[aria-label=Sort]', 'low');
  const prices = (await page.locator('.price').allTextContents()).map(x => +x.match(/\$([\d.]+)/)[1]); assert.deepEqual(prices, [...prices].sort((a, b) => a - b));
  await page.reload(); await page.waitForSelector('.grid .card'); assert.equal(await chip('50%+').getAttribute('aria-pressed'), 'true');
  await page.selectOption('[aria-label=Who]', 'M'); await page.waitForSelector('.empty'); await page.tap('text=Clear filters');
  assert.equal(await page.locator('text=Clearance Top').count(), 0);
  await chip('Include clearance').tap(); await page.waitForSelector('text=Clearance Top');
  await page.locator('.store').nth(1).tap(); assert.equal(await page.locator('.meta', { hasText: 'Aritzia' }).count(), 0); await ctx.close();
});
test('every card opens its own item, with photos, colours and sizes, and the button goes to the right product page', async () => {
  const { ctx, page, errors } = await open(), items = new Map(data.data.items.map(i => [i.i, i]));
  for (const c of await page.locator('.card').all()) assert.equal(await c.locator('a').getAttribute('href'), '#item=' + encodeURIComponent(await c.getAttribute('data-id')));
  const card = page.locator('.card').first(), id = await card.getAttribute('data-id'); await card.locator('a').tap();
  await page.waitForSelector('text=Sizes in stock'); await shot(page, 'item'); const i = items.get(id);
  assert.equal(await page.textContent('h1.title'), i.n); assert.equal(await page.locator('a.btn').getAttribute('href'), i.u);
  const [opened] = await Promise.all([ctx.waitForEvent('page'), page.locator('a.btn').tap()]); await opened.waitForLoadState(); assert.equal(opened.url(), i.u); await opened.close();
  await page.tap('[aria-label=Back]'); await page.waitForSelector('.store'); assert.equal(await page.locator(`[data-id="${id}"]`).count(), 1); assert.deepEqual(errors, []); await ctx.close();
});
test('saved: hearts persist, "not for me" hides and can be undone', async () => {
  const { ctx, page } = await open();
  const card = page.locator('.card').first(), id = await card.getAttribute('data-id');
  await card.locator('.save').tap(); await tabTo(page, 'saved'); assert.equal(await page.locator('.card').count(), 1); await shot(page, 'saved');
  await page.reload(); await page.waitForSelector('.store, .card, .line, .panel'); await tabTo(page, 'saved'); assert.equal(await page.locator('.card').getAttribute('data-id'), id);
  await tabTo(page, 'deals'); await page.locator(`[data-id="${id}"] .no`).tap(); assert.equal(await page.locator(`[data-id="${id}"]`).count(), 0);
  await page.tap('#toast button'); assert.equal(await page.locator(`[data-id="${id}"]`).count(), 1); await ctx.close();
});
test('stores: a request reaches the Sheet, and one typed offline sends itself later', async () => {
  const { ctx, page } = await open();
  await tabTo(page, 'stores'); await shot(page, 'stores');
  await page.locator('[name=store]').tap(); await page.keyboard.type('Lego'); await page.locator('[name=want]').tap(); await page.keyboard.type('a new flower set'); await page.tap('text=Send request');
  await page.waitForSelector('text=Request sent'); assert.deepEqual([...backend.sheets.requests.rows.at(-1).slice(1)], ['Lego', 'a new flower set', 'new']);
  await page.route(backend.url + '**', r => r.abort());
  await page.fill('[name=store]', 'Sephora'); await page.fill('[name=want]', '30% off'); await page.tap('text=Send request'); await page.waitForSelector('text=Waiting to send');
  await page.unroute(backend.url + '**'); await page.reload(); await page.waitForSelector('.store, .card, .line, .panel');
  for (let i = 0; i < 40 && backend.sheets.requests.rows.at(-1)[1] !== 'Sephora'; i++) await page.waitForTimeout(100);
  assert.equal(backend.sheets.requests.rows.at(-1)[1], 'Sephora'); await ctx.close();
});
test('install guide shows in Safari, and an old iPhone is told plainly', async () => {
  let { ctx, page } = await open({ installed: false }); await tabTo(page, 'alerts');
  assert.match(await page.textContent('main'), /Put Lookout on your Home Screen.*Add to Home Screen/s); assert.equal(await page.locator('text=Turn on alerts').count(), 0); await shot(page, 'install'); await ctx.close();
  ({ ctx, page } = await open({ ua: devices['iPhone 14'].userAgent.replace(/OS \d+_\d+/, 'OS 15_6') })); await tabTo(page, 'alerts'); assert.match(await page.textContent('main'), /needs iOS 16\.4|need iOS 16\.4/); await ctx.close();
});

const list = async () => (await api(backend.url, backend.secret, { action: 'list' })).subs;
test('alerts end to end: on, hello, a real encrypted alert on screen, tap, mute, off', async () => {
  const { ctx, page, errors } = await open();
  await page.evaluate(() => navigator.serviceWorker.ready);
  const cdp = await ctx.newCDPSession(page); let reg;
  cdp.on('ServiceWorker.workerRegistrationUpdated', e => { reg = e.registrations[0]?.registrationId ?? reg; }); await cdp.send('ServiceWorker.enable');
  await page.waitForTimeout(200);
  // Encrypt with the real sender, decrypt with the phone's own key, hand to the real service worker.
  const push = async messages => {
    const got = [];
    const r = await deliver({ messages, subs: await list(), vapid, site: site.url, fetchImpl: async (u, o) => { got.push(ece.decrypt(o.body, { version: 'aes128gcm', privateKey: keys.e, authSecret: keys.auth.toString('base64url') }).toString()); return new Response(null, { status: 201 }); } });
    await api(backend.url, backend.secret, { action: 'sent', ...r });
    for (const d of got) await cdp.send('ServiceWorker.deliverPushMessage', { origin: site.url.slice(0, -1), registrationId: reg, data: d });
    await page.waitForTimeout(300); return got.length;
  };
  const shown = () => page.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).map(n => [n.title, n.body, n.data?.url]));

  await tabTo(page, 'alerts'); await page.tap('text=Turn on alerts'); await page.waitForSelector('text=Alerts are on'); await shot(page, 'alerts-on');
  assert.equal((await list()).length, 1); await page.waitForTimeout(200); assert.deepEqual((await shown()).map(n => n[0]), ['Alerts are on']);
  assert.equal(await push([{ id: 'hello', title: 'You\'re all set', body: 'x' }]), 1); assert.ok((await shown()).some(n => n[0] === 'You\'re all set')); assert.ok(!(await list())[0].confirmedAt);
  assert.ok((await list())[0].welcomedAt);

  const news = data.state.outbox; assert.equal(news.length, 2);
  await push(news); const seen = await shown();
  assert.ok(seen.some(n => n[0] === "Old Navy: 50% off women's and men's jeans")); assert.ok(seen.some(n => n[0] === 'Aritzia sale: up to 60% off'));
  assert.equal(await push(news), 0, 'the same news is never sent twice');

  await page.goto(seen.find(n => /Old Navy/.test(n[0]))[2]); await page.waitForSelector('.store[aria-pressed=true]'); assert.match(await page.textContent('.store[aria-pressed=true]'), /Old Navy/);
  await page.goto(site.url + '?open=hello'); await page.waitForSelector('.store'); await page.waitForTimeout(300); assert.ok((await list())[0].confirmedAt, 'tapping the hello proves it arrived');

  await tabTo(page, 'alerts'); await page.tap('[aria-label="Aritzia alerts"]'); await page.waitForTimeout(200); assert.deepEqual((await list())[0].muted, ['aritzia']);
  assert.equal(await push(news.map(n => ({ ...n, id: n.id + 'b' }))), 1);
  await page.tap('text=At most once a week'); await page.waitForTimeout(200); assert.equal(await push(news.map(n => ({ ...n, id: n.id + 'c' }))), 0);

  // A dropped subscription is put back on launch, without leaving a ghost behind.
  await page.evaluate(() => localStorage.removeItem('_sub')); await page.reload(); await page.waitForSelector('.store, .card, .line, .panel'); await page.waitForTimeout(400); assert.equal((await list()).length, 1); assert.deepEqual((await list())[0].muted, ['aritzia']);

  // Off works at once, even if the server cannot be reached and a push is already on its way.
  await page.route(backend.url + '**', r => r.abort());
  await page.evaluate(async () => { for (const n of await (await navigator.serviceWorker.ready).getNotifications()) n.close(); });
  await tabTo(page, 'alerts'); await page.tap('text=Turn off all alerts'); await page.waitForSelector('text=Alerts are off');
  assert.equal(await page.evaluate(() => localStorage.getItem('_sub')), null);
  await cdp.send('ServiceWorker.deliverPushMessage', { origin: site.url.slice(0, -1), registrationId: reg, data: JSON.stringify({ notification: { title: 'late', tag: 'oldnavy' } }) }); await page.waitForTimeout(300);
  assert.deepEqual(await shown(), []);
  await page.unroute(backend.url + '**'); await page.reload(); await page.waitForSelector('.store, .card, .line, .panel'); await page.waitForTimeout(400); assert.equal((await list()).length, 0);
  assert.deepEqual(errors, []); await ctx.close();
});
test('offline: still opens and shows the last build', async () => {
  const { ctx, page } = await open(); await page.evaluate(() => navigator.serviceWorker.ready); await page.reload(); await page.waitForSelector('.store, .card, .line, .panel');
  site.state.down = true;
  try { await page.reload(); await page.waitForSelector('.card'); assert.match(await page.textContent('.stores'), /Aritzia/); } finally { site.state.down = false; }
  await ctx.close();
});
test('a failed store says so instead of pretending', async () => {
  const keep = site.state.overrides['/data/index.json'], d = structuredClone(files(data.data)['index.json']); Object.assign(d.stores.oldnavy, { ok: false, checkedAt: new Date(Date.now() - 864e5).toISOString() }); site.state.overrides['/data/index.json'] = JSON.stringify(d);
  try { const { ctx, page } = await open(); assert.match(await page.textContent('.stores'), /Couldn't check today/); await ctx.close(); } finally { site.state.overrides['/data/index.json'] = keep; }
});
test('shop: search, filters, sizes and a price limit work together', async () => {
  const { ctx, page, errors } = await open({ path: '#sizes' });
  await page.locator('.chip', { hasText: /^M$/ }).tap(); await tabTo(page, 'shop'); await page.waitForSelector('.tile');
  await page.fill('.search input', 'satin dress under $100'); await page.waitForSelector('.grid .card');
  for (const n of await page.locator('.grid .name').allTextContents()) assert.equal(n, 'Satin Slip Dress');
  for (const p of await page.locator('.grid .price').allTextContents()) assert.ok(+p.match(/\$([\d.]+)/)[1] <= 100);
  await page.fill('.search input', ''); await page.tap('[aria-label=Filters]'); await page.tap('dialog >> text=Only my sizes'); await page.tap('dialog >> text=Jeans'); await page.tap('dialog .btn'); await page.waitForSelector('.empty'); // these jeans state no size
  await page.tap('[aria-label="Remove My sizes"]'); await page.waitForSelector('.grid .card'); await page.tap('[aria-label="Remove Jeans"]'); await page.waitForSelector('.tile');
  assert.deepEqual(errors, []); await ctx.close();
});
test('for you: the quiz teaches it, picks follow, looks and lists are kept', async () => {
  const { ctx, page, errors } = await open({ path: '#home' });
  await page.tap('text=Start'); await page.waitForSelector('.mosaic'); for (const k of [0, 1, 2]) await page.locator('.mosaic button').nth(k).tap();
  await page.tap('text=Next (3 picked)'); await page.tap('.sticky .btn'); await page.tap('[aria-label=Green]'); await page.tap('.sticky .btn'); await page.tap('text=About $60'); await page.tap('text=See my picks');
  await page.waitForSelector('.grid .why'); await tabTo(page, 'home'); await page.waitForSelector('text=Picked for you'); await page.tap('text=Save look'); await tabTo(page, 'saved'); await page.tap('text=Looks'); assert.ok(await page.locator('.trio .card').count() >= 2);
  await tabTo(page, 'deals'); await page.locator('.card a').first().tap(); await page.locator('.pair .btn').first().tap(); await page.fill('dialog input', 'Vacation'); await page.tap('dialog .inline .btn'); await page.tap('dialog >> text=Done');
  await tabTo(page, 'saved'); await page.tap('.chip:has-text("Vacation")'); assert.equal(await page.locator('.card').count(), 1); assert.deepEqual(errors, []); await ctx.close();
});
test('saved things that got cheaper say so', async () => {
  const { ctx, page } = await open(); const i = data.data.items[5];
  await page.evaluate(i => localStorage.setItem('saved', JSON.stringify({ [i.i]: { ...i, at: 1, was: i.p + 20 } })), i); await page.goto('about:blank'); await page.goto(site.url + '#saved');
  await page.waitForSelector('text=$20 less than when you saved it'); await tabTo(page, 'home'); await page.waitForSelector('text=Price drops on your saves'); await ctx.close();
});
test('your say reaches the Sheet, and so does a store vote', async () => {
  const { ctx, page } = await open(); await tabTo(page, 'say'); await page.tap('text=I wish'); await page.fill('[name=say]', '=more shoes'); await page.tap('.panel .btn'); await page.waitForSelector('text=Thank you');
  assert.deepEqual([...backend.sheets['your say'].rows.at(-1).slice(1)].map(x => x.replace("'", '')), ['wish', '=more shoes']);
  await tabTo(page, 'stores'); await page.tap('text=Simons'); await page.waitForSelector('text=Simons, asked'); assert.equal(backend.sheets.requests.rows.at(-1)[1], 'Simons'); await ctx.close();
});
test('a kept search shows on For You, and can be stopped', async () => {
  const { ctx, page, errors } = await open({ path: '#shop' });
  await page.fill('.search input', 'satin dress'); await page.waitForSelector('.grid .card'); await page.tap('text=Keep looking for this'); await tabTo(page, 'home');
  const row = page.locator('.shelf', { hasText: "You're looking for this" }); assert.ok(await row.locator('h2', { hasText: 'Satin dress' }).count()); for (const n of await row.locator('.name').allTextContents()) assert.equal(n, 'Satin Slip Dress');
  await row.locator('text=See all').tap(); await page.tap('text=Stop looking for this'); await tabTo(page, 'home'); assert.equal(await row.count(), 0);
  assert.deepEqual(errors, []); await ctx.close();
});
test('a size set for one store wins there, and a list can hold a budget', async () => {
  const { ctx, page, errors } = await open({ path: '#sizes' }); const store = Object.keys(data.data.stores)[0], name = data.data.stores[store].name;
  await page.locator('.chip', { hasText: /^M$/ }).first().tap(); await page.locator('.chip', { hasText: name }).tap(); await page.locator('.panel .chip', { hasText: /^XS$/ }).tap();
  assert.deepEqual(await page.evaluate(s => { const m = JSON.parse(localStorage.me); return [m.sizes, m.fit[s]]; }, store), [['M'], ['XS']]);
  const i = data.data.items.find(i => i.s === store && i.p > 5);
  await page.evaluate(i => { localStorage.saved = JSON.stringify({ [i.i]: { ...i, at: 1, was: i.p } }); localStorage.lists = JSON.stringify([{ id: 'v', name: 'Trip', ids: [i.i] }]); }, i);
  await page.goto('about:blank'); await page.goto(site.url + '#saved'); await page.tap('.chip:has-text("Trip")'); await page.fill('[aria-label="Budget in dollars"]', String(Math.ceil(i.p) + 10)); await page.tap('.inline .btn'); await page.waitForSelector('text=/left of/');
  assert.deepEqual(errors, []); await ctx.close();
});
test('saved things say when your size comes back or sells out', async () => {
  const { ctx, page } = await open(); const i = data.data.items.find(i => i.z?.length && i.w === 'W'), z = i.z[0];
  const as = async (mine, was) => { await page.evaluate(([i, mine, was]) => { localStorage.me = JSON.stringify({ sizes: [mine], quiz: true }); localStorage.saved = JSON.stringify({ [i.i]: { ...i, z: was, at: 1, was: i.p } }); }, [i, mine, was]); await page.goto('about:blank'); await page.goto(site.url + '#saved'); await tabTo(page, 'home'); await page.waitForSelector('.store'); await tabTo(page, 'saved'); await page.waitForSelector('.card'); return page.locator('.card').textContent(); };
  const other = /^\d+$/.test(z) ? (+z > 20 ? '34' : '18') : '4X'; assert.ok(!i.z.includes(other));
  assert.match(await as(z, [other]), /Your size is back/); assert.match(await as(other, [other]), /Your size sold out/); assert.doesNotMatch(await as(z, i.z), /Your size/); await ctx.close();
});
test('a piece shows people wearing it, plays full screen, and drops a deleted video', async () => {
  const { ctx, page, errors } = await open(); const i = data.data.items.find(i => i.s === 'aritzia' && i.w === 'W'), kept = site.state.overrides['/data/aritzia.json'];
  const as = async n => { site.state.overrides['/data/aritzia.json'] = JSON.stringify([{ ...i, n }]); await page.goto('about:blank'); await page.goto(`${site.url}?n=${encodeURIComponent(n)}#item=${encodeURIComponent(i.i)}`); await page.waitForSelector('.item'); };
  await as('The Effortless Pant™ - Crepette™'); await page.locator('.worn').scrollIntoViewIfNeeded(); await page.waitForSelector('.clip iframe.ready');
  assert.ok(await page.locator('.clip iframe').count() <= 3, 'only the clips in view are loaded'); assert.match(await page.locator('.clip iframe').first().getAttribute('src'), /autoplay=1/); assert.match(await page.locator('.clip iframe').first().getAttribute('src'), /play_button=0/);
  assert.match(await page.getAttribute('.worn a.wide', 'href'), /search\?q=Aritzia%20The%20Effortless%20Pant$/); assert.match(await page.textContent('.worn a.wide'), /Search TikTok/); assert.equal(await page.locator('.worn header p').count(), 0);
  await page.evaluate(() => { document.querySelector('.worn .row').scrollLeft = 260; }); await page.waitForFunction(() => document.querySelectorAll('.clip').length === 5); await shot(page, 'worn');
  await page.locator('.clip').first().tap(); const f = page.locator('.clips iframe'); assert.match(await f.getAttribute('src'), /autoplay=1/); const one = await f.getAttribute('src'); await shot(page, 'clip');
  const heard = src => page.frames().filter(x => x.url().includes('/player/') && (x.url() === src) === true)[0].evaluate(() => got);
  const behind = await page.locator('.clip iframe').first().getAttribute('src'); assert.equal(await page.locator('.clip iframe.ready').count(), 0, 'a resting preview is covered'); assert.equal((await heard(behind)).at(-1), 'pause', 'previews rest while one is open'); assert.match(behind, /force_muted=1/, 'previews never make a sound');
  assert.ok(!(await heard(one)).includes('unMute'), 'starts silent'); await page.tap('.clips .sound'); await page.waitForTimeout(200); assert.ok((await heard(one)).includes('unMute')); assert.equal(await page.textContent('.clips .sound'), 'Sound on');
  await page.tap('[aria-label="Next video"]'); assert.notEqual(await f.getAttribute('src'), one); await page.tap('.clips .save'); await page.tap('.clips [aria-label=Close]'); await page.waitForTimeout(200); assert.deepEqual((await heard(behind)).slice(-2), ['mute', 'play']); assert.ok(await page.evaluate(id => JSON.parse(localStorage.saved)[id], i.i));
  await as('Cozy Sweatfleece Mega Jogger'); assert.match(await page.textContent('.worn header'), /Sweatfleece, so the cut may differ/);
  await page.waitForSelector('.clip.still'); assert.equal(await page.locator('.clip.still iframe.ready').count(), 0, 'a refused clip shows the photo, not a play button'); await page.locator('.worn').scrollIntoViewIfNeeded(); await shot(page, 'still');
  await page.locator('.clip.still').first().tap(); await page.waitForSelector('.clips iframe.ready'); assert.ok(!(await page.getAttribute('.clips iframe', 'src')).includes('play_button=0')); await page.tap('.clips [aria-label=Close]');
  await as('Quiet Skirt'); assert.equal(await page.locator('.worn').count(), 0); assert.match(await page.getAttribute('a.wide', 'href'), /tiktok\.com\/search\?q=Aritzia%20Quiet%20Skirt/); site.state.overrides['/data/aritzia.json'] = kept;
  assert.deepEqual(errors, []); await ctx.close();
});
test('installable: standalone manifest, icons, Apple tags', async () => {
  const m = JSON.parse(await readFile(root + '/manifest.webmanifest')), html = await readFile(root + '/index.html', 'utf8');
  assert.equal(m.display, 'standalone'); for (const i of m.icons) { const b = await readFile(`${root}/${i.src}`); assert.equal(`${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`, i.sizes); }
  assert.match(html, /apple-mobile-web-app-capable/); assert.match(html, /apple-touch-icon/);
});
