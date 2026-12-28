import { learn, knows, pick, reason, similar, outfit, indexText, searcher, inSize } from './taste.js';
import { ON } from './features.js';
import { worn, searchFor } from './worn.js';

const $ = (s, r = document) => r.querySelector(s);
const main = $('#main');
const el = (tag, props = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (k === 'html') n.innerHTML = v; // only ever fixed icon markup from this file
    else if (k in n && !k.includes('-') && k !== 'list') n[k] = v;
    else n.setAttribute(k, v);
  }
  n.append(...kids.flat(Infinity).filter(k => k != null && k !== false));
  return n;
};
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const keep = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
const svg = d => `<svg viewBox="0 0 24 24">${d}</svg>`;
const ICON = {
  heart: svg('<path d="M12 20S4 15 4 9.3A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 8 2.3C20 15 12 20 12 20Z"/>'), no: svg('<path d="M6 6l12 12M18 6 6 18"/>'),
  share: svg('<path d="M12 15V3m0 0L8 7m4-4 4 4M7 11H5v10h14V11h-2"/>'), plus: svg('<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8v8M8 12h8"/>'),
  play: svg('<path d="M8 5.500v13l11-6.500z"/>'), back: svg('<path d="M15 5l-7 7 7 7"/>'), next: svg('<path d="M9 5l7 7-7 7"/>'), search: svg('<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>'), tune: svg('<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>'),
  shuffle: svg('<path d="M4 7h3c5 0 5 10 10 10h3m0 0-2.500-2.500M20 17l-2.500 2.500M4 17h3c1.500 0 2.500-.9 3.300-2M14 9c.8-1.200 1.700-2 3-2h3m0 0-2.500-2.500M20 7l-2.500 2.500"/>'),
};
const icon = k => el('i', { className: 'ic', html: ICON[k] });
const money = n => '$' + (Number.isInteger(n) ? n : n.toFixed(2));
const plural = (n, one, many = one + 's') => `${n.toLocaleString('en-CA')} ${n === 1 ? one : many}`;
const COLOUR = { Black: '#1d1a1f', White: '#fff', Grey: '#9a979c', Blue: '#3f66a8', Green: '#5d7a54', Pink: '#eaa0bd', Red: '#b32b35', Purple: '#7d5a9b', Brown: '#6b4a36', Beige: '#d6c3a5', Yellow: '#ecc94f', Orange: '#e08a45', Multi: 'conic-gradient(#e0657f, #e9c04f, #6da56b, #4f7fc0, #9b6bb5, #e0657f)' };
const OCCASION = { p: 'Going out', w: 'Work', v: 'Vacation', g: 'Wedding guest' };
const SIZES = { letters: ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', '1X', '2X', '3X', '4X'], numbers: ['00', '0', '2', '4', '6', '8', '10', '12', '14', '16', '18', '20', '22', '24'], waists: ['23', '24', '25', '26', '27', '28', '29', '30', '31', '32', '33', '34'] };

let data = null, config = {}, loadError = false;
let f = { store: null, cat: null, min: 0, who: null, sort: 'match', clearance: false, mine: false, ...load('filters', {}) };
const EMPTY = { q: '', stores: [], cat: null, colours: [], mine: false, max: 0, occasion: null, sale: false, fresh: false, who: 'W', sort: 'match' };
let shop = { ...EMPTY, ...load('shop', {}), q: '' };
let saved = load('saved', {}), no = load('no', {}), sentReqs = load('requests', []), notes = load('notes', []);
let me = { sizes: [], colours: [], stores: [], hiddenStores: [], budget: 0, loved: [], quiz: false, fit: {}, ...load('me', {}) };
let wants = load('wants', []), lists = load('lists', []), looks = load('looks', []), seen = load('seen', []);
let alerts = { on: false, muted: [], freq: 'every', drops: true, endpoint: null, synced: 0, pending: null, ...load('alerts', {}) };
const keepMe = patch => { me = { ...me, ...patch }; keep('me', me); tasteNow = null; };

/* ---------- device ---------- */
const ua = navigator.userAgent;
const isIOS = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
const installed = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
const iosVersion = () => { const m = ua.match(/OS (\d+)[_.](\d+)/); return m ? +m[1] + +m[2] / 100 : null; };
const pushReady = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const today = () => new Date().toISOString().slice(0, 10);

/* ---------- toast ---------- */
let toastTimer;
function toast(text, action, fn) {
  const t = $('#toast');
  t.replaceChildren(el('span', {}, text), action ? el('button', { onclick: () => { t.replaceChildren(); fn(); } }, action) : '');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.replaceChildren(), 5000);
}

/* ---------- data ---------- */
let byId = new Map(), texts = new Map(), tasteNow = null, loadedAt = 0;
const taste = () => (tasteNow ??= learn({ saved, no, seen: seen.map(id => byId.get(id)), loved: me.loved, colours: me.colours, stores: me.stores }));
const opts = () => ({ budget: me.budget, day: today() });
const storeName = id => data?.stores[id]?.name || id;
const storeEntries = () => Object.entries(data?.stores || {});
const live = () => data.items.filter(i => !no[i.i] && !me.hiddenStores.includes(i.s));
const isNew = i => i.h || (i.j && (Date.now() - new Date(i.j)) / 864e5 < 7);
// A size set for one store wins over the general ones there.
const sizesAt = store => (ON.storeSizes && me.fit[store]?.length ? me.fit[store] : me.sizes);
const fits = i => inSize(i, sizesAt(i.s));
// For suggestions: women's, not clearance, and if we know the item has none of her sizes, skip it.
const suggestable = () => live().filter(i => i.w === 'W' && !i.x && i.g && !(sizesAt(i.s).length && i.z && !fits(i) && !sizeSystemUnknown(i)));
const sizeSystemUnknown = i => !Object.values(SIZES).some(sys => i.z.some(z => sys.includes(z)) && sizesAt(i.s).some(z => sys.includes(z)));
const sizeNews = i => {
  const was = saved[i.i];
  if (!ON.sizeBack || !was?.z || !i.z || !sizesAt(i.s).length || sizeSystemUnknown(i) || sizeSystemUnknown(was)) return null;
  return fits(i) === fits(was) ? null : fits(i) ? 'back' : 'gone';
};

