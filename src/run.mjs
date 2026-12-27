// The daily run: read stores, apply rules, compare with what was last said, write the app's
// data. Ordinary code only. No model is called anywhere in here.
import { adapters } from './adapters/index.mjs';
import { rules } from './rules/index.mjs';
import { createHttp } from './lib/http.mjs';
import { ORDER } from './lib/categories.mjs';
import { decide } from './state.mjs';
import { compose, headlineText } from './messages.mjs';

// One card per garment, showing its most discounted colour. Clearance colours get their own
// card so hiding clearance never hides a regular sale on the same garment.
export function cards(watch, listed) {
  const by = new Map();
  for (const v of listed) {
    const key = v.group + (v.clearance ? ':c' : '');
    if (!by.has(key)) by.set(key, []);
    by.get(key).push(v);
  }
  return [...by].map(([key, vs]) => {
    const best = vs.reduce((a, b) => (b.eff > a.eff ? b : a));
    return {
      i: `${watch.id}:${key}`, s: watch.id, n: best.name, w: best.dept, c: best.category, p: best.price, r: best.regular, d: best.eff,
      ...(best.extra && !best.extra.conditional ? { e: `${best.pct}% off, plus an extra ${best.extra.pct}% at checkout` } : {}),
      ...(best.clearance ? { x: 1 } : {}), k: vs.filter(v => v.eff === best.eff).length, u: best.url, g: best.img,
    };
  }).sort((a, b) => b.d - a.d || a.n.localeCompare(b.n));
}

export async function run({ config, previous, state, now = new Date(), fetchImpl, only } = {}) {
  const today = now.toISOString().slice(0, 10), started = Date.now();
  const http = createHttp({ fetchImpl, ...(fetchImpl ? { wait: 1 } : {}) });
  const nextState = structuredClone(state), outbox = [...(state.outbox || [])], stores = {}, items = [], failures = [], log = [];
  const watches = config.watches.filter(w => !only || only.includes(w.id));

  const results = await Promise.all(watches.map(async watch => {
    try {
      const snap = await adapters[watch.adapter].collect({ http, scope: watch.scope, floor: watch.rule.threshold });
      return { watch, snap, ...rules[watch.rule.type](watch.rule, snap) };
    } catch (error) { return { watch, error }; }
  }));

  for (const { watch, snap, listed, headline, error } of results) {
    const about = { name: watch.name, scope: watch.scopeText, threshold: watch.rule.threshold, mode: watch.rule.mode };
    if (error) {
      // Say so honestly, keep the last real reading with its own date, and leave the memory alone.
      const old = previous?.stores?.[watch.id];
      stores[watch.id] = { ...about, headline: old?.headline || null, note: old?.note || null, checkedAt: old?.checkedAt || null, ok: false };
      items.push(...(previous?.items || []).filter(i => i.s === watch.id));
      failures.push(`${watch.name}: ${error.message}`);
      continue;
    }
    const list = cards(watch, listed);
    items.push(...list);
    stores[watch.id] = { ...about, headline: headlineText(watch, headline), note: snap.notes[0] || null, checkedAt: now.toISOString(), ok: true };
    const { state: s, event } = decide(state.stores?.[watch.id], headline, today, config.settleDays);
    (nextState.stores ??= {})[watch.id] = s;
    if (event) {
      for (let i = outbox.length; i--;) if (outbox[i].store === watch.id) outbox.splice(i, 1);
      outbox.push({ id: `${watch.id}-${today}-${s.told.depth}-${s.told.level}`, store: watch.id, at: now.toISOString(), ...compose(watch, headline, event, snap, list.filter(i => !i.x).length) });
    }
    log.push({ store: watch.id, headline: headline ? { depth: headline.depth, level: headline.level } : null, event: event?.kind || null, styles: list.length, listed: snap.listedTotal, warnings: snap.warnings });
  }
  // An unsent notification older than a day and a half is no longer news.
  nextState.outbox = outbox.filter(m => now - new Date(m.at) < 36 * 3600e3);
  const metrics = { at: now.toISOString(), requests: http.stats.requests, seconds: +((Date.now() - started) / 1000).toFixed(1), tokens: 0, ok: !failures.length };
  return { data: { v: 1, builtAt: now.toISOString(), order: ORDER, stores, items }, state: nextState, metrics, log, failures };
}
