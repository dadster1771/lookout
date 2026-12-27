// Learns what someone likes from what they do, on their own phone. Plain arithmetic, no service, nothing sent anywhere.
const DULL = new Set('the and for with from women womens woman size new long short sleeve sleeved high mid low rise waist waisted knit classic everyday essential soft fit made cotton blend set pack solid original'.split(' '));
export const words = n => [...new Set(String(n).toLowerCase().normalize('NFD').replace(/[^a-z ]+/g, ' ').split(' ').filter(w => w.length > 3 && !DULL.has(w)))];
const band = p => (p < 30 ? 'a' : p < 60 ? 'b' : p < 110 ? 'c' : p < 200 ? 'd' : 'e');
export const features = i => ['c:' + i.c, 's:' + i.s, 'p:' + band(i.p), ...(i.f || []).slice(0, 3).map(f => 'f:' + f), ...(i.b ? ['b:' + i.b] : []), ...words(i.n).slice(0, 6).map(w => 'w:' + w)];
// How much each kind of clue counts. A garment type says more than a price band.
const WEIGHT = { c: 1.4, s: .6, p: .5, f: .8, b: .9, w: 1 };

export function learn({ saved = {}, no = {}, seen = [], loved = [], colours = [], stores = [] } = {}) {
  const t = {};
  const add = (i, by) => { if (i?.n) for (const f of features(i)) t[f] = (t[f] || 0) + by; };
  for (const i of Object.values(saved)) add(i, 3);
  for (const i of loved) add(i, 2.5);
  for (const i of seen) add(i, .5);
  for (const i of Object.values(no)) add(i, -2);
  for (const c of colours) t['f:' + c] = (t['f:' + c] || 0) + 5;
  for (const s of stores) t['s:' + s] = (t['s:' + s] || 0) + 4;
  return t;
}
export const knows = t => Object.values(t).some(v => v > 0);
const squash = v => v / (4 + Math.abs(v)); // the tenth sweater says little the third one did not
const hash = s => { let h = 2166136261; for (let k = 0; k < s.length; k++) h = Math.imul(h ^ s.charCodeAt(k), 16777619); return (h >>> 0) / 4294967296; };

export function score(i, t, { budget = 0, day = '' } = {}) {
  let sum = 0, top = null, best = .12;
  for (const f of features(i)) { const v = squash(t[f] || 0) * WEIGHT[f[0]]; sum += v; if (v > best && f[0] !== 'p') { best = v; top = f; } }
  if (budget && i.p > budget) sum -= Math.min(2, (i.p / budget - 1) * 2);
  sum += i.d >= 20 ? .25 : 0;
  sum += i.v >= 4.4 && i.vc >= 20 ? .2 : 0;
  sum += i.h || i.j === day ? .15 : 0;
  sum += hash(i.i + day) * .5; // a little reshuffle each day so it never goes stale
  return { score: sum, why: top };
}
export function reason(why) {
  if (!why) return null;
  const [k, v] = [why[0], why.slice(2)];
  return { c: `You like ${v.toLowerCase()}`, f: `You like ${v.toLowerCase()}`, b: `You like ${v}`, w: `Because you like "${v}"`, s: null }[k];
}
// Best first, without ten near-identical things in a row.
export function pick(items, t, opts = {}, count = Infinity) {
  const ranked = items.map(i => ({ i, ...score(i, t, opts) })).sort((a, b) => b.score - a.score);
  const out = [], wait = [], recent = [];
  const clash = r => recent.slice(-3).some(x => x.i.n === r.i.n) || recent.slice(-3).filter(x => x.i.c === r.i.c).length >= 2;
  const push = r => { out.push(r); recent.push(r); };
  for (const r of ranked) {
    if (out.length >= count) break;
    for (let k = 0; k < wait.length;) { if (!clash(wait[k])) push(wait.splice(k, 1)[0]); else k++; if (k > 12) break; }
    clash(r) ? wait.push(r) : push(r);
  }
  return [...out, ...wait].slice(0, count);
}
export function similar(item, items, count = 12) {
  const mine = words(item.n), fam = new Set(item.f || []);
  return items.filter(i => i.i !== item.i && i.c === item.c && i.w === item.w && i.n !== item.n)
    .map(i => ({ i, s: mine.filter(w => i.n.toLowerCase().includes(w)).length * 2 + (i.f || []).filter(f => fam.has(f)).length * .6 - Math.abs(Math.log(i.p / item.p)) }))
    .sort((a, b) => b.s - a.s).slice(0, count).map(x => x.i);
}

