import { aritziaCategory, ARITZIA_CLOTHING, ARITZIA_KNOWN } from '../lib/categories.mjs';
import { family, sizeTokens } from '../lib/facts.mjs';

// The same search-only public key every visitor's browser uses.
const APP = 'SONLJM8OH6', KEY = '1455bca7c6c33e746a0f38beb28422e6';
const INDEX = 'production_ecommerce_aritzia__Aritzia_CA__products__en_CA';
const URL_ = `https://${APP.toLowerCase()}-dsn.algolia.net/1/indexes/*/queries`;
const LIMIT = 1000; // the index refuses to return more than this for one query
const FIELDS = ['masterId', 'color', 'slug', 'c_displayName', 'name', 'dept', 'subDept', 'brand', 'orderable', 'selectableColors', 'rating', 'reviewCount', 'categories'];

export async function collect({ http }) {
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

  const [all, depts] = await queries([
    { filters: 'dept:W', hitsPerPage: 0, facets: ['subDept'], maxValuesPerFacet: 200 },
    { filters: '', hitsPerPage: 0, facets: ['dept'] },
  ]);
  if (!(all.nbHits > 0)) throw new Error('Aritzia: the women\'s catalogue came back empty');
  for (const d of Object.keys(depts.facets?.dept || {})) if (!['W', 'M', 'K', 'P'].includes(d)) warnings.push(`Unknown department code "${d}" left out`);
  const facets = all.facets?.subDept || {};
  if (!Object.keys(facets).length) throw new Error('Aritzia: garment types are missing');
  for (const s of Object.keys(facets)) if (!ARITZIA_KNOWN.includes(s)) warnings.push(`Unknown garment type "${s}" left out`);

  // One query per garment type, split by regular price wherever the 1,000 result ceiling is hit.
  let work = Object.keys(facets).filter(s => ARITZIA_CLOTHING.includes(s)).map(s => ({ s, from: 0, to: 5000 }));
  const hits = [];
  while (work.length) {
    const next = [];
    // A few at a time: each answer carries every colour of every garment.
    for (let k = 0; k < work.length; k += 5) {
      const batch = work.slice(k, k + 5);
      const res = await queries(batch.map(({ s, from, to }) => ({ filters: `dept:W AND subDept:"${s}" AND price.max >= ${from} AND price.max < ${to}`, hitsPerPage: LIMIT, attributesToRetrieve: FIELDS })));
      res.forEach((r, i) => {
        const w = batch[i];
        if (r.nbHits > r.hits.length && w.to - w.from > 1) {
          const mid = w.from < 80 && w.to > 80 ? 80 : Math.floor((w.from + w.to) / 2);
          next.push({ ...w, to: mid }, { ...w, from: mid });
          return;
        }
        if (r.nbHits > r.hits.length) warnings.push(`Only the first ${r.hits.length} of ${r.nbHits} read for ${w.s} at $${w.from}`);
        hits.push(...r.hits);
      });
    }
    work = next;
  }
  const variants = normalise(hits, warnings);
  return { variants, listedTotal: all.nbHits, promos: [], notes: [], warnings };
}

const OCC = [['p', /^(event-dressing|holiday-party-dressing|cocktail-party-dresses|dinner-party|date-night-outfits|valentines-date-night|new-years-eve)/], ['w', /^(workwear|formal-office|casual-office|work-(sweaters|tops|shirt)|wear-to-work)/], ['v', /^vacation-/], ['g', /^(wedding-guest|guest-wedding|cocktail-wedding|backyard-wedding|black-tie-wedding)/]];
const image = id => `https://assets.aritzia.com/image/upload/q_auto,f_auto,c_fit,w_400/${id}`;

// A record's own `price` is the lowest across every colour of the garment, so it is never used.
// Each colour states its own list and sale price, and those match the product page.
export function normalise(hits, warnings = []) {
  const garments = new Map();
  for (const h of hits) {
    if (h.dept !== 'W' || !h.masterId || !h.slug) continue;
    const category = aritziaCategory(h.subDept), name = (h.c_displayName || h.name || '').trim();
    if (!category || !name) continue;
    const g = garments.get(h.masterId) || { h, name, category, cats: new Set(), colours: new Map(), gone: new Set() };
    for (const c of h.categories || []) g.cats.add(c);
    if (h.orderable === false) g.gone.add(String(h.color));
    for (const c of h.selectableColors || []) for (const [code, pics] of Object.entries(c.colorIds || {}))
      if (/^\d+$/.test(code) && !g.colours.has(code)) g.colours.set(code, { ...c, pics });
    garments.set(h.masterId, g);
  }
  const out = []; let unpriced = 0;
  for (const [id, { h, name, category, cats, colours, gone }] of garments) {
    const list = [...cats];
    const occasions = OCC.filter(([, re]) => list.some(c => re.test(c))).map(o => o[0]).join('');
    const isNew = list.some(c => /^new(-|$)/.test(c) && !/^new-(era|years)/.test(c));
    for (const [code, c] of colours) {
      if (gone.has(code)) continue;
      const sizes = (c.shippableSizes || []).flatMap(sizeTokens);
      if (!(c.shippableSizes || []).length) continue; // sold out online
      const of = re => { const p = (c.prices || []).filter(p => re.test(p.source)).flatMap(p => p.prices); return p.length === 1 ? p[0] : null; };
      const regular = of(/list/), sale = of(/sale/), price = sale ?? regular;
      if (!(regular > 0) || !(price > 0) || price > regular || ((c.prices || []).some(p => /sale/.test(p.source)) && sale == null)) { unpriced++; continue; }
      const pics = Array.isArray(c.pics) ? c.pics : [], first = pics.find(p => /_off_a$/.test(p)) || pics[0];
      out.push({
        id: `${id}-${code}`, group: String(id), name, dept: 'W', category, price, regular, pct: Math.floor((1 - price / regular) * 100 + 0.01), extra: null, clearance: false,
        colour: title(c.value), family: family(c.value, c.refColor), sizes, brand: h.brand && h.brand !== 'Aritzia' ? h.brand : null, rating: h.reviewCount > 0 ? h.rating : null, reviews: h.reviewCount || 0,
        isNew, occasions, url: `https://www.aritzia.com/en/product/${h.slug}?color=${encodeURIComponent(code)}`,
        img: first ? image(first) : '', imgs: [first, ...pics.filter(p => /_on_[a-c]$/.test(p))].filter(Boolean).slice(0, 4).map(image),
      });
    }
  }
  if (unpriced) warnings.push(`${unpriced} colours left out: no single clear price`);
  return out;
}
const title = s => String(s || '').toLowerCase().replace(/(^|[\s/-])\p{L}/gu, c => c.toUpperCase());
