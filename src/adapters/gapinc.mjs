import { oldNavyType, gapType, athletaType } from '../lib/categories.mjs';
import { checkedPct, parseOffer } from '../lib/offers.mjs';
import { family, sizeTokens } from '../lib/facts.mjs';

// Gap Inc's Canadian shops. Their own category pages name this address as their product source.
const API = 'https://api.gapcanada.ca/commerce/search/products/v2/cc?market=ca&locale=en_CA&pageSize=300';
const SHOPS = {
  oldnavy: { name: 'Old Navy', brand: 'on', site: 'https://oldnavy.gapcanada.ca', type: oldNavyType, depts: { W: { cid: '1185233', nav: 'Women', id: '136' }, M: { cid: '1031099', nav: 'Men', id: '75' } } },
  gap: { name: 'Gap', brand: 'gap', site: 'https://www.gapcanada.ca', type: gapType, depts: { W: { cid: '1127938', nav: 'Women', id: '136' } } },
  banana: { name: 'Banana Republic', brand: 'br', site: 'https://bananarepublic.gapcanada.ca', type: gapType, depts: { W: { cid: '1158705', nav: 'WOMEN', id: '136' } } },
  athleta: { name: 'Athleta', brand: 'at', site: 'https://athleta.gapcanada.ca', type: athletaType, depts: { W: { cid: '3043230', nav: 'Shop All', id: '136' } } },
};
const OCC = { p: /^(party|party & date night|date night|dressy)$/i, w: /^(work|wear to work)$/i, v: /^vacation$/i, g: /^wedding guest$/i };

const pool = async (jobs, width = 5) => { const out = []; let at = 0; await Promise.all(Array.from({ length: width }, async () => { while (at < jobs.length) { const k = at++; out[k] = await jobs[k](); } })); return out; };

async function listing(http, shop, cid, extra = '', later) {
  const get = async p => {
    const page = await http.json(`${API}&brand=${shop.brand}&cid=${cid}${extra}&pageNumber=${p}`, { later });
    if (!page.pagination || !Array.isArray(page.products)) throw new Error(`${shop.name}: unexpected answer shape`);
    return page;
  };
  const first = await get(0), total = +first.pagination.pageNumberTotal || 1;
  const pages = [first, ...await pool(Array.from({ length: total - 1 }, (_, i) => () => get(i + 1)))];
  const listed = pages.flatMap(p => (p.categories || []).flatMap(c => c.ccList || [])).length;
  if (!later && +first.totalColors > 0 && listed < +first.totalColors * 0.95) throw new Error(`${shop.name}: only read ${listed} of ${first.totalColors}`);
  return pages;
}

// The listing does not say which sizes are left, but its size filter does. One question per size.
export function sizeQuestions(facets = []) {
  const by = new Map();
  for (const variant of facets.find(f => f.name === 'size')?.options || []) for (const kind of variant.options || []) {
    if (/shoe|hat|bag|belt|sock|glove/i.test(kind.localeName)) continue;
    for (const dim of kind.options || []) if (/^(size|waist)$/i.test(dim.localeName)) for (const o of dim.options || []) {
      if (/^\d+(A|B|C|D)/.test(o.localeName)) continue; // bra band sizes
      const tokens = sizeTokens(o.localeName);
      if (tokens.length) by.set(tokens.join(), [...(by.get(tokens.join()) || []), [variant.name, kind.name, dim.name, o.name].join('|')]);
    }
  }
  return [...by].map(([t, paths]) => ({ tokens: t.split(','), paths }));
}
const ids = pages => pages.flatMap(p => (p.categories || []).flatMap(c => (c.ccList || []).map(x => x.ccId)));

export const adapter = key => ({ collect: options => collect({ ...options, shop: SHOPS[key] }) });

// Asking size by size is most of the work, so each shop does it every second day and keeps yesterday's answer in between.
const sizeDay = (shop, now, { sizesAt, any } = {}) => !any || (sizesAt && now - new Date(sizesAt) > 60 * 36e5) || (Math.floor(now / 864e5) + Object.values(SHOPS).indexOf(shop)) % 2 === 0;