async function refresh(loud) {
  try {
    const get = async p => { const r = await fetch('data/' + p); if (!r.ok) throw 0; return r.json(); };
    const index = await get('index.json'); loadedAt = Date.now(); loadError = false;
    if (data && index.builtAt === data.builtAt && !loud) return;
    const next = { ...index, items: [] };
    const parts = await Promise.all(Object.keys(index.stores).map(id => get(`${id}.json`).catch(() => { next.partial = true; return []; })));
    next.items = parts.flat(); data = next;
    if (next.partial) loadedAt = 0;
    byId = new Map(data.items.map(i => [i.i, i])); texts = new Map(); tasteNow = null; shelfCache = null;
  } catch { loadError = !data; }
  render();
}
const chunkOf = id => [...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % 16;
const details = async i => { const r = await fetch(`data/more/${i.s}-${chunkOf(i.i)}.json`); if (!r.ok) throw 0; return ((await r.json())[i.i] || []).map(([name, fam, price, regular, off, sizes, url, imgs]) => ({ name, fam, price, regular, off, sizes, url, imgs })); };

/* ---------- cards ---------- */
const photo = (src, props = {}) => src && el('img', { src, alt: '', loading: 'lazy', decoding: 'async', referrerPolicy: 'no-referrer', onerror: e => e.target.remove(), ...props });
function setSaved(i, on) {
  if (on) saved[i.i] = { ...i, at: Date.now(), was: i.p }; else { delete saved[i.i]; for (const l of lists) l.ids = l.ids.filter(x => x !== i.i); keep('lists', lists); }
  keep('saved', saved); tasteNow = null;
  clearTimeout(watchTimer); watchTimer = setTimeout(syncWatch, 1500);
}
let watchTimer;
function heart(i, after) {
  const b = el('button', { className: 'act save', 'aria-label': `Save ${i.n}`, 'aria-pressed': String(!!saved[i.i]), onclick: e => {
    e.preventDefault(); e.stopPropagation();
    const on = !saved[i.i]; setSaved(i, on); b.setAttribute('aria-pressed', String(on));
    toast(on ? 'Saved. We\'ll show it here if the price drops.' : 'Removed from Saved'); after?.(on);
  } }, icon('heart'));
  return b;
}
function dismiss(i, node) {
  no[i.i] = { n: i.n, c: i.c, s: i.s, p: i.p, f: i.f, b: i.b }; keep('no', no); tasteNow = null; node?.remove();
  toast('Hidden. You\'ll see less like it.', 'Undo', () => { delete no[i.i]; keep('no', no); tasteNow = null; render(); });
}
function card(i, { gone, why, nope = true, small, after } = {}) {
  const drop = saved[i.i] && saved[i.i].was - i.p > 0.5 ? saved[i.i].was - i.p : 0;
  const size = gone ? null : sizeNews(i);
  const node = el('article', { className: 'card' + (small ? ' small' : ''), 'data-id': i.i },
    el('a', { href: gone ? i.u : '#item=' + encodeURIComponent(i.i), ...(gone ? { target: '_blank', rel: 'noopener noreferrer' } : { onclick: e => { e.preventDefault(); go('item', { id: i.i }); } }) },
      el('div', { className: 'photo' }, el('span', {}, i.c), photo(i.g), i.d >= 10 ? el('span', { className: 'off' }, `${i.d}% off`) : isNew(i) ? el('span', { className: 'off new' }, 'New') : null),
      el('div', { className: 'name' }, i.n),
      el('div', { className: 'price' }, i.m ? el('small', {}, 'from ') : null, money(i.p), i.r > i.p ? [' ', el('s', {}, money(i.r))] : null),
      drop ? el('div', { className: 'meta good' }, `${money(+drop.toFixed(2))} less than when you saved it`) : null,
      size ? el('div', { className: size === 'back' ? 'meta good' : 'meta' }, size === 'back' ? 'Your size is back' : 'Your size sold out') : null,
      i.e && el('div', { className: 'meta' }, i.e),
      el('div', { className: 'meta' }, gone ? 'No longer listed' : [storeName(i.s), i.w === 'M' ? 'Men' : null, i.x ? 'Clearance' : null, i.k > 1 ? `${i.k} colours` : null].filter(Boolean).join(' · ')),
      why ? el('div', { className: 'why' }, why) : null),
    nope && !gone && !small && el('button', { className: 'act no', 'aria-label': `Not for me: ${i.n}`, onclick: () => dismiss(i, node) }, icon('no')), heart(i, after));
  return node;
}
let watcher;
function grid(list, make = i => card(i)) {
  const g = el('div', { className: 'grid' }), end = el('div', { style: 'height:1px' });
  let at = 0;
  const more = () => { g.append(...list.slice(at, at += 24).map(make)); if (at >= list.length) watcher?.disconnect(); };
  watcher?.disconnect(); watcher = new IntersectionObserver(es => es.some(e => e.isIntersecting) && more(), { rootMargin: '900px' });
  more(); watcher.observe(end);
  return [g, end];
}
const chip = (label, on, fn, props = {}) => el('button', { className: 'chip', 'aria-pressed': String(!!on), onclick: fn, ...props }, label);
const pickOne = (label, value, options, fn) => el('select', { className: 'chip', 'aria-label': label, onchange: e => fn(e.target.value) }, options.map(([v, t]) => el('option', { value: v, selected: v === value }, t)));
const shelf = (title, items, { see, sub, make = i => card(i) } = {}) => (items.length ? el('section', { className: 'shelf' }, el('header', {}, el('div', {}, el('h2', {}, title), sub && el('p', { className: 'soft' }, sub)), see && el('button', { className: 'link', onclick: see, 'aria-label': `See all: ${title}` }, 'See all')), el('div', { className: 'row' }, items.map(make))) : null);
const top = (title, sub) => el('div', { className: 'pad' }, el('h1', {}, title), sub && el('p', { className: 'soft', style: 'margin-top:4px' }, sub));
const bar = title => el('div', { className: 'topbar' }, el('button', { className: 'round', 'aria-label': 'Back', onclick: back }, icon('back')), el('b', {}, title));
const empty = (title, text, ...more) => el('div', { className: 'empty' }, el('h2', {}, title), text && el('p', { className: 'soft' }, text), ...more);
const loadingView = () => (loadError ? [empty('Can\'t load right now', 'Check your connection and try again.', el('button', { className: 'btn', onclick: () => refresh(true) }, 'Try again'))]
  : [el('div', { className: 'pad' }, el('h1', {}, 'Lookout')), el('div', { className: 'grid', 'aria-label': 'Loading' }, Array.from({ length: 6 }, () => el('div', { className: 'photo ghost' })))]);
function ago(iso) {
  if (!iso) return 'not checked yet';
  const h = (Date.now() - new Date(iso)) / 36e5;
  return h < 1.5 ? 'checked just now' : h < 24 ? `checked ${Math.round(h)} hours ago` : h < 48 ? 'checked yesterday' : `checked ${Math.round(h / 24)} days ago`;
}

/* ---------- for you ---------- */
let shelfCache = null, lookSeed = 0;
function openShop(patch) { shop = { ...EMPTY, ...patch }; keep('shop', shop); go('shop'); }
function homeView() {
  if (!data) return loadingView();
  const t = taste(), known = knows(t), key = `${data.builtAt}|${Object.keys(no).length}|${me.sizes}|${JSON.stringify(me.fit)}|${me.colours}|${me.budget}|${me.hiddenStores}|${me.loved.length}|${Object.keys(saved).length}`;
  if (shelfCache?.key !== key) {
    const pool = suggestable(), used = new Set();
    const take = (list, n = 12) => { const got = pick(list.filter(i => !used.has(i.i)), t, opts(), n); got.forEach(r => used.add(r.i.i)); return got; };
    shelfCache = { key, pool, picks: take(pool, 14), dropped: take(pool.filter(i => i.y)), fresh: take(pool.filter(isNew)), loved: take(pool.filter(i => i.v >= 4.5 && i.vc >= 40)), cheap: take(pool.filter(i => i.p <= 35 && i.d >= 20)) };
  }
  const c = shelfCache, h = new Date().getHours();
  const drops = Object.values(saved).map(s => byId.get(s.i)).filter(i => i && saved[i.i].was - i.p > 0.5);
  const back = Object.values(saved).map(s => byId.get(s.i)).filter(i => i && sizeNews(i) === 'back');
  const recent = seen.map(id => byId.get(id)).filter(Boolean).slice(0, 12);
  const row = (list, whys) => ({ make: r => card(r.i, { why: whys ? reason(r.why) : null }) });
  const count = data.items.length;
  return [
    top(h < 5 ? 'Still up?' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening', count ? `${count.toLocaleString('en-CA')} pieces from ${plural(storeEntries().length, 'store')}, ${ago(data.builtAt)}` : null),
    ON.quiz && !me.quiz && el('div', { className: 'hero' }, el('h2', {}, known ? 'Want better picks?' : 'Let\'s learn your style'), el('p', {}, 'Tap a few things you like, add your sizes, and this page becomes yours. It takes a minute.'), el('button', { className: 'btn', onclick: () => go('quiz') }, 'Start')),
    (me.quiz || !ON.quiz) && !me.sizes.length && el('div', { className: 'banner' }, el('span', {}, 'Add your sizes to only see what fits.'), el('button', { className: 'link', onclick: () => go('sizes') }, 'Add')),
    el('div', { className: 'stores' }, storeEntries().filter(([, s]) => s.headline).map(([id, s]) => el('button', { className: 'store', onclick: () => { setFilterQuiet({ store: id, cat: null }); go('deals'); } }, el('b', {}, s.name), el('strong', {}, s.headline), s.note && el('small', {}, s.note)))),
    shelf('Price drops on your saves', drops.map(i => card(i, { nope: false }))  , { make: x => x, sub: 'Cheaper than when you saved them' }),
    shelf('Back in your size', back, { make: i => card(i, { nope: false }) }),
    ...(ON.keepLooking ? wants.slice(0, 4).map(w => { const list = results(w.shop), fresh = list.filter(isNew).length; return shelf(w.name, list.slice(0, 12), { make: i => card(i, { nope: false }), sub: `You're looking for this. ${plural(list.length, 'match', 'matches')}${fresh ? `, ${fresh} new in` : ''}`, see: () => openShop(w.shop) }); }) : []),
    shelf(known ? 'Picked for you' : 'A good place to start', c.picks, { ...row(c.picks, true), see: () => go('feed') }),
    ON.quickPicks && el('div', { className: 'pad', style: 'padding-top:20px' }, el('button', { className: 'wide', onclick: () => go('swipe') }, el('div', {}, el('b', {}, 'Quick picks'), el('p', { className: 'soft' }, 'Love it or leave it, one at a time. Your picks get smarter.')), icon('next'))),
    ON.outfits && lookBlock(c.pool, t),
    shelf('New in', c.fresh, { ...row(c.fresh), see: () => openShop({ fresh: true, mine: !!me.sizes.length }) }),
    ON.markedDown && shelf('Just marked down', c.dropped, { ...row(c.dropped), sub: 'The price fell in the last week' }),
    ON.occasions && el('section', { className: 'shelf' }, el('header', {}, el('h2', {}, 'Dress for')), el('div', { className: 'tiles two' }, Object.entries(OCCASION).map(([k, name]) => { const i = c.pool.find(i => i.o?.includes(k) && i.c === (k === 'w' ? 'Blazers' : 'Dresses')) || c.pool.find(i => i.o?.includes(k)); return i && el('button', { className: 'tile', onclick: () => openShop({ occasion: k }) }, photo(i.g), el('span', {}, name)); }))),
    ON.shopperRatings && shelf('Loved by other shoppers', c.loved, { ...row(c.loved), sub: 'Rated 4.5 or higher on the store\'s own site' }),
    shelf('Little treats under $35', c.cheap, { ...row(c.cheap), see: () => openShop({ max: 35, sale: true }) }),
    shelf('Keep looking', recent, { make: i => card(i, { nope: false }) }),
  ];
}
function lookBlock(pool, t, start) {
  const box = el('section', { className: 'shelf look' });
  const draw = () => {
    const items = outfit(pool, t, { ...opts(), start, seed: today() + lookSeed + (start?.i || '') });
    if (items.length < 2) return box.replaceChildren();
    const keyOf = items.map(i => i.i).join('|'), has = () => looks.some(l => l.items.map(i => i.i).join('|') === keyOf);
    const total = items.reduce((a, i) => a + i.p, 0);
    const save = el('button', { className: 'link', onclick: () => { if (has()) looks = looks.filter(l => l.items.map(i => i.i).join('|') !== keyOf); else looks.unshift({ at: Date.now(), items }); keep('looks', looks); save.textContent = has() ? 'Saved' : 'Save look'; toast(has() ? 'Look saved. Find it under Saved.' : 'Look removed'); } }, has() ? 'Saved' : 'Save look');
    box.replaceChildren(el('header', {}, el('div', {}, el('h2', {}, start ? 'Wear it with' : 'Outfit idea'), el('p', { className: 'soft' }, `${money(+total.toFixed(2))} all together`)), save),
      el('div', { className: 'trio' }, items.map(i => card(i, { nope: false, small: true }))),
      el('div', { className: 'pad' }, el('button', { className: 'btn quiet', onclick: () => { lookSeed++; draw(); } }, icon('shuffle'), 'Try another')));
  };
  draw(); return box;
}
function feedView() {
  if (!data) return loadingView();
  const list = pick(suggestable(), taste(), opts(), 400);
  return [bar('Picked for you'), el('p', { className: 'pad soft' }, 'Save what you love and cross out what you don\'t. The order changes as it learns.'), ...grid(list, r => card(r.i, { why: reason(r.why) }))];
}

/* ---------- quick picks ---------- */
let deck = null;
function swipeView() {
  if (!data) return loadingView();
  const done = new Set(load('swiped', []));
  deck = pick(suggestable().filter(i => !done.has(i.i) && !saved[i.i]), taste(), { ...opts(), day: today() + 's' }, 60).map(r => r.i);
  const stage = el('div', { className: 'stage' });
  const next = verdict => {
    const i = deck.shift();
    if (!i) return;
    if (verdict === 'love') setSaved(i, true);
    if (verdict === 'no') { no[i.i] = { n: i.n, c: i.c, s: i.s, p: i.p, f: i.f, b: i.b }; keep('no', no); tasteNow = null; }
    done.add(i.i); keep('swiped', [...done].slice(-600)); draw();
  };
  const draw = () => {
    const i = deck[0];
    if (!i) return stage.replaceChildren(empty('That\'s everyone for now', 'Your picks just got smarter.', el('button', { className: 'btn', onclick: () => { go('feed'); } }, 'See your picks')));
    if (deck[1]) new Image().src = deck[1].g;
    const node = el('div', { className: 'swipe', 'data-id': i.i }, el('div', { className: 'photo' }, photo(i.g, { loading: 'eager', draggable: false }), i.d >= 10 && el('span', { className: 'off' }, `${i.d}% off`), el('b', { className: 'stamp love' }, 'Love'), el('b', { className: 'stamp nope' }, 'Nope')),
      el('div', { className: 'name' }, i.n), el('div', { className: 'price' }, money(i.p), ' ', i.r > i.p && el('s', {}, money(i.r)), el('span', { className: 'meta' }, ' ' + storeName(i.s))));
    let x0 = null, dx = 0;
    node.addEventListener('pointerdown', e => { x0 = e.clientX; dx = 0; node.setPointerCapture(e.pointerId); node.style.transition = 'none'; });
    node.addEventListener('pointermove', e => { if (x0 == null) return; dx = e.clientX - x0; node.style.transform = `translateX(${dx}px) rotate(${dx / 22}deg)`; node.dataset.lean = dx > 50 ? 'love' : dx < -50 ? 'nope' : ''; });
    const end = () => { if (x0 == null) return; x0 = null; if (Math.abs(dx) > 90) return next(dx > 0 ? 'love' : 'no'); node.style.transition = ''; node.style.transform = ''; node.dataset.lean = ''; };
    node.addEventListener('pointerup', end); node.addEventListener('pointercancel', () => { dx = 0; end(); });
    stage.replaceChildren(node, el('div', { className: 'verdicts' }, el('button', { className: 'round big', 'aria-label': 'Nope', onclick: () => next('no') }, icon('no')), el('button', { className: 'link', onclick: () => next('maybe') }, 'Skip'), el('button', { className: 'round big love', 'aria-label': 'Love', onclick: () => next('love') }, icon('heart'))));
  };
  draw();
  return [bar('Quick picks'), stage];
}

/* ---------- shop ---------- */
const COLOUR_WORDS = Object.keys(COLOUR).filter(c => c !== 'Multi');
function results(shop = globalShop()) {
  const match = shop.q.trim() ? searcher(shop.q) : null;
  let list = live().filter(i => i.w === shop.who && (!shop.stores.length || shop.stores.includes(i.s)) && (!shop.cat || i.c === shop.cat) && (!shop.colours.length || i.f?.some(c => shop.colours.includes(c))) && (!shop.mine || fits(i))
    && (!shop.max || i.p <= shop.max) && (!shop.occasion || i.o?.includes(shop.occasion)) && (!shop.sale || i.d >= 10) && (!shop.fresh || isNew(i)));
  if (match) list = list.filter(i => { let x = texts.get(i.i); if (!x) texts.set(i.i, x = indexText(i, storeName(i.s))); return match(x, i); });
  if (shop.sort === 'low') return list.sort((a, b) => a.p - b.p);
  if (shop.sort === 'high') return list.sort((a, b) => b.p - a.p);
  if (shop.sort === 'off') return list.sort((a, b) => b.d - a.d);
  if (shop.sort === 'loved') return list.sort((a, b) => (b.vc >= 10 ? b.v : 0) - (a.vc >= 10 ? a.v : 0) || (b.vc || 0) - (a.vc || 0));
  const best = pick(list, taste(), opts()).map(r => r.i);
  // Someone looking for black wants to see the ones pictured in black first.
  const want = shop.colours.length ? shop.colours : COLOUR_WORDS.filter(c => new RegExp(`\\b${c}\\b`, 'i').test(shop.q));
  return want.length ? [...best.filter(i => want.includes(i.f?.[0])), ...best.filter(i => !want.includes(i.f?.[0]))] : best;
}
const globalShop = () => shop;
const wantName = () => { const t = [shop.q.trim(), ...filtersOn().map(x => x[0])].filter(Boolean).join(', '); return (t[0] || '').toUpperCase() + t.slice(1, 60); };
const sameShop = (a, b) => Object.keys(EMPTY).every(k => k === 'sort' || JSON.stringify(a[k]) === JSON.stringify(b[k]));
const filtersOn = () => [
  shop.cat && [shop.cat, { cat: null }], ...shop.stores.map(s => [storeName(s), { stores: shop.stores.filter(x => x !== s) }]), ...shop.colours.map(c => [c, { colours: shop.colours.filter(x => x !== c) }]), shop.mine && ['My sizes', { mine: false }],
  shop.max && [`Under $${shop.max}`, { max: 0 }], shop.occasion && [OCCASION[shop.occasion], { occasion: null }], shop.sale && ['On sale', { sale: false }], shop.fresh && ['New in', { fresh: false }], shop.who === 'M' && ['Men', { who: 'W' }],
].filter(Boolean);
const setShop = patch => { shop = { ...shop, ...patch }; keep('shop', shop); };
function shopView() {
  if (!data) return loadingView();
  const body = el('div', {}), on = el('div', { className: 'chips' });
  const draw = () => {
    const active = filtersOn();
    on.replaceChildren(...active.map(([t, off]) => el('button', { className: 'chip on', 'aria-label': `Remove ${t}`, onclick: () => { setShop(off); draw(); } }, t, icon('no'))), ...(active.length > 1 ? [el('button', { className: 'link', onclick: () => { setShop({ ...EMPTY, q: shop.q }); draw(); } }, 'Clear')] : []));
    on.hidden = !active.length;
    if (!shop.q.trim() && !active.length) return body.replaceChildren(...browse());
    const list = results();
    body.replaceChildren(!list.length ? '' : el('div', { className: 'pad tools' }, el('span', { className: 'soft', role: 'status' }, plural(list.length, 'piece')), pickOne('Sort', shop.sort, [['match', 'Best for you'], ['low', 'Lowest price'], ['high', 'Highest price'], ['off', 'Biggest discount'], ['loved', 'Best rated']], v => { setShop({ sort: v }); draw(); })),
      keepButton(),
      ...(list.length ? grid(list) : [empty('No matches', shop.mine ? 'Nothing is listed in your sizes with these filters.' : 'Try fewer filters or a simpler word.', el('button', { className: 'link', onclick: () => { setShop({ ...EMPTY }); render(); } }, 'Start over'))]));
  };
  const keepButton = () => {
    if (!ON.keepLooking) return '';
    const mine = wants.find(w => sameShop(w.shop, shop));
    return el('div', { className: 'pad' }, el('button', { className: 'link', onclick: () => {
      if (mine) wants = wants.filter(w => w !== mine); else wants = [{ id: Date.now().toString(36), name: wantName(), shop: { ...shop, q: shop.q.trim() } }, ...wants].slice(0, 12);
      keep('wants', wants); toast(mine ? 'Stopped looking' : 'We\'ll keep looking. Matches show on For You.'); draw();
    } }, mine ? 'Stop looking for this' : 'Keep looking for this'));
  };
  const browse = () => {
    const all = live().filter(i => i.w === 'W' && !i.x), n = {}, pic = {};
    for (const i of all) { n[i.c] = (n[i.c] || 0) + 1; if (!pic[i.c] && i.g) pic[i.c] = i; }
    for (const r of pick(all.filter(i => i.g), taste(), opts(), 300).reverse()) pic[r.i.c] = r.i;
    const quick = [['New in', { fresh: true }], ['On sale', { sale: true }], ['Under $50', { max: 50 }], ['Best rated', { sort: 'loved', max: 500 }], me.sizes.length ? ['My sizes', { mine: true }] : null, ...(ON.occasions ? Object.entries(OCCASION).map(([k, v]) => [v, { occasion: k }]) : [])].filter(Boolean);
    return [el('div', { className: 'chips' }, quick.map(([t, p]) => chip(t, false, () => { setShop(p); draw(); }))),
      ON.keepLooking && wants.length ? el('div', { className: 'pad' }, el('h2', {}, 'You\'re looking for'), wants.map(w => el('button', { className: 'line as', onclick: () => { setShop({ ...EMPTY, ...w.shop }); render(); scrollTo(0, 0); } }, el('div', {}, el('b', {}, w.name), el('p', { className: 'soft' }, plural(results(w.shop).length, 'match', 'matches'))), icon('next')))) : '',
      el('div', { className: 'tiles' }, data.order.filter(c => n[c]).map(c => el('button', { className: 'tile', onclick: () => { setShop({ cat: c }); draw(); scrollTo(0, 0); } }, photo(pic[c]?.g), el('span', {}, c, el('small', {}, n[c].toLocaleString('en-CA')))))),
      ON.shopByColour ? el('div', { className: 'pad stack', style: 'padding-top:24px' }, el('h2', {}, 'By colour'), el('div', { className: 'wrap' }, Object.entries(COLOUR).map(([c, v]) => el('button', { className: 'swatch', 'aria-label': `Shop ${c}`, onclick: () => { setShop({ colours: [c] }); draw(); scrollTo(0, 0); } }, el('i', { style: `background:${v}` }), el('small', {}, c))))) : '',
      el('div', { className: 'pad', style: 'padding-top:24px' }, el('h2', {}, 'By store'), storeEntries().filter(([id]) => !me.hiddenStores.includes(id)).map(([id, s]) => el('button', { className: 'line as', onclick: () => { setShop({ stores: [id] }); draw(); scrollTo(0, 0); } }, el('div', {}, el('b', {}, s.name), el('p', { className: 'soft' }, s.about || s.scope)), icon('next'))))];
  };
  let wait;
  const box = el('div', { className: 'searchbar' }, el('label', { className: 'search' }, icon('search'), el('input', { type: 'search', placeholder: 'Search every store', 'aria-label': 'Search', value: shop.q, autocomplete: 'off', enterKeyHint: 'search', onkeydown: e => e.key === 'Enter' && e.target.blur(), oninput: e => { shop.q = e.target.value; clearTimeout(wait); wait = setTimeout(draw, 140); } })), el('button', { className: 'round', 'aria-label': 'Filters', onclick: () => filterSheet(draw) }, icon('tune')));
  draw();
  return [top('Shop'), el('div', { className: 'filters' }, box, on), body];
}
function filterSheet(done) {
  const d = el('dialog', { className: 'sheet', 'aria-label': 'Filters', onclose: () => { d.remove(); done(); }, onclick: e => { if (e.target === d) d.close(); } });
  const flip = (list, v) => (list.includes(v) ? list.filter(x => x !== v) : [...list, v]);
  const draw = () => {
    const at = d.querySelector('.scroll')?.scrollTop || 0, set = p => { setShop(p); draw(); };
    const group = (t, ...kids) => el('section', {}, el('h3', {}, t), el('div', { className: 'wrap' }, kids));
    const avail = new Set(live().filter(i => i.w === shop.who).flatMap(i => i.c));
    d.replaceChildren(el('div', { className: 'scroll' },
      group('Size', me.sizes.length ? chip(`Only my sizes (${me.sizes.join(', ')})`, shop.mine, () => set({ mine: !shop.mine })) : el('button', { className: 'chip', onclick: () => { d.close(); go('sizes'); } }, 'Add my sizes')),
      group('Type', data.order.filter(c => avail.has(c)).map(c => chip(c, shop.cat === c, () => set({ cat: shop.cat === c ? null : c })))),
      group('Colour', Object.entries(COLOUR).map(([c, v]) => el('button', { className: 'swatch', 'aria-label': c, 'aria-pressed': String(shop.colours.includes(c)), onclick: () => set({ colours: flip(shop.colours, c) }) }, el('i', { style: `background:${v}` }), el('small', {}, c)))),
      group('Price', [25, 50, 100, 150, 200].map(m => chip(`Under $${m}`, shop.max === m, () => set({ max: shop.max === m ? 0 : m })))),
      group('Store', storeEntries().map(([id, s]) => chip(s.name, shop.stores.includes(id), () => set({ stores: flip(shop.stores, id) })))),
      ON.occasions && group('For', Object.entries(OCCASION).map(([k, v]) => chip(v, shop.occasion === k, () => set({ occasion: shop.occasion === k ? null : k })))),
      group('Show', chip('On sale', shop.sale, () => set({ sale: !shop.sale })), chip('New in', shop.fresh, () => set({ fresh: !shop.fresh })), chip('Men\'s', shop.who === 'M', () => set({ who: shop.who === 'M' ? 'W' : 'M' })))),
    el('footer', {}, el('button', { className: 'link', onclick: () => set({ ...EMPTY, q: shop.q }) }, 'Clear'), el('button', { className: 'btn', onclick: () => d.close() }, `Show ${plural(results().length, 'piece')}`)));
    d.querySelector('.scroll').scrollTop = at;
  };
  draw(); document.body.append(d); d.showModal();
}

/* ---------- one item ---------- */
const sizesOld = id => { const s = data?.stores[id], d = s?.sizesAt && new Date(s.sizesAt); return d && Date.now() - d > 20 * 36e5 ? d.toLocaleDateString('en-CA', { month: 'long', day: 'numeric' }) : null; };
function itemView({ id }) {
  if (!data) return loadingView();
  const i = byId.get(id) || saved[id];
  if (!i) return [bar(''), empty('This one is gone', 'The store no longer lists it.')];
  const listed = byId.has(id);
  if (seen[0] !== id) { seen = [id, ...seen.filter(x => x !== id)].slice(0, 40); keep('seen', seen); }
  let colours = [{ name: '', price: i.p, regular: i.r, off: i.d, sizes: null, url: i.u, imgs: [i.g].filter(Boolean) }], at = 0;
  const body = el('div', { className: 'item' });
  const draw = () => {
    const c = colours[at], mine = c.sizes?.filter(s => sizesAt(i.s).includes(s)) || [];
    const lowest = i.l != null && c.price < i.l - 0.009;
    body.replaceChildren(
      el('div', { className: 'gallery', tabIndex: 0, 'aria-label': 'Photos' }, (c.imgs.length ? c.imgs : [i.g]).filter(Boolean).map((g, k) => el('div', { className: 'photo' }, photo(g.replace('w_400', 'w_800').replace('width=400', 'width=800'), k ? {} : { loading: 'eager' })))),
      el('div', { className: 'pad stack', style: 'padding-top:14px' },
        el('div', {}, el('p', { className: 'soft' }, [i.b, storeName(i.s)].filter(Boolean).join(' at ')), el('h1', { className: 'title' }, i.n)),
        el('div', { className: 'price large' }, money(c.price), c.regular > c.price && [' ', el('s', {}, money(c.regular)), ' ', el('span', { className: 'tag' }, `${c.off}% off`)]),
        i.e && el('p', { className: 'soft' }, i.e), lowest ? el('p', { className: 'good' }, 'The lowest price since Lookout started watching it') : null,
        i.y && !lowest ? el('p', { className: 'good' }, `Was ${money(i.y[0])} a few days ago`) : null, !listed ? el('p', { className: 'soft' }, 'The store no longer lists this one.') : null,
        i.v && i.vc >= 5 ? el('p', { className: 'soft' }, `Rated ${i.v} out of 5 by ${plural(i.vc, 'shopper')}`) : null,
        colours.length > 1 && el('div', {}, el('h3', {}, 'Colour ', el('span', {}, c.name)), el('div', { className: 'wrap thumbs' }, colours.map((x, k) => el('button', { className: 'thumb', 'aria-label': x.name || `Colour ${k + 1}`, 'aria-pressed': String(k === at), onclick: () => { at = k; draw(); } }, photo(x.imgs[0]))))),
        c.sizes ? el('div', {}, el('h3', {}, 'Sizes in stock ', sizesOld(i.s) ? el('span', {}, `as of ${sizesOld(i.s)}`) : null), c.sizes.length ? el('div', { className: 'wrap' }, c.sizes.map(s => el('span', { className: 'size' + (mine.includes(s) ? ' mine' : '') }, s))) : el('p', { className: 'soft' }, 'The store doesn\'t share this. Check its page.'),
          me.sizes.length && c.sizes.length ? el('p', { className: mine.length ? 'good' : 'soft', style: 'margin-top:8px' }, mine.length ? `Your size is in stock: ${mine.join(', ')}` : 'None of your saved sizes in this colour') : !me.sizes.length ? el('button', { className: 'link', onclick: () => go('sizes') }, 'Save my sizes') : null) : null,
        el('a', { className: 'btn', href: c.url, target: '_blank', rel: 'noopener noreferrer' }, `Shop at ${storeName(i.s)}`),
        el('div', { className: 'pair' }, el('button', { className: 'btn quiet', onclick: () => { if (ON.lists) return listSheet(i, draw); setSaved(i, !saved[i.i]); draw(); } }, icon('heart'), saved[i.i] ? 'Saved' : 'Save'),
          el('button', { className: 'btn quiet', onclick: async () => { const s = { title: i.n, text: `${i.n}, ${money(c.price)} at ${storeName(i.s)}`, url: c.url }; try { navigator.share ? await navigator.share(s) : (await navigator.clipboard.writeText(`${s.text} ${s.url}`), toast('Copied')); } catch {} } }, icon('share'), 'Share')),
        listed && el('button', { className: 'link', onclick: () => { dismiss(i); back(); } }, 'Not for me')));
  };
  draw();
  if (listed) details(i).then(d => { if (d.length && body.isConnected) { colours = d; draw(); } }).catch(() => {});
  const pool = data ? suggestable() : [];
  return [bar(''), body, ON.worn && listed ? wornBlock(i) : null, !ON.outfits || ['Shorts', 'Activewear', 'Sleepwear', 'Underwear & Socks', 'Swim'].includes(i.c) || i.w !== 'W' ? null : lookBlock(pool, taste(), i), shelf('More like this', similar(i, live().filter(x => !x.x || i.x)), { make: x => card(x, { nope: false }) })];
}
/* ---------- people wearing it ---------- */
// TikTok's own player, asked to leave its buttons and captions out. The creator's name stays: it is their video.
const PLAYER = 'https://www.tiktok.com';
const player = (v, more = '') => el('iframe', { src: `${PLAYER}/player/v1/${v.id}?controls=0&play_button=0&description=0&music_info=0&rel=0&loop=1${more}`, title: `Video by ${v.by}`, allow: 'autoplay; encrypted-media; fullscreen' });
// A video can be deleted, or TikTok can be unreachable. Then it leaves quietly instead of showing an empty box.
// Slow is not the same as gone: once the player has said anything at all, it stays.
// It is only shown once it is moving. A phone can refuse to start videos by itself (Low Power Mode does), and then `still` is called.
function watchPlayer(frame, gone, { wait = 20000, patience = 6000, on = () => {}, still = () => {} } = {}) {
  let heard = false, slow;
  const stop = () => { removeEventListener('message', hear); clearTimeout(timer); clearTimeout(slow); };
  const show = () => { clearTimeout(timer); clearTimeout(slow); frame.classList.add('ready'); };
  const hear = e => {
    if (e.origin !== PLAYER || e.source !== frame.contentWindow) return;
    heard = true;
    let m = e.data; if (typeof m === 'string') try { m = JSON.parse(m); } catch { return; }
    if (m?.type === 'onPlayerReady') { clearTimeout(timer); slow = setTimeout(still, patience); }
    if (m?.type === 'onStateChange' && m.value === 1) show();
    if (m?.type === 'onPlayerError' && (m.value?.errorCode ?? 0) < 3000) { stop(); gone(); } else if (m?.type) on(m.type, m.value);
  };
  const timer = setTimeout(() => { if (heard) still(); else { stop(); gone(); } }, wait);
  addEventListener('message', hear);
  return stop;
}
const tell = (frame, type) => frame?.contentWindow?.postMessage({ type, 'x-tiktok-player': true }, PLAYER);
function wornBlock(i) {
  const w = worn(i), find = el('a', { className: 'wide', href: searchFor(i, storeName(i.s)), target: '_blank', rel: 'noopener noreferrer' }, el('div', { className: 'grow' }, el('b', {}, 'Search TikTok'), el('p', { className: 'soft' }, i.n)), icon('search'));
  const alone = () => el('div', { className: 'pad', style: 'padding-top:24px' }, find);
  if (!w) return alone();
  const box = el('section', { className: 'shelf worn' }), row = el('div', { className: 'row' }), videos = [...w.videos];
  // Previews start as soon as the page opens, play silently, and rest while they are off screen.
  const start = t => {
    t.frame = player(t.v, '&autoplay=1&muted=1&force_muted=1');
    t.lastChild.before(t.frame);
    watchPlayer(t.frame, () => { if (!t.isConnected) return; view.unobserve(t); videos.splice(videos.indexOf(t.v), 1); t.remove(); if (!videos.length) box.replaceWith(alone()); },
      { // At rest TikTok's player puts a play button and other people's videos on top, so the photo covers it until it moves again.
        on: (type, value) => { if (type !== 'onStateChange') return; if (value === 1) t.classList.remove('still'); if (value === 2) t.frame.classList.remove('ready'); }, still: () => t.classList.add('still') });
  };
  const near = new IntersectionObserver(es => es.forEach(({ target: t, isIntersecting: seen }) => { if (seen) { near.unobserve(t); start(t); } }), { rootMargin: '3000px 60px' });
  const view = new IntersectionObserver(es => es.forEach(({ target: t, isIntersecting: seen }) => { if (!t.frame) return; tell(t.frame, 'mute'); tell(t.frame, seen ? 'play' : 'pause'); }));
  const open = v => { const tiles = [...row.children]; tiles.forEach(t => { view.unobserve(t); tell(t.frame, 'pause'); }); clipSheet(i, videos, videos.indexOf(v), () => tiles.forEach(t => t.isConnected && view.observe(t))); };
  for (const v of w.videos) {
    const tile = el('button', { className: 'clip', 'aria-label': `Play video by ${v.by}`, onclick: () => open(v) }, photo(i.g, { className: 'wait' }), el('span', { className: 'cover' }));
    tile.v = v; row.append(tile); near.observe(tile); view.observe(tile);
  }
  box.append(el('header', {}, el('div', {}, el('h2', {}, 'People wearing it'), w.line ? el('p', { className: 'soft' }, `${w.line}, so the cut may differ from this one`) : null)), row, el('div', { className: 'pad' }, find));
  return box;
}
function clipSheet(i, videos, at, closed) {
  let stop = () => {}, frame, loud = false; // phones only let a video start silent, so sound is one tap
  const d = el('dialog', { className: 'clips', 'aria-label': 'People wearing it', onclose: () => { stop(); d.remove(); closed?.(); } }), stage = el('div', { className: 'screen' });
  const step = by => { at = (at + by + videos.length) % videos.length; show(); };
  const show = () => {
    stop(); const v = videos[at]; let begun = false; frame = player(v, '&autoplay=1');
    stage.replaceChildren(frame); stop = watchPlayer(frame, () => stage.replaceChildren(el('div', { className: 'empty' }, el('p', {}, 'This video won\'t play right now.'), el('a', { className: 'link', href: `${PLAYER}/@${v.by}/video/${v.id}`, target: '_blank', rel: 'noopener noreferrer' }, 'Open it on TikTok'))), { on: (type, value) => { if (type === 'onStateChange' && value === 1 && !begun) { begun = true; if (loud) tell(frame, 'unMute'); } },
      // The phone wants a tap on the video itself, so only then does the player bring its own button.
      still: () => { if (begun) return; stop(); const plain = el('iframe', { src: frame.src.replace('controls=0&play_button=0&', '').replace('&autoplay=1', ''), title: frame.title, allow: frame.allow, className: 'ready' }); frame.replaceWith(plain); frame = plain; } });
  };
  const sound = el('button', { className: 'sound', 'aria-pressed': 'false', onclick: () => { loud = !loud; tell(frame, loud ? 'unMute' : 'mute'); tell(frame, 'play'); sound.setAttribute('aria-pressed', String(loud)); sound.textContent = loud ? 'Sound on' : 'Tap for sound'; } }, 'Tap for sound');
  d.append(el('header', {}, sound, el('button', { className: 'round', 'aria-label': 'Close', onclick: () => d.close() }, icon('no'))), stage,
    el('footer', {}, videos.length > 1 ? el('button', { className: 'round', 'aria-label': 'Previous video', onclick: () => step(-1) }, icon('back')) : null,
      el('div', { className: 'grow' }, el('b', {}, i.n), el('p', {}, `${money(i.p)} at ${storeName(i.s)}`)), heart(i), videos.length > 1 ? el('button', { className: 'round', 'aria-label': 'Next video', onclick: () => step(1) }, icon('next')) : null));
  document.body.append(d); d.showModal(); show();
}
function listSheet(i, done) {
  if (!saved[i.i]) setSaved(i, true);
  const d = el('dialog', { className: 'sheet', 'aria-label': 'Save to a list', onclose: () => { d.remove(); done?.(); }, onclick: e => { if (e.target === d) d.close(); } });
  const draw = () => {
    const name = el('input', { placeholder: 'New list, like Vacation', maxLength: 40, 'aria-label': 'New list name' });
    d.replaceChildren(el('div', { className: 'scroll' }, el('h2', {}, 'Saved'), el('p', { className: 'soft' }, 'Add it to a list too?'),
      lists.map(l => el('label', { className: 'line' }, l.name, el('input', { type: 'checkbox', checked: l.ids.includes(i.i), onchange: e => { l.ids = e.target.checked ? [...l.ids, i.i] : l.ids.filter(x => x !== i.i); keep('lists', lists); } }))),
      el('form', { className: 'inline', onsubmit: e => { e.preventDefault(); const n = name.value.trim(); if (!n) return; lists.push({ id: Date.now().toString(36), name: n, ids: [i.i] }); keep('lists', lists); draw(); } }, name, el('button', { className: 'btn small' }, 'Add'))),
    el('footer', {}, el('button', { className: 'link', onclick: () => { setSaved(i, false); d.close(); toast('Removed from Saved'); } }, 'Remove'), el('button', { className: 'btn', onclick: () => d.close() }, 'Done')));
  };
  draw(); document.body.append(d); d.showModal();
}

/* ---------- deals ---------- */
function setFilterQuiet(patch) { f = { ...f, ...patch }; keep('filters', f); }
const setFilter = patch => { setFilterQuiet(patch); render(); };
function matching({ ignoreCat = false } = {}) {
  const list = live().filter(i => i.q && (!f.store || i.s === f.store) && (ignoreCat || !f.cat || i.c === f.cat) && i.d >= f.min && (!f.who || i.w === f.who) && (f.clearance || !i.x) && (!f.mine || fits(i)));
  if (f.sort === 'low') return list.sort((a, b) => a.p - b.p);
  if (f.sort === 'off') return list.sort((a, b) => b.d - a.d);
  return pick(list, taste(), opts()).map(r => r.i);
}
function dealsView() {
  if (!data) return loadingView();
  if (f.store && !data.stores[f.store]) f.store = null;
  const all = matching({ ignoreCat: true }), cats = data.order.filter(c => all.some(i => i.c === c) || c === f.cat);
  const list = f.cat ? matching() : null, count = (list || all).length;
  const out = [
    top('Deals', 'Only sales that are actually worth it'),
    !alerts.on && el('div', { className: 'banner' }, el('span', {}, 'Get told when a real sale starts.'), el('button', { className: 'link', onclick: () => go('alerts') }, 'Turn on')),
    el('div', { className: 'stores' }, storeEntries().filter(([id]) => !me.hiddenStores.includes(id)).map(([id, s]) => el('button', { className: 'store', 'aria-pressed': String(f.store === id), onclick: () => setFilter({ store: f.store === id ? null : id }) },
      el('b', {}, s.name), el('strong', {}, s.headline || 'Nothing big on'), s.note && el('small', {}, s.note),
      el('small', { className: s.ok ? '' : 'late' }, s.ok || Date.now() - new Date(s.checkedAt) < 10 * 36e5 ? ago(s.checkedAt) : `Couldn't check today. Last ${ago(s.checkedAt)}`)))),
    el('div', { className: 'filters' },
      el('div', { className: 'chips', 'aria-label': 'Category' }, chip('All', !f.cat, () => setFilter({ cat: null })), cats.map(c => chip(c, f.cat === c, () => setFilter({ cat: f.cat === c ? null : c })))),
      el('div', { className: 'chips', 'aria-label': 'Discount and more' }, me.sizes.length ? chip('My sizes', f.mine, () => setFilter({ mine: !f.mine })) : null, [0, 30, 40, 50, 60, 70].map(m => chip(m ? `${m}%+` : 'Any % off', f.min === m, () => setFilter({ min: m }))),
        pickOne('Who', f.who || '', [['', 'Everyone'], ['W', 'Women'], ['M', 'Men']], v => setFilter({ who: v || null })),
        pickOne('Sort', f.sort, [['match', 'Best for you'], ['off', 'Biggest discount'], ['low', 'Lowest price']], v => setFilter({ sort: v })),
        chip('Include clearance', f.clearance, () => setFilter({ clearance: !f.clearance })))),
  ];
  if (!data.items.length) out.push(empty('Getting the first deals', 'The stores haven\'t been checked yet. Look again in a few minutes.'));
  else if (!count) out.push(empty('Nothing here right now', 'Only things that clear the bar show up.', el('button', { className: 'link', onclick: () => setFilter({ store: null, cat: null, min: 0, who: null, clearance: false, mine: false }) }, 'Clear filters')));
  else if (list) out.push(el('p', { className: 'pad soft', style: 'padding-top:14px' }, plural(count, 'style')), ...grid(list));
  else for (const c of cats) { const items = all.filter(i => i.c === c); out.push(shelf(c, items.slice(0, 12), { sub: plural(items.length, 'style'), see: () => { setFilter({ cat: c }); scrollTo(0, 0); } })); }
  return out;
}

/* ---------- saved ---------- */
let savedTab = 'all';
function budgetLine(list, total) {
  const box = el('input', { type: 'number', inputMode: 'decimal', min: 1, max: 100000, placeholder: 'Like 200', 'aria-label': 'Budget in dollars', value: list.budget || '' }), left = +(list.budget - total).toFixed(2);
  return el('div', { className: 'pad', style: 'padding-top:20px' }, el('div', { className: 'panel stack' }, el('h3', {}, 'Budget for this list'),
    list.budget ? [el('div', { className: 'meter', role: 'img', 'aria-label': `${Math.round(total / list.budget * 100)}% of the budget` }, el('i', { style: `width:${Math.min(100, total / list.budget * 100)}%` })), el('p', { className: left >= 0 ? 'good' : '' }, left >= 0 ? `${money(left)} left of ${money(list.budget)}, before tax and shipping` : `${money(-left)} over your ${money(list.budget)}, before tax and shipping`)] : null,
    el('form', { className: 'inline', onsubmit: e => { e.preventDefault(); list.budget = Math.max(0, +box.value || 0); keep('lists', lists); render(); } }, box, el('button', { className: 'btn small' }, 'Set'))));
}
function savedView() {
  const all = Object.values(saved).sort((a, b) => b.at - a.at), list = lists.find(l => l.id === savedTab), hidden = Object.keys(no).length;
  if (savedTab !== 'all' && savedTab !== 'looks' && !list) savedTab = 'all';
  const show = list ? all.filter(s => list.ids.includes(s.i)) : all, now = show.map(s => byId.get(s.i) || s), total = now.reduce((a, i) => a + i.p, 0);
  const drops = show.reduce((a, s) => { const l = byId.get(s.i); return a + (l && s.was > l.p ? s.was - l.p : 0); }, 0);
  const seg = el('div', { className: 'chips', style: 'padding-top:14px' }, chip('Everything', savedTab === 'all', () => { savedTab = 'all'; render(); }), ON.outfits && chip('Looks', savedTab === 'looks', () => { savedTab = 'looks'; render(); }), ON.lists && lists.map(l => chip(l.name, savedTab === l.id, () => { savedTab = l.id; render(); })));
  if (savedTab === 'looks') return [top('Saved'), seg, looks.length ? looks.map(l => el('section', { className: 'shelf look' }, el('header', {}, el('h2', {}, money(+l.items.reduce((a, i) => a + (byId.get(i.i)?.p ?? i.p), 0).toFixed(2))), el('button', { className: 'link', onclick: () => { looks = looks.filter(x => x !== l); keep('looks', looks); render(); } }, 'Remove')), el('div', { className: 'trio' }, l.items.map(i => card(byId.get(i.i) || i, { gone: data && !byId.has(i.i), small: true })))))
    : empty('No looks yet', 'Find an outfit idea on For You and tap Save look.')];
  return [
    top('Saved', show.length ? `${plural(show.length, 'thing')}, ${money(+total.toFixed(2))} in all` : null), all.length || lists.length || looks.length ? seg : null,
    drops > 0.5 ? el('div', { className: 'banner' }, el('span', {}, `Prices have dropped ${money(+drops.toFixed(2))} since you saved these.`)) : null,
    show.length ? el('div', { className: 'grid' }, show.map(s => (byId.has(s.i) || !data ? card(byId.get(s.i) || s, { nope: false, after: on => !on && render() }) : card(s, { gone: true, after: on => !on && render() }))))
      : empty(list ? 'This list is empty' : 'Nothing saved yet', 'Tap the heart on anything you like. We\'ll show you here if its price drops.'),
    list && ON.listBudget ? budgetLine(list, total) : null,
    list ? el('div', { className: 'pad pair', style: 'padding-top:20px' }, show.length ? el('button', { className: 'btn quiet', onclick: async () => { const text = `${list.name}\n${show.map(s => `${s.n}, ${money(byId.get(s.i)?.p ?? s.p)}\n${s.u}`).join('\n')}`; try { navigator.share ? await navigator.share({ title: list.name, text }) : (await navigator.clipboard.writeText(text), toast('Copied')); } catch {} } }, icon('share'), 'Share list') : null,
      el('button', { className: 'btn quiet', onclick: () => { const was = lists; lists = lists.filter(l => l !== list); savedTab = 'all'; keep('lists', lists); render(); toast('List deleted. Everything in it is still saved.', 'Undo', () => { lists = was; keep('lists', lists); render(); }); } }, 'Delete list')) : null,
    hidden && !list ? el('div', { className: 'pad', style: 'padding-top:20px' }, el('div', { className: 'panel line' }, el('span', {}, `${hidden} hidden with "not for me"`), el('button', { className: 'link', onclick: () => { no = {}; keep('no', no); tasteNow = null; render(); toast('They\'re back'); } }, 'Bring back'))) : null,
  ];
}

/* ---------- you ---------- */
const NEWS = [
  ['December 28', 'See it on real people', ['Popular pieces show videos of people wearing them', 'They start by themselves, and a tap opens one full screen with sound if you want it', 'Search TikTok for any piece from its page']],
  ['December 27, a little later', 'It keeps looking for you', ['Save any search and its matches show on For You', 'Set a different size for one store', 'Saved things say when your size sells out or comes back', 'Give a list a budget', 'Shop by colour']],
  ['December 27', 'Lookout is a whole shopping app now', ['For You learns what you like', 'Shop every store in one place, with search, colours and your sizes', 'Outfit ideas and quick picks', 'Lists, and a note when something you saved gets cheaper', 'A place to say what you love and what you\'d change']],
];
function youView() {
  const row = (title, sub, to) => el('button', { className: 'line as', onclick: () => go(to) }, el('div', {}, el('b', {}, title), sub && el('p', { className: 'soft' }, sub)), icon('next'));
  const t = taste(), likes = Object.entries(t).filter(([k, v]) => v > 1 && 'cfb'.includes(k[0])).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k]) => k.slice(2));
  return [
    top('You'),
    likes.length ? el('div', { className: 'pad', style: 'padding-top:14px' }, el('div', { className: 'panel stack' }, el('p', { className: 'soft' }, 'Your style so far'), el('div', { className: 'wrap' }, likes.map(x => el('span', { className: 'size' }, x))))) : null,
    el('div', { className: 'pad', style: 'padding-top:10px' },
      row('My sizes', me.sizes.length ? me.sizes.join(', ') + (ON.storeSizes && Object.values(me.fit).some(x => x.length) ? ', and some by store' : '') : 'So you only see what fits', 'sizes'), ON.quiz && row('Style quiz', me.quiz ? 'Take it again any time' : 'One minute, better picks', 'quiz'),
      row('Alerts', alerts.on ? 'On' : 'Off', 'alerts'), row('Stores', 'Pick your stores and ask for more', 'stores'), ON.yourSay && row('Your say', 'What you love, what you\'d change, what you wish it had', 'say'), row('What\'s new', NEWS[0][1], 'news')),
    el('p', { className: 'pad soft', style: 'padding-top:20px' }, alerts.on && alerts.drops ? 'Your sizes and style stay on this phone. To tell you about price drops, the list of things you saved is kept with your alerts sign-up. You can turn that off under Alerts.' : 'Your sizes, saves and style stay on this phone. Nobody else can see them.'),
    ON.worn ? el('p', { className: 'pad soft', style: 'padding-top:8px' }, 'Videos on a piece\'s page come from TikTok, so TikTok can tell they were opened.') : null,
    el('div', { className: 'pad', style: 'padding-top:8px' }, el('button', { className: 'link', onclick: () => { const before = { me, seen, no, swiped: load('swiped', []) }; seen = []; no = {}; keep('seen', seen); keep('no', no); keep('swiped', []); keepMe({ colours: [], budget: 0, loved: [], quiz: false }); render(); toast('Style forgotten. Your saves are still here.', 'Undo', () => { ({ seen, no } = before); keep('seen', seen); keep('no', no); keep('swiped', before.swiped); keepMe(before.me); render(); }); } }, 'Forget my style')),
  ];
}
function newsView() { return [bar('What\'s new'), NEWS.map(([d, t, l]) => el('div', { className: 'pad stack', style: 'padding-top:14px' }, el('p', { className: 'soft' }, d), el('h2', {}, t), el('ul', { className: 'plain' }, l.map(x => el('li', {}, x))))), ON.yourSay && el('div', { className: 'pad', style: 'padding-top:20px' }, el('button', { className: 'btn quiet', onclick: () => go('say') }, 'Tell us what\'s next'))].flat(); }
const sizeGroups = (draw, have = me.sizes, set = sizes => keepMe({ sizes })) => [['Tops, dresses and coats', SIZES.letters], ['Pants and dresses by number', SIZES.numbers], ['Jeans by waist', SIZES.waists]].map(([t, list]) => el('section', {}, el('h3', {}, t), el('div', { className: 'wrap' }, list.map(s => {
  // 24 is both a dress size and a waist. Stores print both the same way, so they are one choice.
  return el('button', { className: 'chip', 'aria-pressed': String(have.includes(s)), onclick: () => { set(have.includes(s) ? have.filter(x => x !== s) : [...have, s]); draw(); } }, s);
}))));
function sizesView() {
  const box = el('div', { className: 'pad stack groups' });
  let store = null;
  const perStore = () => (!ON.storeSizes || !data || !me.sizes.length ? [] : [el('section', {}, el('h2', {}, 'Different at one store?'), el('p', { className: 'soft', style: 'margin:4px 0 10px' }, 'If a store runs big or small, set your size there.'),
    el('div', { className: 'wrap' }, storeEntries().map(([id, s]) => chip(me.fit[id]?.length ? `${s.name}: ${me.fit[id].join(', ')}` : s.name, store === id, () => { store = store === id ? null : id; draw(); })))),
    ...(store ? [el('div', { className: 'panel stack groups', 'aria-label': `Sizes at ${storeName(store)}` }, sizeGroups(draw, me.fit[store] || [], v => keepMe({ fit: { ...me.fit, [store]: v } })))] : [])]);
  const draw = () => box.replaceChildren(...sizeGroups(draw), ...perStore(), el('button', { className: 'btn', onclick: () => { toast(me.sizes.length ? 'Sizes saved' : 'No sizes set'); back(); } }, 'Done'));
  draw();
  return [bar('My sizes'), el('p', { className: 'pad soft', style: 'padding-bottom:14px' }, 'Pick as many as you like, including the in-between ones. Fill in both letters and numbers, because stores mix them.'), box];
}

