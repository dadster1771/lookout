import { effective } from '../lib/offers.mjs';

const DEPT = { W: "women's", M: "men's" };
const STEP = 5;
const unit = (list, by) => (by === 'product' ? new Set(list.map(v => v.group)).size : list.length);

export function saleDepth(rule, snap) {
  const variants = snap.variants.map(v => ({ ...v, eff: effective(v.pct, v.extra) }));
  const listed = variants.filter(v => v.eff >= rule.threshold);
  const headline = rule.mode === 'breadth' ? breadth(rule, variants, snap.promos || []) : depth(rule, listed);
  return { listed, headline };
}

function depth(rule, listed) {
  for (let t = 95; t >= rule.threshold; t -= STEP) {
    const at = listed.filter(v => v.eff >= t);
    if (unit(at, rule.countBy) >= rule.minCount) return { depth: t, level: 1, events: [], extra: at.every(v => v.extra) ? at[0].extra : null };
  }
  return null;
}

// Clearance is counted in what a scope lists, never in what qualifies, so scattered
// markdowns can only ever make an event less likely.
function deepest(rule, scope, share) {
  if (!scope.length) return null;
  const live = scope.filter(v => !v.clearance);
  for (let t = 95; t >= rule.threshold; t -= STEP) {
    const at = live.filter(v => v.eff >= t);
    if (unit(at, rule.countBy) >= rule.minCount && at.length / scope.length >= share) {
      const extra = at[0].extra;
      const same = extra && at.every(v => v.extra?.pct === extra.pct);
      return { depth: t, share: at.length / scope.length, extra: same ? extra : null, base: same ? Math.min(...at.map(v => v.pct)) : null };
    }
  }
  return null;
}

function breadth(rule, variants, promos) {
  const events = [];
  const byId = new Map(variants.map(v => [v.id, v]));
  const depts = [...new Set(variants.map(v => v.dept))];
  for (const d of depts) {
    const all = variants.filter(v => v.dept === d);
    const whole = deepest(rule, all, rule.share.department);
    if (whole) events.push({ dept: d, category: null, level: 2, ...whole, label: null });
    for (const c of new Set(all.map(v => v.category))) {
      const part = deepest(rule, all.filter(v => v.category === c), rule.share.category);
      if (part) events.push({ dept: d, category: c, level: 1, ...part, label: null });
    }
  }
  for (const p of promos) {
    let scope = (p.ids || []).map(id => byId.get(id)).filter(Boolean);
    if (p.extra && !p.extra.conditional) scope = scope.map(v => (v.extra ? v : { ...v, extra: p.extra, eff: effective(v.pct, p.extra) }));
    const found = deepest(rule, scope, rule.share.announced);
    if (!found) continue; // announced, but the products do not back it up
    const cats = {};
    for (const v of scope) cats[v.category] = (cats[v.category] || 0) + 1;
    const [top, n] = Object.entries(cats).sort((a, b) => b[1] - a[1])[0];
    const category = !p.whole && n / scope.length >= 0.8 ? top : null;
    const twin = events.find(e => e.dept === p.dept && e.depth === found.depth && (p.whole ? e.level === 2 : category && e.category === category));
    if (twin) twin.label = p.label;
    else events.push({ dept: p.dept, category, level: p.whole ? 2 : 1, ...found, label: p.label });
  }
  if (!events.length) return null;
  const top = Math.max(...events.map(e => e.depth));
  const best = events.filter(e => e.depth === top);
  const level = Math.max(...best.map(e => e.level));
  const wide = best.filter(e => e.level === level);
  const extra = wide[0].extra && wide.every(e => e.extra?.pct === wide[0].extra.pct) ? wide[0].extra : null;
  return { depth: top, level, events: wide, extra, base: extra ? Math.min(...wide.map(e => e.base)) : null };
}

const join = l => (l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' and ' + l.at(-1));

export function describeScope(headline) {
  const whole = headline.events.filter(e => e.level === 2);
  if (whole.length) return join(whole.map(e => DEPT[e.dept])) + ' styles';
  const byCat = new Map();
  const named = [];
  for (const e of headline.events) {
    if (!e.category) { named.push(e.label); continue; }
    byCat.set(e.category, [...(byCat.get(e.category) || []), DEPT[e.dept]]);
  }
  const parts = [...byCat].map(([c, d]) => `${join([...new Set(d)])} ${c.toLowerCase()}`);
  if (parts.length > 3) return `${parts.slice(0, 2).join(', ')} and more`;
  return join(parts.length ? parts : [...new Set(named)]);
}