export async function collect({ http, scope, shop, now = new Date(), known = null }) {
  let sizesAt = known?.sizesAt || null;
  const askSizes = sizeDay(shop, now, known || {});
  let fresh = false;
  const warnings = [], seen = new Map(), sizes = new Map(), occasions = new Map();
  for (const d of scope.depts) {
    const { cid, nav, id } = shop.depts[d], here = `&department=${id}`;
    const pages = await listing(http, shop, cid, here);
    const got = normalise(pages, scope, warnings, shop);
    if (!got.length) throw new Error(`${shop.name}: no ${nav.toLowerCase()}'s clothing came back`);
    for (const v of got) if (!seen.has(v.id)) seen.set(v.id, v);
    if (d !== 'W') continue;
    // Extras: if one of these fails the catalogue is still right, it just knows a little less.
    const ask = async (extra, use) => { try { for (const x of ids(await listing(http, shop, cid, here + extra, true))) use(x); } catch { return 1; } return 0; };
    const add = (map, x, v) => { if (!map.has(x)) map.set(x, new Set()); map.get(x).add(v); };
    const jobs = sizeQuestions(pages[0].facets).map(q => () => ask(`&size=${encodeURIComponent(q.paths.join())}`, x => q.tokens.forEach(t => add(sizes, x, t))));
    const list = pages[0].facets?.find(f => f.name === 'occasion')?.options || [];
    for (const [k, re] of Object.entries(OCC)) { const o = list.filter(o => re.test(o.localeName)).map(o => o.name); if (o.length) jobs.push(() => ask(`&occasion=${encodeURIComponent(o.join())}`, x => add(occasions, x, k))); }
    const missed = askSizes ? (await pool(jobs, 3)).reduce((a, b) => a + b, 0) : 0;
    if (askSizes && !missed) { sizesAt = now.toISOString(); fresh = true; }
    if (missed) warnings.push(`${missed} size or occasion lists could not be read`);
  }
  const variants = [...seen.values()];
  for (const v of variants) {
    const old = fresh ? null : known?.of(v);
    v.sizes = old ? old.sizes : [...(sizes.get(v.id) || [])]; v.occasions = old ? old.occasions : [...(occasions.get(v.id) || [])].join('');
  }
  let promos = [];
  try {
    promos = announced(await http.text(shop.site + '/'), scope, shop);
    for (const p of promos) p.ids = p.whole ? variants.filter(v => v.dept === p.dept).map(v => v.id) : normalise(await listing(http, shop, p.cid), scope, [], shop).filter(v => v.dept === p.dept).map(v => v.id);
  } catch (e) { promos = []; warnings.push(`Could not read the announced promotions: ${e.message}`); }
  const counts = {};
  for (const v of variants) if (v.condition) counts[v.condition] = (counts[v.condition] || 0) + 1;
  const notes = Object.entries(counts).filter(([, n]) => n >= variants.length * 0.1).sort((a, b) => b[1] - a[1]).slice(0, 1).map(x => x[0]);
  return { variants, listedTotal: variants.length, promos, notes, sizesAt, warnings: [...new Set(warnings)] };
}

const picture = (path, w = 400) => `https://content.gapinc.com/b/${path.replace(/^\/?webcontent\//, '')}?width=${w}`;
export function normalise(pages, scope, warnings = [], shop = SHOPS.oldnavy) {
  const out = new Map(); let mismatched = 0;
  for (const page of pages) for (const s of page.products || []) {
    const { dept, category } = shop.type(s.webProductType, s.styleName);
    if (!dept || !scope.depts.includes(dept)) continue;
    if (category === undefined) warnings.push(`Unknown product type "${s.webProductType}" left out`);
    if (!category) continue;
    for (const c of s.styleColors || []) {
      if (out.has(c.ccId) || /out of stock/i.test(c.inventoryStatus || '')) continue;
      const price = +c.effectivePrice, regular = +c.regularPrice;
      const pct = checkedPct(price, regular, c.percentageOff);
      if (pct == null) { mismatched++; continue; }
      const offers = (c.ccLevelMarketingFlags || []).map(f => parseOffer(f.content));
      const extras = offers.map(o => o.extra).filter(Boolean);
      const pic = t => (c.images || []).find(i => i.type === t);
      const main = ['VLI', 'Z', 'P01'].map(pic).find(Boolean), badges = (c.ccLevelBadges || []).map(b => b.id);
      out.set(c.ccId, {
        id: c.ccId, group: String(s.styleId), name: s.styleName, dept, category, price, regular, pct,
        extra: extras.find(e => !e.conditional) || null,
        condition: extras.find(e => e.conditional)?.text || null,
        clearance: c.priceType === 'M' || offers.some(o => o.clearance),
        colour: c.ccName || '', family: family(c.ccName), sizes: [], occasions: '', brand: null,
        rating: s.reviewCount > 0 ? +s.reviewScore || null : null, reviews: +s.reviewCount || 0, isNew: badges.includes('NEW_ARRIVAL'), popular: badges.includes('BEST_SELLER'),
        url: `${shop.site}/browse/product.do?pid=${encodeURIComponent(c.ccId)}`,
        img: main ? picture(main.path) : '', imgs: [main, pic('AV1_VLI'), pic('AV2_VLI'), pic('AV3_VLI')].filter(Boolean).map(i => picture(i.path)),
      });
    }
  }
  if (mismatched) warnings.push(`${mismatched} records left out: price and percentage disagreed`);
  return [...out.values()];
}

// The store's own menu, read as data. Only the Women and Men sections are looked at, so a
// children's promotion cannot get in.
export function announced(html, scope, shop = SHOPS.oldnavy) {
  const text = html.includes('\\"hamburgerNavData\\"') ? html.replace(/\\\\/g, '\u0000').replace(/\\"/g, '"').replace(/\u0000/g, '\\') : html;
  const at = text.indexOf('"hamburgerNavData":[');
  if (at < 0) throw new Error('menu not found');
  const start = text.indexOf('[', at); let depth = 0, end = -1, str = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (str) { if (ch === '\\') i++; else if (ch === '"') str = false; continue; }
    if (ch === '"') str = true; else if (ch === '[') depth++; else if (ch === ']' && !--depth) { end = i + 1; break; }
  }
  const nav = JSON.parse(text.slice(start, end)), out = [];
  for (const d of scope.depts) {
    const division = nav.find(n => n.name === shop.depts[d].nav);
    for (const section of division?.children || []) for (const link of [section, ...(section.children || [])]) {
      const offer = parseOffer(link.name);
      const cid = /[?&]cid=(\d+)/.exec(link.link || '')?.[1];
      if (!offer.pct || offer.clearance || !cid) continue;
      if (!out.some(o => o.cid === cid && o.dept === d)) out.push({ dept: d, label: link.name, pct: offer.pct, extra: offer.extra, cid, whole: cid === shop.depts[d].cid });
    }
  }
  return out;
}