/* ---------- quiz ---------- */
function quizView() {
  if (!data) return loadingView();
  let step = 0, round = 0; const loved = new Map();
  const box = el('div', {});
  const pool = suggestableAny();
  const draw = () => {
    const next = (label, fn) => el('div', { className: 'sticky' }, el('button', { className: 'btn', onclick: () => { fn?.(); step++; draw(); scrollTo(0, 0); } }, label));
    const steps = [
      () => {
        // One of each kind of garment, so the answers say something.
        const cats = data.order.filter(c => !['Underwear & Socks', 'Sleepwear', 'Swim'].includes(c)), show = [];
        for (let k = 0; show.length < 18 && k < 60; k++) { const c = cats[k % cats.length], from = pick(pool.filter(i => i.c === c), {}, { day: 'quiz' + round }, 40).map(r => r.i); const i = from[Math.floor(k / cats.length) * 7 + round]; if (i && !show.includes(i)) show.push(i); }
        return [el('div', { className: 'pad' }, el('h1', { className: 'title' }, 'Tap what you\'d wear'), el('p', { className: 'soft' }, 'Go with your gut. Five or more works best.')),
          el('div', { className: 'mosaic' }, show.map(i => el('button', { className: 'photo', 'aria-label': i.n, 'aria-pressed': String(loved.has(i.i)), onclick: e => { loved.has(i.i) ? loved.delete(i.i) : loved.set(i.i, i); e.currentTarget.setAttribute('aria-pressed', String(loved.has(i.i))); $('.sticky .btn', box).textContent = label(); } }, photo(i.g), icon('heart')))),
          el('div', { className: 'pad', style: 'padding-top:10px' }, el('button', { className: 'link', onclick: () => { round++; draw(); } }, 'Show me different things')), next(label(), () => { if (loved.size) keepMe({ loved: [...loved.values()].map(({ i, n, c, s, p, f, b }) => ({ i, n, c, s, p, f, b })) }); })];
      },
      () => [el('div', { className: 'pad' }, el('h1', { className: 'title' }, 'What sizes do you wear?'), el('p', { className: 'soft' }, 'Pick a few if you\'re in between.')), el('div', { className: 'pad stack groups', style: 'padding-top:14px' }, sizeGroups(draw)), next(me.sizes.length ? 'Next' : 'Skip')],
      () => [el('div', { className: 'pad' }, el('h1', { className: 'title' }, 'Colours you reach for')), el('div', { className: 'pad wrap', style: 'padding-top:14px' }, Object.entries(COLOUR).filter(([c]) => c !== 'Multi').map(([c, v]) => el('button', { className: 'swatch', 'aria-label': c, 'aria-pressed': String(me.colours.includes(c)), onclick: () => { keepMe({ colours: me.colours.includes(c) ? me.colours.filter(x => x !== c) : [...me.colours, c] }); draw(); } }, el('i', { style: `background:${v}` }), el('small', {}, c)))), next(me.colours.length ? 'Next' : 'Skip')],
      () => [el('div', { className: 'pad' }, el('h1', { className: 'title' }, 'A comfortable price for one piece'), el('p', { className: 'soft' }, 'Pricier things still show up, just lower down.')), el('div', { className: 'pad wrap', style: 'padding-top:14px' }, [[30, 'About $30'], [60, 'About $60'], [100, 'About $100'], [180, 'About $180'], [0, 'Doesn\'t matter']].map(([v, t]) => chip(t, me.budget === v, () => { keepMe({ budget: v }); draw(); }))), next('See my picks', () => keepMe({ quiz: true }))],
    ];
    if (step >= steps.length) return go('feed', {}, true);
    box.replaceChildren(el('div', { className: 'dots', 'aria-label': `Step ${step + 1} of ${steps.length}` }, steps.map((_, k) => el('i', { className: k <= step ? 'on' : '' }))), ...steps[step]());
  };
  const label = () => (loved.size ? `Next (${loved.size} picked)` : 'Skip');
  draw();
  return [bar('Style quiz'), box];
}
const suggestableAny = () => data.items.filter(i => i.w === 'W' && !i.x && i.g && !me.hiddenStores.includes(i.s));

