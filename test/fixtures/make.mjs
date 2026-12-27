// Records shaped exactly like the live answers read on 2026-12-27 (trimmed to used fields).
export const algoliaHit = (id, o = {}) => ({
  objectID: `${id}-${o.color || '38303'}${o.dup ? '_duplicate' : ''}`, distinctId: `${id}-38303`, masterId: String(id), color: o.color || '38303', refinementColor: 'Green',
  slug: `cozy-hoodie/${id}.html`, c_displayName: o.name ?? `Cozy Hoodie ${id}`, name: '', dept: o.dept ?? 'W', subDept: o.subDept ?? ['Sweatshirt'], defaultImage: `f26_a03_${id}_38303_off_a`,
  onSale: true, orderable: true, price: o.price ?? priced(85, o.pct ?? 30),
});
export const priced = (max, pct) => ({ min: +(max * (1 - pct / 100)).toFixed(2), max, discount: pct });
export const REAL_NON_WOMEN = [
  { subDept: ['Pant'], color: '4425', orderable: true, price: { min: 70.2, max: 78, discount: 10 }, slug: 'cozy-sweatfleece-mega-straight%E2%84%A2-pant-men%27s/135949.html', name: '', dept: 'M', objectID: '135949-4425', masterId: '135949', onSale: true, c_displayName: 'Cozy Sweatfleece Mega Straight™ Pant Men\'s' },
  { objectID: '132552-34340_duplicate', name: '', price: { min: 100.8, max: 168, discount: 40 }, onSale: true, c_displayName: 'The Super Baby Puff™ - cliMATTE™', masterId: '132552', orderable: true, slug: 'the-super-baby-puff%E2%84%A2/132552.html', dept: 'K', color: '34340', subDept: ['Puffer'] },
  { orderable: true, subDept: ['Puffer'], dept: 'P', color: '28537', name: '', masterId: '122941', price: { min: 73.5, max: 98, discount: 25 }, slug: 'the-super-ruff-puff%E2%84%A2/122941.html', c_displayName: 'The Super Ruff Puff™ - Hi-Gloss', objectID: '122941-28537_duplicate', onSale: true },
];
let seq = 1000;
export const onStyle = (type, n, o = {}) => {
  const id = String(o.id || ++seq), regular = o.regular ?? 49.99, pct = o.pct ?? 50;
  const effective = pct ? (Math.floor(regular * (100 - pct)) / 100).toFixed(2) : String(regular);
  return { styleId: id, styleName: o.name || `Style ${id}`, webProductType: type, styleColors: Array.from({ length: n }, (_, k) => ({
    ccId: `${id}00${k}`, ccName: 'Blue', effectivePrice: effective, regularPrice: String(regular), priceType: o.priceType || (pct ? 'P' : 'R'), percentageOff: pct ? String(pct) : '', inventoryStatus: 'In Stock',
    ccLevelMarketingFlags: o.flag ? [{ content: o.flag }] : [], images: [{ type: 'P01', path: `/webcontent/0062/324/476/cn${id}.jpg` }, { type: 'VLI', path: `/webcontent/0062/324/468/cn${id}.jpg` }],
  })) };
};
export const REAL_TODDLER = { styleId: '885575', styleName: 'Dynamic Fleece Zip-Front Hoodie for Toddler Boys', webProductType: 'toddler boy sweatshirts & sweatpants', styleColors: [{ ccId: '885575003', ccName: 'Black', effectivePrice: '18.49', regularPrice: '36.99', priceType: 'P', percentageOff: '50', inventoryStatus: 'In Stock', ccLevelMarketingFlags: [{ content: 'Hot Deal + Extra 15% Off $80+' }], images: [] }] };
export const onPage = (styles, p = 0, total = 1, all = styles) => ({
  pagination: { pageSize: '300', currentPage: String(p), pageNumberTotal: String(total) }, totalColors: String(all.flatMap(s => s.styleColors).length),
  categories: [{ categoryId: '1', categoryName: 'x', ccList: styles.flatMap(s => s.styleColors.map(c => ({ ccId: c.ccId, styleId: s.styleId }))) }], products: styles,
});
export const menu = deals => {
  const nav = Object.entries({ Women: [], Men: [], Girls: [], ...deals }).map(([name, links]) => ({ type: 'division', name, children: [{ type: 'section', name: 'Deals', children: links.map(([n, cid]) => ({ type: 'category', name: n, link: `/browse/x?cid=${cid}` })) }] }));
  return `<html><script>self.__next_f.push([1,"${JSON.stringify({ mobileNav: { hamburgerNavData: nav } }).slice(1, -1).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"])</script></html>`;
};

// A fake pair of stores speaking the same protocol as the real ones.
export function stores({ aritzia = [], women = [], men = [], cids = {}, deals = {}, fail = {} }) {
  const calls = [];
  const json = (o, status = 200) => new Response(JSON.stringify(o), { status });
  const test = (h, f) => {
    if (f.includes('dept:W') && h.dept !== 'W') return false;
    for (const [, op, v] of f.matchAll(/price\.discount (>=|<=) (\d+)/g)) if (op === '>=' ? h.price.discount < +v : h.price.discount > +v) return false;
    for (const [, op, v] of f.matchAll(/price\.max (>=|<) (\d+)/g)) if (op === '>=' ? h.price.max < +v : h.price.max >= +v) return false;
    const subs = [...f.matchAll(/subDept:"([^"]+)"/g)].map(m => m[1]);
    return !subs.length || subs.some(s => h.subDept.includes(s));
  };
  const fetchImpl = async (url, opt = {}) => {
    calls.push(String(url));
    if (/algolia/.test(url)) {
      if (fail.aritzia) return json({}, 503);
      return json({ results: JSON.parse(opt.body).requests.map(q => {
        const hits = aritzia.filter(h => test(h, q.filters)), facet = k => hits.flatMap(h => h[k]).reduce((a, v) => ({ ...a, [v]: (a[v] || 0) + 1 }), {});
        return { nbHits: hits.length || (q.filters === 'dept:W' ? 5195 : 0), hits: hits.slice(0, q.hitsPerPage), facets: Object.fromEntries((q.facets || []).map(k => [k, facet(k)])) };
      }) });
    }
    if (/api\.gapcanada/.test(url)) {
      if (fail.oldnavy) return json({}, 504);
      const q = new URL(url).searchParams, all = { 1185233: women, 1031099: men, ...cids }[q.get('cid')] || [], p = +q.get('pageNumber'), size = 100;
      return json(onPage(all.slice(p * size, (p + 1) * size), p, Math.max(1, Math.ceil(all.length / size)), all));
    }
    return new Response(menu(deals));
  };
  return { fetchImpl, calls };
}
