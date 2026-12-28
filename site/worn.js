// Videos of people wearing a piece, picked by hand from public TikTok posts and shown with TikTok's own player.
// Each rule: store, pattern on the piece's name, videos as [id, creator]. A `line` rule means the video shows the same
// line but maybe not the same cut, and the app says so. Add a rule only when the post itself names the piece.
const V = {
  effort1: ['7538287127071640863', 'taramillamena'], effort2: ['7442093873737846072', 'bytifflo'], effort3: ['7542580587668819230', 'oliviadaytonn'], effort4: ['7204276610630012165', 'melodyzhou'], effort5: ['7203833615099252010', 'acnugs'], pants3: ['7609868071821495559', 'yesmissy'],
  puffA: ['7570366675887934751', 'bro0ketini'], puffB: ['7174518239454694699', 'the.olivia.sage'], puffC: ['7454314393405377838', 'laurenlicup'], puffWater: ['7444338593193020728', 'aritzia'], puffSnug: ['7555660618645228808', 'hailsperry'],
  boxyA: ['7188278578461560106', 'alefehr'], boxyB: ['7540339554822147342', 'sofinaaaaa'], sweatsA: ['7287265928230882565', 'jordanryleeh'], megaRib: ['7532700526941588750', 'sofinaaaaa'], sweatsB: ['7542191443629083912', 'hailsperry'], sweatsC: ['7205756384506334470', 'hailsperry'],
  bodyA: ['7290562008523590918', 'hailsperry'], bodyB: ['7141465618200513797', 'pixiecholita'], contourTee: ['7350809180841823530', 'thediocelina'], contourLong: ['7189741983689100586', 'deltarenee'], contourDress: ['7504419154229742890', 'aaliyahtanza'],
  audA: ['7263073204569115946', 'taygallart'], audB: ['7558281121562201357', 'mehreewin'], homeA: ['7445427126360149290', 'marianabohling'], homeB: ['7377118519248440619', 'catalinamyy'], homeC: ['7381264500999163166', 'byfeliciaip'],
  butA: ['7574561821374401805', 'carolinepaigew'], butB: ['7160381427781995819', 'lindsayangio'], butC: ['7299186281957887238', 'victoria.correiaaa'], butD: ['7261280876086988074', 'dayana_sabatin'], butCheeky: ['7501811129711381806', 'sarah_kliee'],
  onlyA: ['7569357252507815185', 'hannagrace.b'], onlyB: ['7580356479153081621', 'helgadockweiler'], onlyC: ['7575613278454435085', 'sweetandpetite'], coats: ['7565552513215237406', 'nnaanzy'], connor: ['7571227917884132638', 'nnaanzy'],
  agA: ['7374164291580202271', 'ppattynicole'], agB: ['7408004456174062890', 'citycyn'], lodA: ['7482531386809732357', 'melissavalentini'], lodB: ['7550500704494963982', 'heartof_tin'], lodC: ['7240161258207448326', 'isabelle_stjean_'], artisan: ['7495143458357873966', 'chohannahh'],
  wowA: ['7201014205787475246', 'momsinthemirror'], wowFlare: ['7184163995966836011', 'its_abby_abigail'], pixA: ['7261677635279801642', 'momentswith_mel'], pixB: ['7592353140012256567', 'sharyrivas_'], pixC: ['7139538896404221226', 'the.elegant.edit'], pixFlare: ['7179015609840094506', 'ruthieaugustin'], pixWide: ['7578536034015710519', 'carin_glennon'],
  stuA: ['7490936424737410347', 'mindfullymacy'], stuB: ['7475398639263730974', 'kristiipartyof6'], stuC: ['7475845575473171758', 'oldnavy'],
  gFlare: ['7341845758674603270', 'cbstyled'], gStride: ['7301854226857168170', 'heykatiesue'], gBaggy: ['7528176134941429047', 'danelynnn'], gUltra: ['7463514022642568490', 'amyvafa'], gMid: ['7604250878790487327', 'whitneygrett'],
  vsA: ['7574082456412818701', 'teahs_favoritefinds'], vsB: ['7578216369582279950', 'turah21'], vsC: ['7638834011225328927', 'klothesminded'], vsSet: ['7614580165171105055', 'simplyherlifestyle'], vsLogo: ['7535595896327720247', 'minjuugc'], vsZip: ['7590068034266549559', 'gap'],
  cashCard: ['7561067390461578551', 'lindslindssays'], cashCrew: ['7435016304001633582', 'gap'], bigA: ['7523598468162571551', 'dezbreel'], bigB: ['7502606767663090986', 'gap'], bigC: ['7503601940245351710', 'gap'],
  kThin: ['7355180600006905093', 'jamieleighgagnon'], kFrench: ['7263173792061476101', 'jamieleighgagnon'], kWing: ['7244632733580872965', 'jamieleighgagnon'], kLeak: ['7213800728765320494', 'reaganbaylee'],
};

