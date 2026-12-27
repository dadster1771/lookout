// Small shared vocabulary, so sizes and colours mean the same thing whichever store they came from.
export const LETTERS = ['3XS', 'XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', '1X', '2X', '3X', '4X'];
export const NUMBERS = ['00', ...Array.from({ length: 16 }, (_, i) => String(i * 2))];
export const WAISTS = Array.from({ length: 14 }, (_, i) => String(22 + i));
const ALIAS = { '2XS': 'XXS', XXXS: '3XS', '2XL': 'XXL', '3XL': '3X', XXXL: '3X', '4XL': '4X', XXXXL: '4X', '1XL': '1X', 'X-SMALL': 'XS', 'XX-SMALL': 'XXS', XSMALL: 'XS', XXSMALL: 'XXS', SMALL: 'S', MEDIUM: 'M', LARGE: 'L', 'X-LARGE': 'XL', XLARGE: 'XL', 'XX-LARGE': 'XXL', XXLARGE: 'XXL', OS: 'One size', 'O/S': 'One size', ONE: 'One size', 'ONE SIZE': 'One size', OSFA: 'One size' };
const RANK = new Map([...LETTERS, ...NUMBERS, ...WAISTS, 'One size'].map((s, i) => [s, i]));

// "8:M" and "0/25" are the store's own statement that the two mean the same garment.
export function sizeTokens(label) {
  const out = new Set(), raw = String(label ?? '').trim().toUpperCase();
  if (ALIAS[raw]) return [ALIAS[raw]];
  for (let t of raw.split(/[:/]/)) {
    t = t.trim().replace(/^(US|SIZE|W)\s*(?=\d)/, '');
    t = ALIAS[t] || t;
    if (RANK.has(t)) out.add(t);
  }
  return [...out];
}
export const sortSizes = list => [...new Set(list)].sort((a, b) => (RANK.get(a) ?? 99) - (RANK.get(b) ?? 99));

const FAMILIES = [
  ['Black', /black|noir|onyx|jet\b|caviar|ebony/], ['White', /white|ivory|cream\b|snow|chalk|milk\b|pearl|birch|salt\b|alabaster|vanilla|eggshell/], ['Grey', /gr[ae]y|charcoal|heather|silver|slate|\bash\b|smoke|steel|graphite|pewter|chrome/],
  ['Blue', /blue|navy|indigo|denim|cobalt|azure|sky\b|\bwash|chambray|midnight|ocean|sapphire|admiral/], ['Green', /green|olive|sage|moss|forest|emerald|mint|khaki green|fern|pine|hunter|teal|jade|eucalyptus/],
  ['Pink', /pink|rose\b|blush|fuchsia|magenta|coral|bubblegum|peony/], ['Red', /\bred\b|burgundy|wine|crimson|scarlet|maroon|cherry|ruby|merlot|cranberry|bordeaux|rust\b/], ['Purple', /purple|lilac|lavender|violet|plum|mauve|orchid|eggplant/],
  ['Brown', /brown|chocolate|mocha|espresso|coffee|cocoa|cacao|chestnut|cognac|walnut|java\b/], ['Beige', /beige|tan\b|taupe|camel|sand\b|oat|khaki|stone|nude|almond|natural|latte|ecru|linen\b|bone\b|mushroom|wheat|caramel/],
  ['Yellow', /yellow|butter|lemon|gold|mustard|honey|sun\b/], ['Orange', /orange|peach|apricot|tangerine|terracotta|papaya/], ['Multi', /multi|stripe|plaid|print|floral|leopard|check|dot\b|tie.?dye|camo/],
];
export const COLOURS = FAMILIES.map(f => f[0]);
const GIVEN = { gray: 'Grey', tan: 'Beige', taupe: 'Beige', silver: 'Grey', gold: 'Yellow' };
export function family(name, given) {
  const g = given && given !== 'null' ? String(given) : null;
  if (g) { const t = GIVEN[g.toLowerCase()] || g; if (COLOURS.includes(t)) return t; }
  const n = String(name || '').toLowerCase();
  return FAMILIES.find(([, re]) => re.test(n))?.[0] || null;
}
export const OCCASIONS = { p: 'Party', w: 'Work', v: 'Vacation', g: 'Wedding guest' };