/* ---------- backend ---------- */
async function call(body) {
  if (!config.api) throw new Error('offline');
  const r = await fetch(config.api, { method: 'POST', body: JSON.stringify(body) }); // plain text body: no preflight
  const j = await r.json();
  if (!j.ok) throw Object.assign(new Error(j.error || 'failed'), { answered: true });
  return j;
}

/* ---------- stores ---------- */
const WANTED = ['Garage', 'Dynamite', 'Zara', 'H&M', 'Lululemon', 'Simons', 'Urban Outfitters', 'Uniqlo', 'Roots', 'Sephora', 'Winners', 'Reitmans', 'RW&CO.', 'Abercrombie & Fitch', 'American Eagle', 'Hollister', 'Free People', 'Banana Republic', 'Levi\'s', 'SHEIN'];
let draft = { store: '', want: '' };
async function flushRequests() {
  for (const r of sentReqs.filter(r => !r.sent && !r.refused)) try { await call({ action: 'request', store: r.store, want: r.want }); r.sent = true; } catch (e) { if (e.answered) r.refused = true; }
  keep('requests', sentReqs);
  for (const n of notes.filter(n => !n.sent && !n.refused)) try { await call({ action: 'feedback', kind: n.kind, text: n.text }); n.sent = true; } catch (e) { if (e.answered) n.refused = true; }
  keep('notes', notes);
}
const status = r => (r.sent ? 'Sent' : r.refused ? 'Couldn\'t be sent' : 'Waiting to send');
function storesView() {
  const ask = async (store, want) => { const r = { store, want, at: Date.now(), sent: false }; sentReqs.unshift(r); await flushRequests(); render(); toast(r.sent ? 'Request sent' : r.refused ? 'That didn\'t go through. Try again later.' : 'Saved. It will send itself when you\'re back online.'); };
  const form = el('form', { className: 'panel stack', onsubmit: async e => {
    e.preventDefault();
    const store = draft.store.trim(), want = draft.want.trim();
    if (!store || !want) return toast('Fill in both boxes first');
    const b = $('.btn', form); b.disabled = true; b.textContent = 'Sending'; draft = { store: '', want: '' };
    await ask(store, want);
  } },
  el('label', { className: 'field' }, 'Store', el('input', { name: 'store', maxLength: 80, autocomplete: 'off', placeholder: 'Any store you like', value: draft.store, oninput: e => { draft.store = e.target.value; } })),
  el('label', { className: 'field' }, 'What should it watch for?', el('textarea', { name: 'want', rows: 3, maxLength: 500, placeholder: 'Anything 30% off, or new dresses', value: draft.want, oninput: e => { draft.want = e.target.value; } })),
  el('button', { className: 'btn' }, 'Send request'));
  const have = storeEntries().map(([, s]) => s.name), asked = s => sentReqs.some(r => r.store === s);
  return [
    bar('Stores'),
    el('div', { className: 'pad' }, el('h2', {}, 'In the app'), storeEntries().map(([id, s]) => { const on = !me.hiddenStores.includes(id); return el('div', { className: 'line' }, el('button', { className: 'grow', onclick: () => { openShop({ stores: [id] }); } }, el('b', {}, s.name), el('p', { className: 'soft' }, [s.about, s.count ? plural(s.count, 'piece') : null].filter(Boolean).join('. '))), el('button', { className: 'switch', role: 'switch', 'aria-checked': String(on), 'aria-label': `Show ${s.name}`, onclick: () => { keepMe({ hiddenStores: on ? [...me.hiddenStores, id] : me.hiddenStores.filter(x => x !== id) }); shelfCache = null; render(); } })); })),
    ON.storeVotes && el('div', { className: 'pad stack', style: 'padding-top:26px' }, el('h2', {}, 'Which should we add next?'), el('p', { className: 'soft' }, 'One tap sends your vote.'), el('div', { className: 'wrap' }, WANTED.filter(s => !have.includes(s)).map(s => chip(asked(s) ? `${s}, asked` : s, asked(s), () => !asked(s) && ask(s, 'One-tap vote: add this store'))))),
    el('div', { className: 'pad stack', style: 'padding-top:26px' }, el('h2', {}, 'Ask for another store'), form, sentReqs.length ? el('div', {}, sentReqs.slice(0, 10).map(r => el('div', { className: 'line' }, el('div', {}, el('b', {}, r.store), el('p', { className: 'soft' }, r.want)), el('span', { className: 'soft' }, status(r))))) : null),
  ];
}

