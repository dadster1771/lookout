// Records shaped exactly like the live answers read on 2026-12-27 (trimmed to used fields).
export const algoliaHit = (id, o = {}) => ({
  objectID: `${id}-${o.color || '38303'}${o.dup ? '_duplicate' : ''}`, distinctId: `${id}-38303`, masterId: String(id), color: o.color || '38303', refinementColor: 'Green',
  slug: `cozy-hoodie/${id}.html`, c_displayName: o.name ?? `Cozy Hoodie ${id}`, name: '', dept: o.dept ?? 'W', subDept: o.subDept ?? ['Sweatshirt'], defaultImage: `f26_a03_${id}_38303_off_a`,
  onSale: true, orderable: true, price: o.recordPrice ?? o.price ?? priced(85, o.pct ?? 30), rating: 4.5, reviewCount: 12, categories: o.categories || [],
  selectableColors: o.colours ?? [swatch(o.color || '38303', o.price ?? priced(85, o.pct ?? 30), id, o)],
});
export const swatch = (code, price, id = 1, o = {}) => ({ colorIds: { [code]: [`f26_a03_${id}_${code}_on_a`, `f26_a03_${id}_${code}_off_a`] }, value: o.colour || 'MOSS GREEN', refColor: o.ref || 'Green', shippableSizes: o.sizes || ['2XS', 'S', 'M'],
  prices: [{ source: 'cad-list-prices', prices: [price.max] }, ...(price.discount ? [{ source: 'cad-sale-prices', prices: [price.min] }] : [])] });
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
  return { sizes: o.sizes || [], reviewScore: 4.2, reviewCount: 10, styleId: id, styleName: o.name || `Style ${id}`, webProductType: type, styleColors: Array.from({ length: n }, (_, k) => ({
    ccId: `${id}00${k}`, ccName: 'Blue', effectivePrice: effective, regularPrice: String(regular), priceType: o.priceType || (pct ? 'P' : 'R'), percentageOff: pct ? String(pct) : '', inventoryStatus: o.stock || 'In Stock', ccLevelBadges: o.badge ? [{ id: o.badge }] : [],
    ccLevelMarketingFlags: o.flag ? [{ content: o.flag }] : [], images: [{ type: 'P01', path: `/webcontent/0062/324/476/cn${id}.jpg` }, { type: 'VLI', path: `/webcontent/0062/324/468/cn${id}.jpg` }],
  })) };
};
export const REAL_TODDLER = { styleId: '885575', styleName: 'Dynamic Fleece Zip-Front Hoodie for Toddler Boys', webProductType: 'toddler boy sweatshirts & sweatpants', styleColors: [{ ccId: '885575003', ccName: 'Black', effectivePrice: '18.49', regularPrice: '36.99', priceType: 'P', percentageOff: '50', inventoryStatus: 'In Stock', ccLevelMarketingFlags: [{ content: 'Hot Deal + Extra 15% Off $80+' }], images: [] }] };
export const onPage = (styles, p = 0, total = 1, all = styles) => ({
  pagination: { pageSize: '300', currentPage: String(p), pageNumberTotal: String(total) }, totalColors: String(all.flatMap(s => s.styleColors).length),
  categories: [{ categoryId: '1', categoryName: 'x', ccList: styles.flatMap(s => s.styleColors.map(c => ({ ccId: c.ccId, styleId: s.styleId }))) }], products: styles, facets: FACETS,
});
// Size paths look like variant|kind|dimension|size.
const FACETS = [{ name: 'size', options: [{ name: '1', localeName: 'Regular', options: [{ name: '3', localeName: 'Tops', options: [{ name: '1', localeName: 'size', options: [{ name: '16', localeName: 'M' }, { name: '17', localeName: 'L' }] }] }, { name: '61', localeName: 'Bottoms', options: [{ name: '1', localeName: 'size', options: [{ name: '747', localeName: '8:M' }] }] }, { name: '9', localeName: 'Shoes', options: [{ name: '1', localeName: 'size', options: [{ name: '8', localeName: '8' }] }] }] }] }];
export const menu = deals => {
  const nav = Object.entries({ Women: [], Men: [], Girls: [], ...deals }).map(([name, links]) => ({ type: 'division', name, children: [{ type: 'section', name: 'Deals', children: links.map(([n, cid]) => ({ type: 'category', name: n, link: `/browse/x?cid=${cid}` })) }] }));
  return `<html><script>self.__next_f.push([1,"${JSON.stringify({ mobileNav: { hamburgerNavData: nav } }).slice(1, -1).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"])</script></html>`;
};

const BR = [onStyle('womens blazers', 1, { id: '888', name: 'Wool Blazer', regular: 250, pct: 0 })], AT = [onStyle('womens tops tank', 1, { id: '889', name: 'Ascent Tank', regular: 70, pct: 0, flag: '40% Off Taken at Checkout' })];
// A fake pair of stores speaking the same protocol as the real ones.
export function stores({ aritzia = [], women = [], men = [], cids = {}, deals = {}, fail = {}, gap = [onStyle('petite tees', 2, { id: '777', name: 'Vintage Tee', pct: 0 })], shops = {} }) {
  const calls = [];
  const json = (o, status = 200) => new Response(JSON.stringify(o), { status });
  const test = (h, f) => {
    if (h.gone) return false;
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
        return { nbHits: hits.length || (q.filters === 'dept:W' ? 5195 : 0), hits: hits.slice(0, q.hitsPerPage), facets: Object.fromEntries((q.facets || []).map(k => [k, Object.keys(facet(k)).length ? facet(k) : { Belt: 1 }])) };
      }) });
    }
    if (/api\.gapcanada/.test(url)) {
      const q = new URL(url).searchParams;
      if (fail[{ on: 'oldnavy', gap: 'gap', br: 'banana', at: 'athleta' }[q.get('brand')]]) return json({}, 504);
      let all = { 1185233: women, 1031099: men, 1127938: gap, 1158705: BR, 3043230: AT, ...cids }[q.get('cid')] || [];
      if (q.get('size')) all = all.filter(s => (s.sizes || []).some(z => q.get('size').split(',').includes(z)));
      const p = +q.get('pageNumber'), size = 100;
      return json(onPage(all.slice(p * size, (p + 1) * size), p, Math.max(1, Math.ceil(all.length / size)), all));
    }
    if (/knix/.test(url)) return json({}, 429);
    const shop = shops[new URL(url).host];
    if (shop) return json(/cart\.js/.test(url) ? { currency: shop.currency || 'CAD' } : { products: shop.products.slice((new URL(url).searchParams.get('page') - 1) * 250).slice(0, 250) });
    return new Response(menu(deals));
  };
  return { fetchImpl, calls };
}
