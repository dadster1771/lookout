import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { run } from '../src/run.mjs';
import { files, published } from '../src/collect.mjs';
import { algoliaHit, priced, REAL_NON_WOMEN, REAL_TODDLER, onStyle, stores, swatch } from './fixtures/make.mjs';

const config = JSON.parse(await readFile(new URL('../config/watches.json', import.meta.url)));
const fresh = () => ({ stores: {}, outbox: [] });
const hits = (n, pct, from = 1) => Array.from({ length: n }, (_, i) => algoliaHit(from + i, { price: priced(40 + (i % 160), pct) }));
const go = (world, state = fresh(), day = 1, extra = {}) => run({ config, state, fetchImpl: stores(world).fetchImpl, now: new Date(Date.UTC(2027, 0, day, 14)), ...extra });
const many = (type, n, o) => Array.from({ length: n }, () => onStyle(type, 1, o));
const base = { women: many('womens tops', 60, { pct: 0 }), men: many('mens tees', 60, { pct: 0 }) };
const every = (r, s) => r.data.items.filter(i => i.s === s), of = (r, s) => every(r, s).filter(i => i.q);
const said = r => r.state.outbox.map(m => m.title);

test('threshold: 20% is in, 19% is out', async () => {
  const r = await go({ ...base, aritzia: [algoliaHit(1, { pct: 20 }), algoliaHit(2, { pct: 19 })] });
  assert.deepEqual(of(r, 'aritzia').map(i => i.i), ['aritzia:1']); assert.equal(every(r, 'aritzia').length, 2); assert.deepEqual(said(r), []);
});
test('Aritzia: men, kids, pets, unknown departments, accessories and duplicates stay out', async () => {
  const aritzia = [...REAL_NON_WOMEN, algoliaHit(5, { dept: 'X', pct: 50 }), algoliaHit(6, { subDept: ['Belt'], pct: 50 }), algoliaHit(7, { subDept: ['Hoverboard'], pct: 50 }), algoliaHit(8), algoliaHit(8, { dup: true }), algoliaHit(8, { color: '2' })];
  const r = await go({ ...base, aritzia });
  assert.deepEqual(of(r, 'aritzia').map(i => [i.i, i.k]), [['aritzia:8', 2]]);
  assert.match(r.log.find(l => l.store === 'aritzia').warnings.join(), /"X" left out.*"Hoverboard" left out/);
});
test('Aritzia: more than 1,000 results are all read', async () => {
  const r = await go({ ...base, aritzia: [...hits(1500, 25), ...hits(900, 40, 5000)] });
  assert.equal(of(r, 'aritzia').length, 2400);
});
test('same sale is announced once, and deepening reads as an increase', async () => {
  let r = await go({ ...base, aritzia: hits(831, 20) }); assert.deepEqual(said(r), ['Aritzia sale: up to 20% off']);
  const quiet = s => ({ ...s, outbox: [] });
  r = await go({ ...base, aritzia: hits(831, 20) }, quiet(r.state), 2); assert.deepEqual(said(r), []);
  r = await go({ ...base, aritzia: hits(871, 20) }, quiet(r.state), 3); assert.deepEqual(said(r), []);
  r = await go({ ...base, aritzia: hits(900, 40) }, quiet(r.state), 12); assert.deepEqual(said(r), ['Aritzia: now up to 40% off, up from 20%']);
  r = await go({ ...base, aritzia: [...hits(900, 40), algoliaHit(9999, { pct: 81 })] }, quiet(r.state), 13); assert.deepEqual(said(r), []);
  r = await go({ ...base, aritzia: [] }, quiet(r.state), 30); assert.deepEqual(said(r), []);
});
test('Old Navy: a dozen clearance items are silent, and so are hundreds', async () => {
  for (const n of [12, 300]) {
    const r = await go({ ...base, women: [...many('womens tops', 600, { pct: 0 }), ...many('womens tops', n, { pct: 60, priceType: 'M' })] });
    assert.deepEqual(said(r), []); assert.equal(of(r, 'oldnavy').length, n); assert.ok(of(r, 'oldnavy').every(i => i.x));
  }
});
test('Old Navy: 200 scattered items out of 8,000 are silent, a department-wide 50% fires', async () => {
  let r = await go({ ...base, women: [...many('womens tops', 7800, { pct: 0 }), ...many('womens tops', 200)] }); assert.deepEqual(said(r), []);
  r = await go({ ...base, men: ['tees', 'jeans', 'shirts', 'sweaters'].flatMap(t => [...many('mens ' + t, 30), ...many('mens ' + t, 40, { pct: 0 })]) });
  assert.deepEqual(said(r), ["Old Navy: 50% off men's styles"]);
});
test('Old Navy: the announced jeans event of 2026-12-27', async () => {
  const wj = [...many('womens jeans', 80, { flag: '2 Days Only Deal' }), ...many('womens jeans', 20, { pct: 60, priceType: 'M' })], mj = many('mens jeans', 60);
  const r = await go({ women: [...base.women, ...many('womens tops', 300, { pct: 20, flag: 'Extra 15% Off $80+' }), ...wj], men: [...many('mens tees', 200, { pct: 0 }), ...mj], cids: { 85729: wj, 5199: mj }, deals: { Women: [['50% Off Almost All Jeans', 85729]], Men: [['50% Off Almost All Jeans', 5199]] } });
  assert.deepEqual(said(r), ["Old Navy: 50% off women's and men's jeans"]);
  assert.equal(r.state.outbox[0].body, '140 styles at 50% off or more. Extra 15% off $80+.');
});
test('Old Navy: an announcement the products do not back up is silent', async () => {
  const tops = [...many('womens tops', 200, { pct: 0 }), ...many('womens tops', 5)];
  assert.deepEqual(said(await go({ ...base, women: tops, cids: { 9: tops }, deals: { Women: [['50% Off Tops', 9]] } })), []);
});
test('Old Navy: below its bar is silent, even storewide', async () => {
  assert.deepEqual(said(await go({ women: many('womens tops', 100, { pct: 40 }), men: many('mens tees', 100, { pct: 40 }) })), []);
});
test('children at 50% off produce no item, no count and no notification', async () => {
  const kids = [...many('girls jeans', 70), ...Array.from({ length: 40 }, (_, i) => ({ ...REAL_TODDLER, styleId: 't' + i, styleColors: [{ ...REAL_TODDLER.styleColors[0], ccId: 't' + i }] }))];
  const r = await go({ women: [...base.women, ...kids], men: base.men, cids: { 6054: kids }, deals: { Girls: [['50% Off All Girls Styles', 6054]] } });
  assert.deepEqual(said(r), []); assert.deepEqual(of(r, 'oldnavy'), []);
  // Even if the store filed a kids' page under Women.
  const bad = await go({ women: [...base.women, ...kids], men: base.men, cids: { 6054: kids }, deals: { Women: [['50% Off All Girls Styles', 6054]] } });
  assert.deepEqual(said(bad), []);
});
test('a stacked offer states both parts and is judged on the real total', async () => {
  const r = await go({ ...base, women: many('womens dresses', 100, { flag: '50% Off + Extra 20% Off' }) });
  assert.deepEqual(said(r), ["Old Navy: 50% off, plus an extra 20% women's styles"]);
  assert.match(r.state.outbox[0].body, /60% off/); assert.equal(of(r, 'oldnavy')[0].d, 60); assert.equal(of(r, 'oldnavy')[0].p, 19.99); assert.match(of(r, 'oldnavy')[0].e, /^Tagged \$24\.99\. An extra 20%/);
  const under = await go({ ...base, women: many('womens dresses', 100, { pct: 40, flag: 'Extra 20% Off' }) }); assert.equal(of(under, 'oldnavy')[0].d, 52);
  const cond = await go({ ...base, women: many('womens dresses', 100, { pct: 45, flag: 'Extra 15% Off $80+' }) }); assert.equal(of(cond, 'oldnavy').length, 0);
});
test('a store failing is reported, never invented, and does not disturb memory or the other store', async () => {
  const world = { ...base, aritzia: hits(50, 30) }, one = await go(world);
  const two = await go({ ...world, fail: { aritzia: true } }, one.state, 2, { previous: one.data });
  assert.equal(two.failures.length, 1); assert.equal(two.metrics.ok, false); assert.equal(two.data.stores.aritzia.ok, false); assert.equal(two.data.stores.aritzia.checkedAt, one.data.stores.aritzia.checkedAt);
  assert.deepEqual(of(two, 'aritzia'), of(one, 'aritzia')); assert.ok(two.data.more['aritzia:1']); assert.deepEqual(two.state.stores.aritzia, one.state.stores.aritzia); assert.equal(two.data.stores.oldnavy.ok, true);
  const first = await go({ ...world, fail: { aritzia: true, oldnavy: true } }); assert.deepEqual(every(first, 'aritzia').concat(every(first, 'oldnavy')), []); assert.deepEqual(said(first), []); assert.equal(first.failures.length, 2);
});
test('unsent news is retried the next day, then dropped', async () => {
  const world = { ...base, aritzia: hits(50, 30) }, one = await go(world);
  assert.equal((await go(world, one.state, 2)).state.outbox.length, 1); assert.equal((await go(world, one.state, 3)).state.outbox.length, 0);
});
test('Aritzia: each colour is priced by its own price, never the lowest of the whole garment', async () => {
  // Seen live on 2026-12-27: the record said $111, the page said $133.20, because another colour was cheaper.
  const h = algoliaHit(118495, { color: '37627', recordPrice: { min: 111, max: 148, discount: 25 }, colours: [swatch('37627', { min: 133.2, max: 148, discount: 10 }), swatch('2', { max: 148 }), swatch('3', { min: 111, max: 148, discount: 25 }, 1, { sizes: [] })] });
  const r = await go({ ...base, aritzia: [h] }), i = every(r, 'aritzia')[0];
  assert.deepEqual([i.p, i.r, i.d, i.q, i.m, i.k], [133.2, 148, 10, undefined, 1, 2]);
  assert.deepEqual(r.data.more[i.i].map(c => [c[2], c[4]]), [[133.2, 10], [148, 0]]); assert.deepEqual(i.z, ['XXS', 'S', 'M']);
});
test('Gap and Old Navy: sizes come from the store, children and unknown types stay out, Gap never alerts', async () => {
  const gap = [onStyle('petite jeans', 1, { id: '1', sizes: ['1|61|1|747'], pct: 60 }), onStyle('body active bottoms', 1, { id: '2', sizes: ['1|3|1|17', '1|3|1|16'] }), onStyle('mens tees', 1, { id: '3' }), onStyle('womens bags', 1, { id: '4' }), onStyle('womens tees', 1, { id: '5', name: 'Tee for Toddler' }), ...many('petite sweaters', 200, { pct: 70 })];
  const r = await go({ ...base, gap }), at = id => r.data.items.find(i => i.i === 'gap:' + id);
  assert.deepEqual(at(1).z, ['M', '8']); assert.deepEqual(at(2).z, ['M', 'L']); for (const n of [3, 4, 5]) assert.equal(at(n), undefined);
  assert.deepEqual(said(r), []); assert.equal(r.data.stores.gap.browse, 1);
});
const shirt = (id, o = {}) => ({ id, title: 'Linen Shirt', handle: 'linen-shirt', product_type: 'Tops', tags: [], created_at: '2026-12-30', options: [{ name: 'Color' }, { name: 'Size' }], images: [{ src: 'https://cdn.shopify.com/a.jpg', variant_ids: [] }], variants: [{ id: 1, option1: 'Sage', option2: 'S', price: '40.00', compare_at_price: '80.00', available: true }, { id: 2, option1: 'Sage', option2: 'M', price: '30.00', compare_at_price: '80.00', available: false }, { id: 3, option1: 'Black', option2: 'L', price: '80.00', compare_at_price: null, available: true }], ...o });
test('independent shops: Canadian dollars only, sold out sizes left out, scope fails closed', async () => {
  const watch = { id: 'shop', name: 'Shop', adapter: 'shopify', host: 'shop.test', browse: true, scope: { depts: ['W'] }, scopeText: 'x', rule: { type: 'sale_depth', threshold: 30, mode: 'depth', minCount: 1, countBy: 'product' } };
  const buy = async (products, o = {}) => run({ config: { watches: [{ ...watch, ...o }] }, state: fresh(), now: new Date('2027-01-05'), fetchImpl: stores({ shops: { 'shop.test': { products, ...o } } }).fetchImpl });
  let r = await buy([shirt(1), shirt(2, { product_type: 'Gift Card' }), shirt(3, { title: "Men's Shirt" }), shirt(4, { product_type: 'Mystery', title: 'Mystery' }), shirt(5, { title: 'Girls Shirt' })]);
  assert.deepEqual(r.data.items.map(i => [i.i, i.p, i.r, i.d, i.z.join(), i.f.join(), i.h]), [['shop:1', 40, 80, 50, 'S,L', 'Green,Black', 1]]);
  r = await buy([shirt(6, { title: 'Linen Shirt - Last Call' }), shirt(7, { title: 'Teen Linen Shirt' })]); assert.deepEqual(r.data.items.map(i => [i.i, i.n, !!i.x]), [[r.data.items[0].i, 'Linen Shirt', true]]);
  r = await buy([shirt(1)], { currency: 'USD' }); assert.match(r.failures[0], /not Canadian/); assert.deepEqual(r.data.items, []);
  r = await buy([shirt(1), shirt(2, { tags: ['womens'] }), shirt(3, { tags: ['womens', 'mens'] })], { mixed: true }); assert.deepEqual(r.data.items.map(i => i.i), ['shop:2']);
});
test('Banana Republic and Athleta join the shop; a shop that never answered is left out quietly', async () => {
  const r = await go({ ...base }), a = every(r, 'athleta')[0];
  assert.equal(every(r, 'banana')[0].c, 'Blazers'); assert.deepEqual([a.c, a.p, a.r, a.d], ['T-Shirts', 42, 70, 40]);
  assert.equal(r.data.stores.knix, undefined); assert.deepEqual(r.failures, []); assert.match(r.log.find(l => l.store === 'knix').skipped, /429/);
});
test('day to day: new arrivals, price drops and the lowest price seen', async () => {
  const at = (r, id) => r.data.items.find(i => i.i === 'aritzia:' + id), one = await go({ ...base, aritzia: [algoliaHit(1, { pct: 10 })] });
  assert.equal(at(one, 1).j, undefined);
  const two = await go({ ...base, aritzia: [algoliaHit(1, { pct: 40 }), algoliaHit(2, { pct: 10 })] }, one.state, 2, { previous: one.data });
  assert.deepEqual([at(two, 1).p, at(two, 1).y, at(two, 1).l], [51, [76.5, '2027-01-02'], 76.5]); assert.equal(at(two, 2).j, '2027-01-02');
  const three = await go({ ...base, aritzia: [algoliaHit(1, { pct: 20 })] }, two.state, 3, { previous: two.data });
  assert.equal(at(three, 1).y, undefined); assert.equal(at(three, 1).l, 51);
  const back = files(two.data), site = 'https://x.test/', got = await published(site, async u => { const b = back[new URL(u).pathname.replace('/data/', '')]; return new Response(JSON.stringify(b), { status: b ? 200 : 404 }); });
  assert.deepEqual(got.items.length, two.data.items.length); assert.deepEqual(got.more, two.data.more); assert.equal(await published(site, async () => new Response('', { status: 404 })), null);
});
test('efficiency: requests per run stay small and no model is involved', async () => {
  const worst = await go({ ...base, aritzia: [...hits(1500, 25), ...hits(900, 40, 5000)] }); assert.ok(worst.metrics.requests <= 40, `${worst.metrics.requests} requests at worst`);
  const s = stores({ ...base, aritzia: [...hits(500, 25), ...hits(400, 40, 5000)] });
  const r = await run({ config, state: fresh(), fetchImpl: s.fetchImpl });
  assert.ok(r.metrics.requests <= 34, `${r.metrics.requests} requests`); assert.equal(r.metrics.tokens, 0);
  assert.ok(s.calls.every(u => /algolia\.net|gapcanada\.ca|knix\.ca/.test(new URL(u).host)));
});

