import test from 'node:test';
import assert from 'node:assert/strict';
import { stack, parseOffer, checkedPct } from '../src/lib/offers.mjs';
import { oldNavyType, wordCategory, notAdultWomen } from '../src/lib/categories.mjs';
import { announced } from '../src/adapters/gapinc.mjs';
import { decide } from '../src/state.mjs';
import { wants, allowedEndpoint } from '../src/send.mjs';
import { sizeTokens, sortSizes, family } from '../src/lib/facts.mjs';
import { menu } from './fixtures/make.mjs';

test('50% plus an extra 20% is 60%, not 70%', () => { assert.equal(stack(50, 20), 60); assert.equal(stack(50, 15), 57); });
test('store wording: unconditional extras stack, conditional ones do not', () => {
  assert.deepEqual(parseOffer('50% Off + Extra 20% Off').extra, { pct: 20, conditional: false, text: 'Extra 20% off' });
  assert.equal(parseOffer('50% Off All Jeans, plus an additional 20% off').extra.conditional, false);
  const real = parseOffer('Hot Deal + Extra 15% Off $80+');
  assert.equal(real.pct, null); assert.equal(real.extra.conditional, true); assert.equal(real.extra.text, 'Extra 15% off $80+');
  assert.equal(parseOffer('Extra 20% Off with code SAVE').extra.conditional, true);
  assert.equal(parseOffer('Clearance Up To 70% Off + Extra 15% Off When You Spend $80+').pct, null);
  assert.equal(parseOffer('50% Off Almost All Jeans').pct, 50);
});
test('a price that disagrees with its own percentage is dropped', () => {
  assert.equal(checkedPct(18.49, 36.99, '50'), 50); assert.equal(checkedPct(59.5, 85, 30), 30);
  assert.equal(checkedPct(30, 36.99, '50'), null); assert.equal(checkedPct(18, 36, ''), null); assert.equal(checkedPct(49.99, 49.99, ''), 0); assert.equal(checkedPct(0, 40, 100), null);
});
test('children and unknown types never count as adult', () => {
  for (const t of ['toddler boy sweatshirts & sweatpants', 'girls jeans', 'boys tees', 'baby girl', 'needs wpt', 'maternity accessories', '', undefined]) assert.equal(oldNavyType(t).dept, null, String(t));
  assert.equal(oldNavyType('womens jeans', 'Jeans for Girls').dept, null);
  assert.deepEqual(oldNavyType('womens jeans', 'OG Jeans'), { dept: 'W', category: 'Jeans' }); assert.deepEqual(oldNavyType('z mens socks'), { dept: 'M', category: 'Underwear & Socks' });
  assert.equal(oldNavyType('womens beauty').category, null); assert.equal(oldNavyType('womens something new').category, undefined);
});
test('announced promotions come only from Women and Men', () => {
  const html = menu({ Women: [['50% Off Almost All Jeans', 85729], ['Boxing Day Sale', 26190], ['Clearance: Up to 70% Off', 5]], Men: [['40% Off "Everything"', 1031099]], Girls: [['50% Off All Girls Styles', 6054]] });
  assert.deepEqual(announced(html, { depts: ['W', 'M'] }).map(p => [p.dept, p.pct, p.cid, p.whole]), [['W', 50, '85729', false], ['M', 40, '1031099', true]]);
});
test('the scenario table from the brief', () => {
  const day = n => new Date(Date.UTC(2027, 0, n)).toISOString().slice(0, 10), h = d => d && { depth: d, level: 1 };
  const table = [[1, 20, 'start'], [2, 20, null], [3, 20, null], [12, 40, 'deeper'], [13, 40, null], [30, null, null]];
  let s;
  for (const [d, depth, want] of table) { const r = decide(s, h(depth), day(d)); s = r.state; assert.equal(r.event?.kind ?? null, want, `day ${d}`); if (want === 'deeper') assert.equal(r.event.from, 20); }
});
test('shallower is silent, a one day blip does not repeat the news, and a settled drop re-arms', () => {
  let s = decide(null, { depth: 40, level: 1 }, 'd1').state;
  const say = (d, on) => { const r = decide(s, d && { depth: d, level: 1 }, on); s = r.state; return r.event?.kind ?? null; };
  assert.equal(say(30, 'd2'), null); assert.equal(say(40, 'd3'), null); assert.equal(say(null, 'd4'), null); assert.equal(say(40, 'd5'), null);
  for (const d of ['d6', 'd6', 'd6', 'd6', 'd7']) assert.equal(say(20, d), null);
  assert.equal(s.told.depth, 40); assert.equal(say(20, 'd8'), null); assert.equal(s.told.depth, 20); assert.equal(say(30, 'd9'), 'deeper');
  for (const d of ['e1', 'e2', 'e3']) assert.equal(say(null, d), null);
  assert.equal(say(20, 'e4'), 'start');
});
test('a jeans sale growing to a whole department at the same depth is news once', () => {
  let r = decide(null, { depth: 50, level: 1 }, 'a'); r = decide(r.state, { depth: 50, level: 2 }, 'b'); assert.equal(r.event.kind, 'wider');
  assert.equal(decide(r.state, { depth: 50, level: 2 }, 'c').event, null); assert.equal(decide(r.state, { depth: 50, level: 1 }, 'c').event, null);
});
test('who gets a message', () => {
  const m = { id: 'x', store: 'aritzia' }, now = new Date('2027-01-10');
  assert.equal(wants({}, m, now), true); assert.equal(wants({ muted: ['aritzia'] }, m, now), false); assert.equal(wants({ sent: ['x'] }, m, now), false);
  assert.equal(wants({ freq: 'weekly', lastSentAt: '2027-01-08' }, m, now), false); assert.equal(wants({ freq: 'weekly', lastSentAt: '2027-01-02' }, m, now), true);
  assert.equal(allowedEndpoint('https://web.push.apple.com/abc'), true); assert.equal(allowedEndpoint('https://push.apple.com.evil.test/'), false); assert.equal(allowedEndpoint('http://web.push.apple.com/'), false);
});
test('sizes and colours mean the same thing whichever store they came from', () => {
  assert.deepEqual(['2XS', 'Small', '8:M', '0/25', 'US 4', 'XS/S', 'One Size', '37 EU', '00:XXS/XS'].map(sizeTokens), [['XXS'], ['S'], ['8', 'M'], ['0', '25'], ['4'], ['XS', 'S'], ['One size'], [], ['00', 'XXS', 'XS']]);
  assert.deepEqual(sortSizes(['8', 'M', 'XS', '00']), ['XS', 'M', '00', '8']);
  assert.deepEqual([family('CACAO NIB BROWN'), family('Dark Wash'), family('x', 'Tan'), family('Zzz')], ['Brown', 'Blue', 'Beige', null]);
});
test('garment words: clothing is recognised, everything else is left out', () => {
  const t = { 'Midi Skirts': 'Skirts', 'Cami Dress': 'Dresses', 'Straight Leg Jeans': 'Jeans', 'Short Sleeve Shirt': 'Tops', 'Wool Coat': 'Coats & Jackets', 'Yoga Leggings': 'Activewear', Sweatpants: 'Pants', 'Sports Bra': 'Underwear & Socks', 'Leather Belt': null, 'Gift Card': null, Mystery: undefined };
  for (const [k, v] of Object.entries(t)) assert.equal(wordCategory(k), v, k);
  for (const x of ["Men's Tee", 'Girls Dress', 'Baby Romper', 'Dog Hoodie']) assert.equal(notAdultWomen(x), true, x);
  for (const x of ['Boyfriend Jeans', 'Baby Tee', "Women's Tee", 'Boy Short']) assert.equal(notAdultWomen(x), false, x);
});
