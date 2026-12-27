import { oldNavyType } from '../lib/categories.mjs';
import { checkedPct, parseOffer } from '../lib/offers.mjs';

// Old Navy Canada. Its own category pages name this address as their product source.
const SITE = 'https://oldnavy.gapcanada.ca';
const API = 'https://api.gapcanada.ca/commerce/search/products/v2/cc?brand=on&market=ca&locale=en_CA&pageSize=300';
const DEPTS = { W: { cid: '1185233', nav: 'Women' }, M: { cid: '1031099', nav: 'Men' } };

async function listing(http, cid) {
  const get = async p => {
    const page = await http.json(`${API}&cid=${cid}&pageNumber=${p}`);
    if (!page.pagination || !Array.isArray(page.products)) throw new Error('Old Navy: unexpected answer shape');
    return page;
  };
  const first = await get(0);
  const total = +first.pagination.pageNumberTotal || 1;
  const pages = [first];
  for (let p = 1; p < total; p += 4) pages.push(...await Promise.all([0, 1, 2, 3].map(k => p + k).filter(n => n < total).map(get)));
  const listed = pages.flatMap(p => (p.categories || []).flatMap(c => c.ccList || [])).length;
  if (+first.totalColors > 0 && listed < +first.totalColors * 0.95) throw new Error(`Old Navy: only read ${listed} of ${first.totalColors}`);
  return pages;
}

export async function collect({ http, scope }) {
  const warnings = [], seen = new Map();
  for (const d of scope.depts) {
    const pages = await listing(http, DEPTS[d].cid);
    const got = normalise(pages, scope, warnings);
    if (!got.length) throw new Error(`Old Navy: no ${DEPTS[d].nav.toLowerCase()}'s clothing came back`);
    for (const v of got) if (!seen.has(v.id)) seen.set(v.id, v);
  }
  let promos = [];
  try {
    promos = announced(await http.text(SITE + '/'), scope);
    for (const p of promos) p.ids = normalise(await listing(http, p.cid), scope, []).filter(v => v.dept === p.dept).map(v => v.id);
  } catch (e) { promos = []; warnings.push(`Could not read the announced promotions: ${e.message}`); }
  const variants = [...seen.values()];
  const counts = {};
  for (const v of variants) if (v.condition) counts[v.condition] = (counts[v.condition] || 0) + 1;
  const notes = Object.entries(counts).filter(([, n]) => n >= variants.length * 0.1).sort((a, b) => b[1] - a[1]).slice(0, 1).map(x => x[0]);
  return { variants, listedTotal: variants.length, promos, notes, warnings: [...new Set(warnings)] };
}

export function normalise(pages, scope, warnings = []) {
  const out = new Map(); let mismatched = 0;
  for (const page of pages) for (const s of page.products || []) {
    const { dept, category } = oldNavyType(s.webProductType, s.styleName);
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
      const img = ['VLI', 'Z', 'P01'].map(t => (c.images || []).find(i => i.type === t)).find(Boolean);
      out.set(c.ccId, {
        id: c.ccId, group: String(s.styleId), name: s.styleName, dept, category, price, regular, pct,
        extra: extras.find(e => !e.conditional) || null,
        condition: extras.find(e => e.conditional)?.text || null,
        clearance: c.priceType === 'M' || offers.some(o => o.clearance),
        colour: c.ccName || '',
        url: `${SITE}/browse/product.do?pid=${encodeURIComponent(c.ccId)}`,
        img: img ? `https://content.gapinc.com/b/${img.path.replace(/^\/?webcontent\//, '')}?width=400` : '',
      });
    }
  }
  if (mismatched) warnings.push(`${mismatched} records left out: price and percentage disagreed`);
  return [...out.values()];
}

// The store's own menu, read as data. Only the Women and Men sections are looked at, so a
// children's promotion cannot get in.
export function announced(html, scope) {
  const text = html.includes('\\"hamburgerNavData\\"') ? html.replace(/\\\\/g, '\u0000').replace(/\\"/g, '"').replace(/\u0000/g, '\\') : html;
  const at = text.indexOf('"hamburgerNavData":[');
  if (at < 0) throw new Error('menu not found');
  const start = text.indexOf('[', at); let depth = 0, end = -1, str = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (str) { if (ch === '\\') i++; else if (ch === '"') str = false; continue; }
    if (ch === '"') str = true; else if (ch === '[') depth++; else if (ch === ']' && !--depth) { end = i + 1; break; }
  }
  const nav = JSON.parse(text.slice(start, end));
  const out = [];
  for (const d of scope.depts) {
    const division = nav.find(n => n.name === DEPTS[d].nav);
    for (const section of division?.children || []) for (const link of [section, ...(section.children || [])]) {
      const offer = parseOffer(link.name);
      const cid = /[?&]cid=(\d+)/.exec(link.link || '')?.[1];
      if (!offer.pct || offer.clearance || !cid) continue;
      if (!out.some(o => o.cid === cid && o.dept === d)) out.push({ dept: d, label: link.name, pct: offer.pct, extra: offer.extra, cid, whole: cid === DEPTS[d].cid });
    }
  }
  return out;
}
