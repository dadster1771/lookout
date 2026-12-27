import { notAdultWomen, wordCategory } from '../lib/categories.mjs';
import { family, sizeTokens } from '../lib/facts.mjs';

// Many independent shops run on Shopify, which publishes each shop's own product list as plain JSON.
export async function collect({ http, watch, now = new Date() }) {
  const { host, mixed } = watch, products = [], warnings = [];
  for (let page = 1; page <= 20; page++) {
    const body = await http.json(`https://${host}/products.json?limit=250&page=${page}`);
    if (!Array.isArray(body.products)) throw new Error(`${watch.name}: unexpected answer shape`);
    products.push(...body.products);
    if (!body.products.length) break; // a page can come back short in the middle, so only an empty one is the end
    if (page === 20) warnings.push('Stopped after 5,000 products');
  }
  const { currency } = await http.json(`https://${host}/cart.js`);
  if (currency !== 'CAD') throw new Error(`${watch.name}: prices came back in ${currency || 'an unknown currency'}, not Canadian dollars`);
  const variants = normalise(products, { host, mixed, now });
  if (!variants.length) throw new Error(`${watch.name}: no women's clothing came back`);
  return { variants, listedTotal: products.length, promos: [], notes: [], warnings };
}

const tagsOf = p => (Array.isArray(p.tags) ? p.tags : String(p.tags || '').split(',')).map(t => t.trim());
const small = (src, w = 400) => { try { const u = new URL(src, 'https://cdn.shopify.com'); u.searchParams.set('width', w); return u.href; } catch { return ''; } };

export function normalise(products, { host, mixed = false, now = new Date() }) {
  const out = [];
  for (const p of products) {
    const type = p.product_type || '', tags = tagsOf(p);
    if (!p.title || !p.handle || notAdultWomen(type) || notAdultWomen(p.title)) continue;
    // In a shop that sells to everyone, a garment must say it is women's.
    const says = [type, p.title, ...tags].join(' | ');
    if (mixed && (!/\bwom[ae]n/i.test(says) || tags.some(t => /^(gender[:_-]?\s*)?(men|mens|men's|kids|unisex)$/i.test(t)))) continue;
    const byType = wordCategory(type), category = byType === undefined ? wordCategory(p.title) : byType;
    if (!category || wordCategory(p.title) === null) continue;
    const opt = re => { const i = (p.options || []).findIndex(o => re.test(o.name)); return i < 0 ? null : `option${i + 1}`; };
    const colourKey = opt(/colou?r|shade|wash/i), sizeKey = opt(/size|waist/i);
    // Some shops put the colour in the name: "Rib Tank - Black".
    const split = !colourKey && / [-|–] ([^-|–]{3,30})$/.exec(p.title);
    const colours = new Map();
    for (const v of p.variants || []) {
      if (v.available === false) continue;
      const colour = colourKey ? v[colourKey] : split ? split[1] : '';
      const price = +v.price, was = +v.compare_at_price;
      if (!(price > 0)) continue;
      if (!colours.has(colour)) colours.set(colour, []);
      colours.get(colour).push({ v, price, regular: was > price ? was : price });
    }
    for (const [colour, list] of colours) {
      // The price shown must be one a shopper can really pay: the lowest still in stock, with its own regular price.
      const best = list.reduce((a, b) => (b.price < a.price ? b : a));
      const own = (p.images || []).filter(i => (i.variant_ids || []).some(id => list.some(x => x.v.id === id)));
      const pics = [...new Set([list[0].v.featured_image?.src, ...own.map(i => i.src), ...(colours.size === 1 ? (p.images || []).map(i => i.src) : [])].filter(Boolean))];
      const imgs = (pics.length ? pics : (p.images || []).slice(0, 1).map(i => i.src)).slice(0, 4).map(s => small(s));
      const age = (now - new Date(p.created_at || p.published_at || 0)) / 864e5;
      out.push({
        id: `${p.id}-${best.v.id}`, group: String(p.id), name: p.title.replace(/\s*[-–|]\s*(last call|final sale|clearance|last chance)\s*$/i, '').trim(), dept: 'W', category, price: best.price, regular: best.regular, pct: Math.floor((1 - best.price / best.regular) * 100 + 0.01), extra: null,
        clearance: /final sale|clearance|last chance|last call/i.test(says), colour, family: family(colour) || family(split?.[1]), sizes: [...new Set(list.flatMap(x => (sizeKey ? sizeTokens(x.v[sizeKey]) : [])))],
        brand: null, rating: null, reviews: 0, isNew: age >= 0 && age < 30, occasions: '', url: `https://${host}/products/${p.handle}${colours.size > 1 ? `?variant=${best.v.id}` : ''}`, img: imgs[0] || '', imgs,
      });
    }
  }
  return out;
}