/* ---------- your say ---------- */
const SAY = { love: ['Love it', 'What\'s working for you?'], change: ['Not for me', 'What bugs you, or what would you change?'], wish: ['I wish', 'What do you wish this app had?'] };
const IDEAS = ['Shoes', 'Bags', 'Beauty and skincare', 'Jewellery', 'Home stuff', 'Try-on photos', 'Swap or resale finds', 'More outfit ideas', 'Birthday and gift ideas', 'Tell me when my size is back'];
let say = { kind: 'love', text: '' };
function sayView() {
  const send = async (kind, text) => { const n = { kind, text, at: Date.now(), sent: false }; notes.unshift(n); await flushRequests(); render(); toast(n.sent ? 'Thank you. It\'s been passed on.' : n.refused ? 'That didn\'t go through. Try again later.' : 'Saved. It will send itself when you\'re back online.'); };
  const said = t => notes.some(n => n.text === t);
  const area = el('textarea', { name: 'say', rows: 4, maxLength: 1000, placeholder: SAY[say.kind][1], 'aria-label': SAY[say.kind][1], value: say.text, oninput: e => { say.text = e.target.value; } });
  return [
    bar('Your say'),
    el('div', { className: 'pad stack' }, el('p', { className: 'soft' }, 'This app gets built around you. Say anything, as often as you like.'),
      el('div', { className: 'wrap' }, Object.entries(SAY).map(([k, [t]]) => chip(t, say.kind === k, () => { say.kind = k; render(); }))),
      el('form', { className: 'panel stack', onsubmit: async e => { e.preventDefault(); const t = say.text.trim(); if (!t) return toast('Write a few words first'); const { kind } = say; $('.btn', e.target).disabled = true; say.text = ''; await send(kind, t); } }, area, el('button', { className: 'btn' }, 'Send'))),
    el('div', { className: 'pad stack', style: 'padding-top:26px' }, el('h2', {}, 'Would you use these?'), el('p', { className: 'soft' }, 'Tap the ones you want.'), el('div', { className: 'wrap' }, IDEAS.map(t => chip(t, said(t), () => !said(t) && send('wish', t))))),
    notes.length ? el('div', { className: 'pad', style: 'padding-top:26px' }, el('h2', {}, 'What you\'ve said'), notes.slice(0, 20).map(n => el('div', { className: 'line' }, el('div', {}, el('b', {}, SAY[n.kind]?.[0]), el('p', { className: 'soft' }, n.text)), el('span', { className: 'soft' }, status(n))))) : null,
  ];
}