test('a store read in the last hours is not asked again, unless a full read is wanted', async () => {
  const one = await go(base), again = { config, state: one.state, previous: one.data, now: new Date(Date.UTC(2027, 0, 1, 16)) }, s = stores(base);
  const two = await run({ ...again, fetchImpl: s.fetchImpl });
  assert.equal(s.calls.filter(u => !/knix/.test(u)).length, 0); assert.deepEqual(two.failures, []); assert.equal(two.data.items.length, one.data.items.length); assert.deepEqual(two.data.more, one.data.more);
  assert.ok(Object.values(two.data.stores).every(x => x.ok && x.checkedAt === one.data.builtAt)); assert.deepEqual(two.state.outbox, one.state.outbox);
  const full = stores(base); await run({ ...again, full: true, fetchImpl: full.fetchImpl }); assert.ok(full.calls.length > 10);
});
test('a store that says no is asked once and left alone, and its last reading stays with its own date', async () => {
  const one = await go(base), s = stores(base), asked = [];
  const two = await run({ config, state: one.state, previous: one.data, now: new Date(Date.UTC(2027, 0, 2, 14)), fetchImpl: async (u, o) => { if (/api\.gapcanada/.test(u)) { asked.push(u); return new Response('', { status: 403 }); } return s.fetchImpl(u, o); } });
  assert.equal(asked.length, 1); assert.equal(two.failures.length, 4); assert.equal(two.data.stores.gap.ok, false); assert.equal(two.data.stores.gap.checkedAt, one.data.builtAt); assert.equal(two.data.stores.aritzia.ok, true);
});
test('sizes are kept between size days, never lost when the extras fail', async () => {
  const world = { ...base, gap: many('womens tops', 30, { pct: 0 }).map(x => ({ ...x, sizes: ['1|3|1|17'] })) };
  const one = await go(world), z = r => every(r, 'gap').map(i => i.z?.join()).join(' ');
  assert.match(z(one), /\w/); const counts = [];
  for (const day of [2, 3]) { const two = await go(world, one.state, day, { previous: one.data }); counts.push(two.metrics.requests); assert.equal(z(two), z(one)); assert.ok(two.data.stores.gap.sizesAt); }
});
