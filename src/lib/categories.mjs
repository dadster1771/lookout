// Real garment types only. null means "known, but not clothing". undefined means "never seen
// before", which is left out and flagged, never assumed to be in scope.
const J = 'Jeans', T = 'T-Shirts', TOP = 'Tops', SW = 'Sweaters', HO = 'Sweatshirts', D = 'Dresses', P = 'Pants',
  SK = 'Skirts', SH = 'Shorts', C = 'Coats & Jackets', B = 'Blazers', A = 'Activewear', SL = 'Sleepwear', U = 'Underwear & Socks', SWIM = 'Swim';

export const ORDER = [C, SW, D, J, P, TOP, T, HO, A, SK, SH, B, SL, U, SWIM];

const ARITZIA = {
  'T-Shirt': T, Pant: P, Sweater: SW, Dress: D, Blouse: TOP, Puffer: C, Shorts: SH, Sweatshirt: HO, Sweatpant: P, Coat: C, Coats: C,
  Skirt: SK, Vest: C, Jacket: C, Legging: A, Bra: U, Socks: U, Sweatshorts: SH, Blazer: B, Blazers: B, Skort: SK, 'Bike Shorts': A,
  Intimates: U, Bomber: C, Bodysuits: TOP, Bodysuit: TOP, Trench: C, Shirt: TOP, Tights: U, Hosiery: U, Parka: C, Jumpsuits: D, Shell: C,
  Padded: C, Jeans: J,
  Neckwear: null, Belt: null, Beanie: null, Handwear: null, Headwear: null, Hat: null, 'Brimmed Hat': null, Footwear: null,
  'Small Goods': null, Bag: null, Tech: null,
};
export function aritziaCategory(subDept) {
  const list = Array.isArray(subDept) ? subDept : subDept ? [subDept] : [];
  for (const s of list) if (Object.hasOwn(ARITZIA, s)) return ARITZIA[s];
  return undefined;
}
export const ARITZIA_CLOTHING = Object.keys(ARITZIA).filter(k => ARITZIA[k]);
export const ARITZIA_KNOWN = Object.keys(ARITZIA);

const OLDNAVY = {
  tops: TOP, activewear: A, jeans: J, tees: T, bottoms: P, pants: P, sweaters: SW, dresses: D, 'graphic tees': T, bras: U, underwear: U, socks: U,
  'sleepwear and lounge': SL, sleepwear: SL, 'sleepwear bottoms': SL, swimwear: SWIM, 'short-sleeved tees': T, jackets: C, skirts: SK, shorts: SH, shirts: TOP,
  accessories: null, shoes: null, boots: null, beauty: null, 'flip flops': null, 'team sports gear': null, sandals: null, bags: null,
};
// Old Navy lists a few toddler and maternity records inside its adult departments, so the
// department page alone is not a safe filter. The product type must itself say adult.
export function oldNavyType(webProductType = '', name = '') {
  const m = String(webProductType).trim().toLowerCase().match(/^(?:z )?(womens|mens) (.+)$/);
  if (!m) return { dept: null, category: undefined };
  if (/\b(toddler|baby|girls?|boys?|kids?|infant|newborn)\b/i.test(name)) return { dept: null, category: undefined };
  const dept = m[1] === 'womens' ? 'W' : 'M';
  if (m[2] === 'sweatshirts & sweatpants' || m[2] === 'sweatpants & sweatshirts')
    return { dept, category: /pant|jogger|legging/i.test(name) ? P : HO };
  return { dept, category: Object.hasOwn(OLDNAVY, m[2]) ? OLDNAVY[m[2]] : undefined };
}