/* ---------- alerts ---------- */
const mirror = async () => { try { await (await caches.open('lookout-prefs')).put('prefs', new Response(JSON.stringify({ on: alerts.on, muted: alerts.muted }))); } catch {} };
const keepAlerts = async patch => { alerts = { ...alerts, ...patch }; keep('alerts', alerts); await mirror(); };
const key = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
let busy = false;

async function register(replaces) {
  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.getSubscription() || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key(config.vapidPublicKey) });
  await call({ action: 'subscribe', subscription: sub.toJSON(), muted: alerts.muted, freq: alerts.freq, watch: watching(), replaces: replaces && replaces !== sub.endpoint ? replaces : undefined });
  await keepAlerts({ on: true, endpoint: sub.endpoint, synced: Date.now(), pending: null });
}
async function turnOn() {
  busy = true; render();
  try {
    const answer = await Notification.requestPermission(); // iOS only honours this inside a tap
    if (answer !== 'granted') toast('Notifications are blocked for this app');
    else {
      await register(alerts.endpoint); toast('Alerts are on. A test alert will follow, usually within a day.');
      // Shown by the phone itself. Only the test alert from the sender proves delivery.
      (await navigator.serviceWorker.ready).showNotification('Alerts are on', { body: 'Sale alerts will show up like this one.', icon: 'icons/icon-192.png', tag: 'on' }).catch(() => {});
    }
  } catch { toast('That didn\'t work. Check your connection and try again.'); }
  busy = false; render();
}
// Off takes effect on this phone first, before any server hears about it.
async function turnOff() {
  const endpoint = alerts.endpoint;
  await keepAlerts({ on: false, endpoint: null, pending: endpoint ? { action: 'unsubscribe', endpoint } : null });
  render();
  try { const reg = await navigator.serviceWorker.getRegistration(); await (await reg?.pushManager.getSubscription())?.unsubscribe(); } catch {}
  toast('Alerts are off');
  await flushAlerts();
}
const watching = () => (alerts.drops ? Object.values(saved).sort((a, b) => b.at - a.at).slice(0, 80).map(s => s.i) : []);
async function syncWatch() { if (alerts.on) { await keepAlerts({ pending: prefsCall() }); await flushAlerts(); } }
const prefsCall = () => ({ action: 'prefs', endpoint: alerts.endpoint, muted: alerts.muted, freq: alerts.freq, watch: watching() });
async function savePrefs(patch) {
  await keepAlerts({ ...patch }); render();
  if (alerts.on) { await keepAlerts({ pending: prefsCall() }); await flushAlerts(); }
}
async function flushAlerts() {
  const p = alerts.pending; if (!p) return;
  try { await call(p); } catch (e) { if (!e.answered) return; }
  if (alerts.pending === p) await keepAlerts({ pending: null });
}
// Phones quietly drop subscriptions. Check on every launch and put it back if so.
async function checkSubscription() {
  if (!alerts.on || !pushReady() || !config.api || Notification.permission !== 'granted') return;
  try {
    const reg = await navigator.serviceWorker.ready, sub = await reg.pushManager.getSubscription();
    if (!sub || sub.endpoint !== alerts.endpoint || Date.now() - alerts.synced > 7 * 864e5) await register(alerts.endpoint);
  } catch {}
}

