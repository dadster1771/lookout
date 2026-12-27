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
// Gap Canada files its women's clothing under "womens", "petite" and "body".
const GAP = {
  jeans: J, jumpsuits: D, dresses: D, tees: T, shirts: TOP, tops: TOP, pants: P, sweaters: SW, sweatshirts: HO, shorts: SH, skirts: SK, jackets: C, outerwear: C, blazers: B, bras: U, underwear: U,
  sleepwear: SL, 'sleepwear tops': SL, 'sleepwear bottoms': SL, 'lounge bottoms': SL, 'lounge tops': SL, 'active tops': A, 'active bottoms': A, swimwear: SWIM, socks: null,
  bags: null, accessories: null, scarves: null, hats: null, 'hair accessories': null, gloves: null, belts: null, shoes: null, jewelry: null, earrings: null, rings: null, bracelets: null, necklaces: null, boots: null, flats: null, sandals: null, sneakers: null, slides: null, heels: null, 'pumps & mules': null, sunglasses: null,
};
const YOUNG = /\b(toddler|baby|girls?|boys?|kids?|infant|newborn|teen|maternity|dogs?|pets?)\b/i;
export function gapType(webProductType = '', name = '') {
  const m = String(webProductType).trim().toLowerCase().match(/^(?:z )?(womens|petite|body) (?:(?:long-|short-)?sleeve(?:d|less) )?(.+)$/);
  if (!m || YOUNG.test(name)) return { dept: null, category: undefined };
  return { dept: 'W', category: Object.hasOwn(GAP, m[2]) ? GAP[m[2]] : undefined };
}

// Athleta writes "womens tops tank" and "womens swim bikini", so the leading word decides.
const ATHLETA = [[/^tops? sweatshirt/, HO], [/^tops? (tank|short)/, T], [/^tops?\b/, TOP], [/^bras?\b/, A], [/^(pants|capris)\b/, P], [/^(shorts|skorts)\b/, SH], [/^skirts?\b/, SK], [/^dresses|^jumpsuits?/, D], [/^(jackets|vests|outerwear)\b/, C], [/^sweaters?\b/, SW],
  [/^swim/, SWIM], [/^sleepwear/, SL], [/^underwear/, U], [/^(socks|hats|bags|gloves|health|shoes|accessor|scar|belts|jewel|equipment|mat|hair)/, null]];
export function athletaType(webProductType = '', name = '') {
  const m = String(webProductType).trim().toLowerCase().match(/^womens (.+)$/);
  if (!m || YOUNG.test(name)) return { dept: null, category: undefined };
  if (/^(pants|capris)\b/.test(m[1]) && /legging|tight\b/i.test(name)) return { dept: 'W', category: A };
  return { dept: 'W', category: ATHLETA.find(([re]) => re.test(m[1]))?.[1] };
}

// Independent shops describe garments in their own words, so the words are matched, most
// specific first. Anything not recognised as clothing is left out.
const WORDS = [
  [null, /\b(gift|shoes?|boots?|sandals?|sneakers?|slippers?|heels?|mules?|loafers?|flats|bags?|totes?|wallets?|jewel|earrings?|necklaces?|rings?|bracelets?|hats?|caps?|beanies?|toques?|scarf|scarves|gloves?|mitt|belts?|sunglasses|eyewear|candles?|hair|accessor|beauty|fragrance|perfume|home|mugs?|bottle|stickers?|keychain|blankets?|towels?|pillow|bedding|swatch|sample|insurance|shipping|donation|warranty|umbrella|keepsake|tape|book|decor|kitchen)/],
  [U, /\b(underwear|pant(y|ies)|thongs?|briefs?|bikini bottoms? underwear|boyshorts?|bras?|bralettes?|shapewear|lingerie|intimates?|socks?|tights|hosiery|slips?\b(?! dress| skirt))/],
  [SWIM, /\b(swim|bikini|one-piece swim|rash ?guard|cover-?ups?)/], [SL, /\b(pajama|pyjama|pj|sleep|robe|nightgown|nightdress|lounge)/],
  [D, /\b(dress(es)?|gown|jumpsuits?|rompers?|playsuits?|overalls?)\b/], [B, /\bblazers?|suit jacket/], [C, /\b(coats?|jackets?|parkas?|puffers?|trench|outerwear|vests?|shackets?|bomber|anorak|raincoat|gilet)\b/],
  [A, /\b(leggings?|sports? bra|activewear|bike shorts?|active|athletic|yoga)\b/], [HO, /\b(hoodies?|sweatshirts?|crewnecks?|pullover fleece|fleece|half.?zip|quarter.?zip)\b/], [SW, /\b(sweaters?|cardigans?|knitwear|turtlenecks?|pullovers?|knits?)\b/],
  [J, /\b(jeans?|denim pants?)\b/], [SK, /\bskirts?|skorts?\b/], [SH, /\bshorts?\b(?!.?sleeve)/], [P, /\b(pants?|trousers?|joggers?|sweatpants?|chinos?|culottes?|bottoms?|slacks|capris?)\b/],
  [T, /\b(t-?shirts?|tees?|tanks?|camis?|camisoles?)\b/], [TOP, /\b(tops?|blouses?|shirts?|bodysuits?|tunics?|corsets?|bustiers?|polos?|halters?|tube|henleys?)\b/],
];
export function wordCategory(...texts) {
  for (const t of texts) {
    const s = String(t || '').toLowerCase();
    if (!s) continue;
    const hit = WORDS.find(([, re]) => re.test(s));
    if (hit) return hit[0];
  }
  return undefined;
}
export const notAdultWomen = t => /\b(men|mens|men's|boys?|girls?|kids?|baby|babies|toddlers?|infants?|newborns?|youth|teens?|tweens?|unisex kids|dogs?|pets?|maternity|child(ren)?)\b/i.test(String(t || '').replace(/\bboy ?(friend|shorts?|cut)|baby ?(tee|t-shirt|doll|rib)|girl ?friend/gi, ''));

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
