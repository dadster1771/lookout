// The daily run: read stores, apply rules, compare with what was last said, write the app's
// data. Ordinary code only. No model is called anywhere in here.
import { adapters } from './adapters/index.mjs';
import { rules } from './rules/index.mjs';
import { createHttp } from './lib/http.mjs';
import { ORDER } from './lib/categories.mjs';
import { sortSizes } from './lib/facts.mjs';
import { effective, atTill } from './lib/offers.mjs';
import { decide } from './state.mjs';
import { compose, headlineText } from './messages.mjs';

// One card per garment, showing its most discounted colour. Clearance colours get their own
// card so hiding clearance never hides a regular sale on the same garment.
export const CHUNKS = 16;
export const chunkOf = id => [...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % CHUNKS;
const colour = v => [v.colour, v.family, v.pay, v.regular, v.eff, sortSizes(v.sizes || []), v.url, v.imgs?.length ? v.imgs : [v.img].filter(Boolean)];

export function cards(watch, list, { before = null, today = '' } = {}) {
  const all = list.map(v => ({ ...v, pay: atTill(v.price, v.extra) }));
  const by = new Map(), bar = watch.rule.threshold;
  for (const v of all) {
    const key = v.group + (v.clearance ? ':c' : '');
    if (!by.has(key)) by.set(key, []);
    by.get(key).push(v);
  }
  const more = {};
  const items = [...by].map(([key, vs]) => {
    const best = vs.reduce((a, b) => (b.eff > a.eff ? b : a)), id = `${watch.id}:${key}`, old = before?.get(id);
    more[id] = vs.sort((a, b) => b.eff - a.eff).map(colour);
    // `j` first seen, `l` lowest price seen before today, `y` what it cost before its latest drop.
    const seen = old ? { j: old.j, l: Math.min(old.l ?? old.p, old.p), ...(best.pay < old.p - 0.009 ? { y: [old.p, today] } : old.y && best.pay <= old.p && days(old.y[1], today) < 7 ? { y: old.y } : {}) } : before ? { j: today } : {};
    const any = k => vs.some(v => v[k]);
    return clean({
      i: id, s: watch.id, n: best.name, w: best.dept, c: best.category, p: best.pay, r: best.regular, d: best.eff,
      e: best.extra && !best.extra.conditional ? `Tagged $${best.price.toFixed(2)}. An extra ${best.extra.pct}% comes off at checkout.` : null,
      x: best.clearance ? 1 : 0, q: best.eff >= bar ? 1 : 0, m: vs.some(v => v.pay !== best.pay) ? 1 : 0, k: vs.length, u: best.url, g: best.img,
      f: [...new Set(vs.map(v => v.family).filter(Boolean))], z: sortSizes(vs.flatMap(v => v.sizes || [])), b: best.brand, v: best.rating, vc: best.reviews,
      o: [...new Set(vs.flatMap(v => [...(v.occasions || '')]))].join(''), h: any('isNew') ? 1 : 0, t: any('popular') ? 1 : 0, ...seen,
    });
  }).sort((a, b) => b.d - a.d || a.n.localeCompare(b.n));
  return { items, more };
}
const days = (a, b) => (new Date(b) - new Date(a)) / 864e5;
const clean = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v != null && v !== 0 && v !== '' && !(Array.isArray(v) && !v.length)).concat([['d', o.d], ['p', o.p]]));