function installSteps() {
  return el('div', { className: 'panel stack' }, el('h2', {}, 'Put Lookout on your Home Screen'), el('p', { className: 'soft' }, 'Alerts only work from the Home Screen. It takes about 20 seconds.'),
    el('ol', { className: 'steps' },
      el('li', {}, el('span', {}, 'Open this page in Safari, if it isn\'t already.')),
      el('li', {}, el('span', {}, 'Tap Share ', el('i', { html: ICON.share }), '. If you don\'t see it, tap the three dots first.')),
      el('li', {}, el('span', {}, 'Scroll down and tap Add to Home Screen ', el('i', { html: ICON.plus }), '. If it shows "Open as Web App", leave that on.')),
      el('li', {}, el('span', {}, 'Tap Add. Then close Safari and open Lookout from its new icon.'))));
}
function alertsBlock() {
  if (isIOS && iosVersion() && iosVersion() < 16.04) return el('div', { className: 'panel stack' }, el('h2', {}, 'This iPhone needs an update'), el('p', {}, 'Alerts need iOS 16.4 or newer. Go to Settings, then General, then Software Update. Everything else here works without it.'));
  if (isIOS && !installed()) return installSteps();
  if (!pushReady()) return el('div', { className: 'panel' }, 'This browser can\'t receive alerts. Everything else here works.');
  if (!config.api || !config.vapidPublicKey) return el('div', { className: 'panel' }, 'Alerts aren\'t switched on yet. Everything else works.');
  if (Notification.permission === 'denied') return el('div', { className: 'panel stack' }, el('h2', {}, 'Alerts are blocked'), el('p', {}, 'Open the iPhone\'s Settings, then Notifications, then Lookout, and allow them. Then come back here.'));
  return el('div', { className: 'panel stack' },
    el('h2', {}, alerts.on ? 'Alerts are on' : 'Alerts are off'),
    el('p', { className: 'soft' }, alerts.on ? 'You\'ll hear when a sale starts or gets deeper. Never twice for the same one.' : 'You\'ll only hear when a sale clears the bar. Never twice for the same one.'),
    el('button', { className: alerts.on ? 'btn quiet' : 'btn', disabled: busy, onclick: alerts.on ? turnOff : turnOn }, busy ? 'One moment' : alerts.on ? 'Turn off all alerts' : 'Turn on alerts'));
}
function alertsView() {
  const live = alerts.on && pushReady() && Notification.permission === 'granted';
  return [
    bar('Alerts'),
    el('div', { className: 'pad stack' }, alertsBlock(),
      live && el('div', {}, el('h2', { style: 'padding-top:12px' }, 'Which stores'), storeEntries().filter(([, s]) => !s.browse).map(([id, s]) => {
        const on = !alerts.muted.includes(id);
        return el('div', { className: 'line' }, el('div', {}, s.name, el('p', { className: 'soft' }, `${s.scope}, ${s.threshold}% off or more${s.mode === 'breadth' ? '. Wide sales only, not clearance' : ''}`)), el('button', { className: 'switch', role: 'switch', 'aria-checked': String(on), 'aria-label': `${s.name} alerts`, onclick: () => savePrefs({ muted: on ? [...alerts.muted, id] : alerts.muted.filter(x => x !== id) }) }));
      })),
      live && el('div', { className: 'line' }, el('div', {}, 'Things I saved', el('p', { className: 'soft' }, 'Tell me when one gets cheaper')), el('button', { className: 'switch', role: 'switch', 'aria-checked': String(alerts.drops), 'aria-label': 'Price drops on things I saved', onclick: () => savePrefs({ drops: !alerts.drops }) })),
      live && el('div', {}, el('h2', { style: 'padding-top:12px' }, 'How often'), [['every', 'Every new or deeper sale'], ['weekly', 'At most once a week']].map(([v, t]) => el('label', { className: 'line' }, t, el('input', { type: 'radio', name: 'freq', value: v, checked: alerts.freq === v, onchange: () => savePrefs({ freq: v }) }))))),
  ];
}

