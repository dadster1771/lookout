import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { run } from '../src/run.mjs';
import { algoliaHit, priced, REAL_NON_WOMEN, REAL_TODDLER, onStyle, stores } from './fixtures/make.mjs';

const config = JSON.parse(await readFile(new URL('../config/watches.json', import.meta.url)));
const fresh = () => ({ stores: {}, outbox: [] });
const hits = (n, pct, from = 1) => Array.from({ length: n }, (_, i) => algoliaHit(from + i, { price: priced(40 + (i % 160), pct) }));
const go = (world, state = fresh(), day = 1, extra = {}) => run({ config, state, fetchImpl: stores(world).fetchImpl, now: new Date(Date.UTC(2027, 0, day, 14)), ...extra });
const many = (type, n, o) => Array.from({ length: n }, () => onStyle(type, 1, o));
const base = { women: many('womens tops', 60, { pct: 0 }), men: many('mens tees', 60, { pct: 0 }) };
const of = (r, s) => r.data.items.filter(i => i.s === s);
const said = r => r.state.outbox.map(m => m.title);

test('threshold: 20% is in, 19% is out', async () => {
  const r = await go({ ...base, aritzia: [algoliaHit(1, { pct: 20 }), algoliaHit(2, { pct: 19 })] });
  assert.deepEqual(of(r, 'aritzia').map(i => i.i), ['aritzia:1']); assert.deepEqual(said(r), []);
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
  assert.match(r.state.outbox[0].body, /60% off/); assert.equal(of(r, 'oldnavy')[0].d, 60);
  const under = await go({ ...base, women: many('womens dresses', 100, { pct: 40, flag: 'Extra 20% Off' }) }); assert.equal(of(under, 'oldnavy')[0].d, 52);
  const cond = await go({ ...base, women: many('womens dresses', 100, { pct: 45, flag: 'Extra 15% Off $80+' }) }); assert.equal(of(cond, 'oldnavy').length, 0);
});
test('a store failing is reported, never invented, and does not disturb memory or the other store', async () => {
  const world = { ...base, aritzia: hits(50, 30) }, one = await go(world);
  const two = await go({ ...world, fail: { aritzia: true } }, one.state, 2, { previous: one.data });
  assert.equal(two.failures.length, 1); assert.equal(two.metrics.ok, false); assert.equal(two.data.stores.aritzia.ok, false); assert.equal(two.data.stores.aritzia.checkedAt, one.data.stores.aritzia.checkedAt);
  assert.deepEqual(of(two, 'aritzia'), of(one, 'aritzia')); assert.deepEqual(two.state.stores.aritzia, one.state.stores.aritzia); assert.equal(two.data.stores.oldnavy.ok, true);
  const first = await go({ ...world, fail: { aritzia: true, oldnavy: true } }); assert.deepEqual(first.data.items, []); assert.deepEqual(said(first), []); assert.equal(first.failures.length, 2);
});
test('unsent news is retried the next day, then dropped', async () => {
  const world = { ...base, aritzia: hits(50, 30) }, one = await go(world);
  assert.equal((await go(world, one.state, 2)).state.outbox.length, 1); assert.equal((await go(world, one.state, 3)).state.outbox.length, 0);
});
test('efficiency: requests per run stay small and no model is involved', async () => {
  const worst = await go({ ...base, aritzia: [...hits(1500, 25), ...hits(900, 40, 5000)] }); assert.ok(worst.metrics.requests <= 20, `${worst.metrics.requests} requests at worst`);
  const s = stores({ ...base, aritzia: [...hits(500, 25), ...hits(400, 40, 5000)] });
  const r = await run({ config, state: fresh(), fetchImpl: s.fetchImpl });
  assert.ok(r.metrics.requests <= 6, `${r.metrics.requests} requests`); assert.equal(r.metrics.tokens, 0);
  assert.ok(s.calls.every(u => /algolia\.net|gapcanada\.ca/.test(new URL(u).host)));
});