const v = names => names.split(' ').map(n => V[n]);
const RULES = [
  ['aritzia', /effortless pant/i, v('effort1 effort2 effort3 effort4 effort5 pants3')],
  ['aritzia', /limitless pant/i, v('pants3')],
  ['aritzia', /agency pant/i, v('agA agB pants3')],
  ['aritzia', /lodge pant/i, v('lodA lodB lodC')],
  ['aritzia', /artisan pant/i, v('artisan')],
  ['aritzia', /super puff.*(₂o|2o)/i, v('puffWater')],
  ['aritzia', /supersnug.*puff|super puff.*supersnug/i, v('puffSnug')],
  ['aritzia', /super puff.*shorty/i, v('puffA puffB')],
  ['aritzia', /super puff.*long/i, v('puffA')],
  ['aritzia', /super puff(?!.*(vest|men))/i, v('puffC puffSnug puffA'), 'The Super Puff'],
  ['aritzia', /only coat/i, v('onlyA onlyB onlyC coats')],
  ['aritzia', /connor.*coat/i, v('connor coats')],
  ['aritzia', /sweatfleece boyfriend.*zip hoodie/i, v('boxyA boxyB sweatsA')],
  ['aritzia', /sweatfleece boyfriend wide/i, v('sweatsA')],
  ['aritzia', /sweatfleece mega (straight )?sweatpant/i, v('megaRib boxyA sweatsA')],
  ['aritzia', /sweatfleece/i, v('sweatsB sweatsC sweatsA boxyA'), 'Sweatfleece'],
  ['aritzia', /contour.*bodysuit/i, v('bodyA bodyB'), 'Contour bodysuits'],
  ['aritzia', /contour.*dress/i, v('contourDress'), 'Contour dresses'],
  ['aritzia', /contour(?!.*(bodysuit|dress|short|legging|pant)).*(top|t-shirt|longsleeve|tank|cami)/i, v('contourTee contourLong'), 'Contour tops'],
  ['aritzia', /audience.*dress/i, v('audA audB'), 'Audience dresses'],
  ['aritzia', /homestretch(?!.*(pant|short|dress|skirt|legging))/i, v('homeB homeA megaRib homeC'), 'HomeStretch'],
  ['aritzia', /^butter.*cheeky.*legging/i, v('butCheeky')],
  ['aritzia', /^butter/i, v('butA butB butD butC'), 'TnaBUTTER'],
  ['oldnavy', /\bwow\b.*flare/i, v('wowFlare')],
  ['oldnavy', /\bwow\b.*jean/i, v('wowA wowFlare'), 'Wow jeans'],
  ['oldnavy', /pixie.*flare/i, v('pixFlare')],
  ['oldnavy', /pixie.*wide/i, v('pixWide')],
  ['oldnavy', /pixie/i, v('pixA pixB pixC'), 'Pixie pants'],
  ['oldnavy', /studiosmooth/i, v('stuA stuB stuC'), 'StudioSmooth'],
  ['gap', /70s flare/i, v('gFlare')],
  ['gap', /stride.*jean/i, v('gStride gFlare')],
  ['gap', /ultrasoft.*baggy.*jean|baggy.*ultrasoft.*jean/i, v('gBaggy gUltra')],
  ['gap', /mid rise.*baggy.*jean/i, v('gMid gBaggy')],
  ['gap', /ultrasoft.*jean/i, v('gUltra gBaggy'), 'UltraSoft denim'],
  ['gap', /vintagesoft.*wide-leg sweatpant/i, v('vsA vsC')],
  ['gap', /vintagesoft.*zip hoodie/i, v('vsZip vsSet')],
  ['gap', /vintagesoft.*logo hoodie/i, v('vsLogo')],
  ['gap', /vintagesoft.*(sweatpant|jogger)/i, v('vsB vsSet vsA'), 'VintageSoft'],
  ['gap', /vintagesoft.*(sweatshirt|hoodie|crewneck)/i, v('vsLogo vsSet vsZip'), 'VintageSoft'],
  ['gap', /cashsoft.*cardigan/i, v('cashCard'), 'CashSoft'],
  ['gap', /cashsoft.*crew.*sweater/i, v('cashCrew')],
  ['gap', /big shirt/i, v('bigA bigB bigC')],
  ['knix', /leakproof.*ultrathin|ultrathin.*leakproof/i, v('kThin'), 'UltraThin leakproof underwear'],
  ['knix', /french cut/i, v('kFrench'), 'French cut underwear'],
  ['knix', /wingwoman/i, v('kWing')],
  ['knix', /leakproof.*(brief|bikini|hipster|thong|boyshort|underwear)(?!.*swim)/i, v('kLeak'), 'Leakproof underwear'],
];
// Exact pieces win. Only when there is none do videos of the same line stand in, under the line's own name.
export function worn(item) {
  if (item.w === 'M') return null;
  const hits = RULES.filter(([s, re]) => s === item.s && re.test(item.n.replace(/[™®]/g, ''))), exact = hits.filter(h => !h[3]), use = exact.length ? exact : hits.slice(0, 1);
  if (!use.length) return null;
  const seen = new Set(), videos = use.flatMap(h => h[2]).filter(([id]) => !seen.has(id) && seen.add(id)).slice(0, 6).map(([id, by]) => ({ id, by }));
  return { line: exact.length ? null : use[0][3], videos };
}
export const searchFor = (item, store) => 'https://www.tiktok.com/search?q=' + encodeURIComponent(`${store} ${item.n.replace(/[™®]/g, '').split(/ [-–] /)[0]}`);
export { V, RULES };