/* ---------- shell ---------- */
const views = { home: homeView, shop: shopView, deals: dealsView, saved: savedView, you: youView, feed: feedView, swipe: swipeView, item: itemView, quiz: quizView, sizes: sizesView, stores: storesView, say: sayView, news: newsView, alerts: alertsView };
const PARENT = { feed: 'home', swipe: 'home', quiz: 'home', sizes: 'you', stores: 'you', say: 'you', news: 'you', alerts: 'you' }, TABS = ['home', 'shop', 'deals', 'saved', 'you'];
let page = { v: 'home', p: {}, tab: 'home', depth: 0 };
function render() {
  watcher?.disconnect();
  const rows = [...main.querySelectorAll('.chips, .stores, .row')].map(c => c.scrollLeft);
  main.replaceChildren(...views[page.v](page.p).flat().filter(Boolean));
  const now = [...main.querySelectorAll('.chips, .stores, .row')]; if (now.length === rows.length) now.forEach((c, i) => { c.scrollLeft = rows[i] || 0; });
  for (const b of document.querySelectorAll('#tabs button')) b.dataset.tab === page.tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current');
}
const hashOf = s => '#' + s.v + (s.p?.id ? '=' + encodeURIComponent(s.p.id) : '');
function show(y = 0) { document.querySelectorAll('dialog').forEach(d => d.close()); main.replaceChildren(); render(); scrollTo(0, y); }
function go(v, p = {}, replace) {
  if (page.v === v && page.p.id === p.id && !replace) { scrollTo({ top: 0, behavior: 'smooth' }); return; }
  history.replaceState({ ...page, y: scrollY }, '');
  page = { v, p, tab: PARENT[v] || (TABS.includes(v) ? v : page.tab), depth: page.depth + (replace ? 0 : 1) };
  history[replace ? 'replaceState' : 'pushState'](page, '', hashOf(page)); show();
}
function back() { if (page.depth > 0) history.back(); else go(page.tab === page.v ? 'home' : page.tab, {}, true); }
history.scrollRestoration = 'manual';
addEventListener('popstate', e => { if (!e.state?.v) return; page = e.state; show(page.y || 0); });
$('#tabs').addEventListener('click', e => { const b = e.target.closest('button'); if (b) go(b.dataset.tab); });

function openFrom(where) {
  if (!where) return;
  if (alerts.on && alerts.endpoint && where === 'hello') call({ action: 'confirm', endpoint: alerts.endpoint }).catch(() => {});
  if (where === 'saved') return go('saved');
  if (where.startsWith('item:')) return go('item', { id: where.slice(5) });
  if (data?.stores[where]) setFilterQuiet({ store: where, cat: null, min: 0, who: null, mine: false });
  go('deals', {}, page.v === 'deals');
}
addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - loadedAt > 18e5) { refresh(); flushRequests(); flushAlerts(); checkSubscription(); } });

(async () => {
  // A phone that already used the first version keeps its saves.
  for (const s of Object.values(saved)) s.was ??= s.p;
  const m = /^#(\w+)(?:=(.+))?$/.exec(location.hash);
  if (m && views[m[1]]) page = { v: m[1], p: m[2] ? { id: decodeURIComponent(m[2]) } : {}, tab: PARENT[m[1]] || (TABS.includes(m[1]) ? m[1] : 'home'), depth: 0 };
  const where = new URLSearchParams(location.search).get('open');
  history.replaceState(page, '', './' + hashOf(page));
  render();
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
    navigator.serviceWorker.addEventListener('message', async e => { await refresh(); openFrom(e.data?.open); });
  }
  try { config = await (await fetch('config.json')).json(); } catch {}
  await refresh(true);
  if (where) openFrom(where);
  await mirror(); await flushAlerts(); await flushRequests(); await checkSubscription();
})();