const NEUTRAL = new Set(['Black', 'White', 'Grey', 'Beige', 'Brown']);
const LAYER = ['Coats & Jackets', 'Blazers', 'Sweaters'], TOP = ['Tops', 'T-Shirts'], BOTTOM = ['Jeans', 'Pants', 'Skirts'];
const goes = (a, b) => { const x = a.f?.[0], y = b.f?.[0]; return !x || !y || x === y || NEUTRAL.has(x) || NEUTRAL.has(y) || x === 'Blue' && ['White', 'Pink'].includes(y); };
export function outfit(items, t, { start = null, seed = '', ...opts } = {}) {
  const from = (cats, picked) => {
    const pool = pick(items.filter(i => cats.includes(i.c) && i.g && (i.f || []).length && !picked.includes(i) && picked.every(p => goes(p, i))), t, { ...opts, day: seed + cats[0] }, 40).map(r => r.i);
    return pool[Math.floor(hash(seed + cats.join()) * Math.min(pool.length, 24))];
  };
  const out = start ? [start] : [];
  const has = cats => out.some(i => cats.includes(i.c));
  if (!start && hash(seed + 'dress') < .25) { const d = from(['Dresses'], out); if (d) out.push(d); }
  if (!has(['Dresses'])) { if (!has(TOP) ) { const x = from(TOP, out); if (x) out.push(x); } if (!has([...BOTTOM, 'Shorts'])) { const x = from(BOTTOM, out); if (x) out.push(x); } }
  if (!has(LAYER)) { const x = from(LAYER, out); if (x) out.push(x); }
  return out;
}

const SAME = {
  jumper: 'sweater', trousers: 'pants', trouser: 'pants', tee: 't shirt', tees: 't shirt', tshirt: 't shirt', hoodie: 'sweatshirts', hoody: 'hoodie|sweatshirts', gown: 'dresses', gray: 'grey', pjs: 'sleepwear', pajamas: 'sleepwear', pyjamas: 'sleepwear',
  lounge: 'sleepwear', workout: 'activewear', gym: 'activewear', leggings: 'legging', navy: 'blue', cream: 'white', burgundy: 'red', jacket: 'coats jackets', coat: 'coats jackets',
};
const stem = w => (w.length > 4 ? w.replace(/(sses)$/, 'ss').replace(/([^s])s$/, '$1') : w);
export const indexText = (i, store) => ` ${i.n} ${i.c} ${(i.f || []).join(' ')} ${i.b || ''} ${store} ${i.w === 'M' ? 'mens men' : 'womens women'}`.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f’']/g, '').replace(/[^a-z0-9$]+/g, ' ');
export function searcher(query) {
  const q = query.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f’']/g, '').trim();
  const under = /(?:under|below|less than|<)\s*\$?(\d+)/.exec(q), rest = q.replace(under?.[0] ?? '\u0000', ' ');
  const need = rest.split(/[^a-z0-9]+/).filter(w => w && !['for', 'and', 'the', 'a', 'in', 'on', 'with'].includes(w)).map(w => [w, stem(w), ...(SAME[w] || '').split('|').filter(Boolean).map(stem)]);
  return (text, i) => (!under || i.p <= +under[1]) && need.every(any => any.some(w => text.includes(' ' + w)));
}
export const inSize = (i, sizes) => !!i.z && i.z.some(z => z === 'One size' || sizes.includes(z));
