import { aritziaCategory, ARITZIA_CLOTHING, ARITZIA_KNOWN } from '../lib/categories.mjs';
import { checkedPct } from '../lib/offers.mjs';

// The same search-only public key every visitor's browser uses.
const APP = 'SONLJM8OH6', KEY = '1455bca7c6c33e746a0f38beb28422e6';
const INDEX = 'production_ecommerce_aritzia__Aritzia_CA__products__en_CA';
const URL_ = `https://${APP.toLowerCase()}-dsn.algolia.net/1/indexes/*/queries`;
const LIMIT = 1000; // the index refuses to return more than this for one query
const FIELDS = ['price', 'masterId', 'color', 'slug', 'c_displayName', 'name', 'dept', 'subDept', 'defaultImage', 'onSale', 'orderable', 'refinementColor'];

export async function collect({ http, scope, floor = 20 }) {
  const warnings = [];
  const queries = async list => {
    const body = await http.json(URL_, {
      method: 'POST',
      headers: { 'X-Algolia-API-Key': KEY, 'X-Algolia-Application-Id': APP, 'Content-Type': 'application/json' },
      body: JSON.stringify({ requests: list.map(q => ({ indexName: INDEX, query: '', attributesToHighlight: [], ...q })) }),
    });
    if (!Array.isArray(body.results) || body.results.length !== list.length) throw new Error('Aritzia: unexpected answer shape');
    return body.results;
  };

  const base = `onSale:true AND dept:W AND price.discount >= ${floor}`;
  const [all, sale, depts] = await queries([
    { filters: 'dept:W', hitsPerPage: 0 },
    { filters: base, hitsPerPage: 0, facets: ['subDept'], maxValuesPerFacet: 200 },
    { filters: 'onSale:true', hitsPerPage: 0, facets: ['dept'] },
  ]);
  if (!(all.nbHits > 0)) throw new Error('Aritzia: the women\'s catalogue came back empty');
  for (const d of Object.keys(depts.facets?.dept || {})) if (!['W', 'M', 'K', 'P'].includes(d)) warnings.push(`Unknown department code "${d}" left out`);
  const facets = sale.facets?.subDept || {};
  if (sale.nbHits > 0 && !Object.keys(facets).length) throw new Error('Aritzia: garment types are missing');
  for (const s of Object.keys(facets)) if (!ARITZIA_KNOWN.includes(s)) warnings.push(`Unknown garment type "${s}" left out`);

  // Pack garment types into queries that each fit under the 1,000 result ceiling.
  const groups = []; let cur = [], size = 0;
  for (const [s, n] of Object.entries(facets).filter(([s]) => ARITZIA_CLOTHING.includes(s)).sort((a, b) => b[1] - a[1])) {
    if (cur.length && size + n > LIMIT) { groups.push(cur); cur = []; size = 0; }
    cur.push(s); size += n;
  }
  if (cur.length) groups.push(cur);
  let work = groups.map(g => ({ g, lo: floor, hi: 100, from: 0, to: 5000 }));
  const hits = [];
  while (work.length) {
    const res = await queries(work.map(({ g, lo, hi, from, to }) => ({
      filters: `onSale:true AND dept:W AND price.discount >= ${lo} AND price.discount <= ${hi} AND price.max >= ${from} AND price.max < ${to} AND (${g.map(s => `subDept:"${s}"`).join(' OR ')})`,
      hitsPerPage: LIMIT, attributesToRetrieve: FIELDS,
    })));
    const next = [];
    res.forEach((r, i) => {
      const w = work[i];
      if (r.nbHits > r.hits.length && w.hi > w.lo) { // split by discount, then by regular price
        const mid = w.lo < 30 && w.hi > 30 ? 29 : Math.floor((w.lo + w.hi) / 2);
        next.push({ ...w, hi: mid }, { ...w, lo: mid + 1 });
      } else if (r.nbHits > r.hits.length && w.to - w.from > 1) {
        const mid = w.from < 80 && w.to > 80 ? 80 : Math.floor((w.from + w.to) / 2);
        next.push({ ...w, to: mid }, { ...w, from: mid });
      } else if (r.nbHits > r.hits.length) {
        warnings.push(`Only the first ${r.hits.length} of ${r.nbHits} read for ${w.g.join(', ')} at ${w.lo}%`);
        hits.push(...r.hits);
      } else hits.push(...r.hits);
    });
    work = next;
  }
  return { variants: normalise(hits, scope, warnings), listedTotal: all.nbHits, promos: [], notes: [], warnings };
}

export function normalise(hits, scope, warnings = []) {
  const seen = new Map(); let mismatched = 0;
  for (const h of hits) {
    if (!scope.depts.includes(h.dept) || h.dept !== 'W') continue;
    if (h.onSale !== true || h.orderable === false) continue;
    const category = aritziaCategory(h.subDept);
    if (!category) continue;
    const name = (h.c_displayName || h.name || '').trim();
    if (!name || !h.slug || !h.masterId) continue;
    const pct = checkedPct(h.price?.min, h.price?.max, h.price?.discount);
    if (pct == null) { mismatched++; continue; }
    const id = `${h.masterId}-${h.color}`;
    if (seen.has(id)) continue; // "_duplicate" records
    seen.set(id, {
      id, group: String(h.masterId), name, dept: 'W', category, price: h.price.min, regular: h.price.max, pct, extra: null, clearance: false,
      colour: h.refinementColor || '',
      url: `https://www.aritzia.com/en/product/${h.slug}?color=${encodeURIComponent(h.color)}`,
      img: h.defaultImage ? `https://assets.aritzia.com/image/upload/q_auto,f_auto,c_fit,w_400/${h.defaultImage}` : '',
    });
  }
  if (mismatched) warnings.push(`${mismatched} records left out: price and percentage disagreed`);
  return [...seen.values()];
}