export async function run({ config, previous, state, now = new Date(), fetchImpl, only, full = false } = {}) {
  const today = now.toISOString().slice(0, 10), started = Date.now();
  const http = createHttp({ fetchImpl, pace: { 'api.gapcanada.ca': fetchImpl ? 0 : 600 }, ...(fetchImpl ? { wait: 1 } : {}) });
  const nextState = structuredClone(state), outbox = [...(state.outbox || [])], stores = {}, items = [], more = {}, failures = [], log = [];
  const watches = config.watches.filter(w => !only || only.includes(w.id));

  // A store read in the last 10 hours is not asked again, so publishing a change or retrying one store costs the others nothing.
  const recent = w => !full && previous?.stores?.[w.id]?.checkedAt && now - new Date(previous.stores[w.id].checkedAt) < 10 * 36e5;
  const known = watch => {
    const old = previous?.stores?.[watch.id]; if (!old) return null;
    const sizes = new Map(), occasions = new Map();
    for (const i of previous.items) if (i.s === watch.id) for (const row of previous.more?.[i.i] || []) { sizes.set(row[6], row[5]); occasions.set(row[6], i.o || ''); }
    return { sizesAt: old.sizesAt, any: [...sizes.values()].some(s => s?.length), of: v => (sizes.has(v.url) ? { sizes: sizes.get(v.url), occasions: occasions.get(v.url) } : null) };
  };
  const results = await Promise.all(watches.map(async watch => {
    if (recent(watch)) return { watch, reuse: true };
    try {
      const snap = await adapters[watch.adapter].collect({ http, watch, scope: watch.scope, now, known: known(watch) });
      return { watch, snap, ...rules[watch.rule.type](watch.rule, snap) };
    } catch (error) { return { watch, error }; }
  }));

  for (const { watch, snap, headline, error, reuse } of results) {
    const about = { name: watch.name, scope: watch.scopeText, threshold: watch.rule.threshold, mode: watch.rule.mode, ...(watch.browse ? { browse: 1 } : {}), ...(watch.about ? { about: watch.about } : {}), site: watch.site };
    if (error && watch.optional && !previous?.stores?.[watch.id]) { log.push({ store: watch.id, skipped: error.message }); continue; } // never promised, so nothing is missing
    if (error || reuse) {
      // Say so honestly, keep the last real reading with its own date, and leave the memory alone.
      const old = previous?.stores?.[watch.id];
      stores[watch.id] = { ...about, headline: old?.headline || null, note: old?.note || null, ...(old ? { count: previous.items.filter(i => i.s === watch.id).length } : {}), checkedAt: old?.checkedAt || null, ...(old?.sizesAt ? { sizesAt: old.sizesAt } : {}), ok: !!reuse };
      items.push(...(previous?.items || []).filter(i => i.s === watch.id));
      for (const [id, v] of Object.entries(previous?.more || {})) if (id.startsWith(watch.id + ':')) more[id] = v;
      if (reuse) { log.push({ store: watch.id, kept: old.checkedAt }); continue; }
      failures.push(`${watch.name}: ${error.message}`);
      continue;
    }
    const before = (previous?.items || []).filter(i => i.s === watch.id);
    const built = cards(watch, snap.variants.map(v => ({ ...v, eff: effective(v.pct, v.extra) })), { before: before.length ? new Map(before.map(i => [i.i, i])) : null, today });
    const list = built.items.filter(i => i.q);
    items.push(...built.items); Object.assign(more, built.more);
    stores[watch.id] = { ...about, headline: headlineText(watch, headline), note: snap.notes[0] || null, count: built.items.length, checkedAt: now.toISOString(), ...(snap.sizesAt ? { sizesAt: snap.sizesAt } : {}), ok: true };
    log.push({ store: watch.id, headline: headline ? { depth: headline.depth, level: headline.level } : null, styles: built.items.length, deals: list.length, listed: snap.listedTotal, warnings: snap.warnings });
    if (watch.browse) continue; // in the shop, but it never sends a sale alert
    const { state: s, event } = decide(state.stores?.[watch.id], headline, today, config.settleDays);
    (nextState.stores ??= {})[watch.id] = s;
    if (event) {
      for (let i = outbox.length; i--;) if (outbox[i].store === watch.id) outbox.splice(i, 1);
      outbox.push({ id: `${watch.id}-${today}-${s.told.depth}-${s.told.level}`, store: watch.id, at: now.toISOString(), ...compose(watch, headline, event, snap, list.filter(i => !i.x).length) });
    }
    log.at(-1).event = event?.kind || null;
  }
  // An unsent notification older than a day and a half is no longer news.
  nextState.outbox = outbox.filter(m => now - new Date(m.at) < 36 * 3600e3);
  const metrics = { at: now.toISOString(), requests: http.stats.requests, seconds: +((Date.now() - started) / 1000).toFixed(1), tokens: 0, ok: !failures.length };
  return { data: { v: 2, builtAt: now.toISOString(), order: ORDER, stores, items, more }, state: nextState, metrics, log, failures };
}
