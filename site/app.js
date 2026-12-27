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
  n.append(...kids.flat().filter(k => k != null && k !== false));
  return n;
};
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const keep = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
const ICON = {
  heart: '<svg viewBox="0 0 24 24"><path d="M12 20S4 15 4 9.3A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 8 2.3C20 15 12 20 12 20Z"/></svg>',
  no: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg>',
  share: '<svg viewBox="0 0 24 24"><path d="M12 15V3m0 0L8 7m4-4 4 4M7 11H5v10h14V11h-2"/></svg>',
  plus: '<svg viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8v8M8 12h8"/></svg>',
};
const money = n => '$' + n.toFixed(2);
const WHO = { W: 'Women', M: 'Men' };

let data = null, config = {}, loadError = false;
let tab = 'deals';
let f = { store: null, cat: null, min: 0, who: null, sort: 'match', clearance: false, ...load('filters', {}) };
let saved = load('saved', {}), no = load('no', {}), sentReqs = load('requests', []);
let alerts = { on: false, muted: [], freq: 'every', endpoint: null, synced: 0, pending: null, ...load('alerts', {}) };

/* ---------- device ---------- */
const ua = navigator.userAgent;
const isIOS = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
const installed = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
const iosVersion = () => { const m = ua.match(/OS (\d+)[_.](\d+)/); return m ? +m[1] + +m[2] / 100 : null; };
const pushReady = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

/* ---------- toast ---------- */
let toastTimer;
function toast(text, action, fn) {
  const t = $('#toast');
  t.replaceChildren(el('span', {}, text), action ? el('button', { onclick: () => { t.replaceChildren(); fn(); } }, action) : '');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.replaceChildren(), 5000);
}

/* ---------- deals ---------- */
const taste = () => {
  const s = {};
  for (const i of Object.values(saved)) s[i.c] = (s[i.c] || 0) + 4;
  for (const i of Object.values(no)) s[i.c] = (s[i.c] || 0) - 3;
  return s;
};
function matching({ ignoreCat = false } = {}) {
  let list = data.items.filter(i => !no[i.i] && (!f.store || i.s === f.store) && (ignoreCat || !f.cat || i.c === f.cat) && i.d >= f.min && (!f.who || i.w === f.who) && (f.clearance || !i.x));
  if (f.sort === 'low') list.sort((a, b) => a.p - b.p);
  else if (f.sort === 'off') list.sort((a, b) => b.d - a.d);
  else { const t = taste(), score = i => i.d + Math.max(-15, Math.min(15, t[i.c] || 0)); list.sort((a, b) => score(b) - score(a)); }
  return list;
}
function setFilter(patch) { f = { ...f, ...patch }; keep('filters', f); render(); }

function card(i, gone) {
  const isSaved = () => !!saved[i.i];
  const heart = el('button', { className: 'act save', 'aria-label': `Save ${i.n}`, 'aria-pressed': String(isSaved()), onclick: () => {
    if (isSaved()) delete saved[i.i]; else saved[i.i] = { ...i, at: Date.now() };
    keep('saved', saved); heart.setAttribute('aria-pressed', String(isSaved()));
    if (tab === 'saved') render(); else toast(isSaved() ? 'Saved' : 'Removed from Saved');
  } }, el('i', { html: ICON.heart }));
  const nope = tab === 'deals' && el('button', { className: 'act no', 'aria-label': `Not for me: ${i.n}`, onclick: () => {
    no[i.i] = { c: i.c, n: i.n }; keep('no', no); node.remove();
    toast('Hidden. You\'ll see less like it.', 'Undo', () => { delete no[i.i]; keep('no', no); render(); });
  } }, el('i', { html: ICON.no }));
  const img = i.g && el('img', { src: i.g, alt: '', loading: 'lazy', decoding: 'async', referrerPolicy: 'no-referrer', onerror: e => e.target.remove() });
  const store = data?.stores[i.s]?.name || '';
  const node = el('article', { className: 'card', 'data-id': i.i },
    el('a', { href: i.u, target: '_blank', rel: 'noopener noreferrer' },
      el('div', { className: 'photo' }, el('span', {}, i.c), img, el('span', { className: 'off' }, `${i.d}% off`)),
      el('div', { className: 'name' }, i.n),
      el('div', { className: 'price' }, money(i.p), ' ', el('s', {}, money(i.r))),
      i.e && el('div', { className: 'meta' }, i.e),
      el('div', { className: 'meta' }, gone ? 'Not in today\'s deals' : [store, i.w === 'M' ? 'Men' : null, i.x ? 'Clearance' : null, i.k > 1 ? `${i.k} colours` : null].filter(Boolean).join(' · '))),
    nope, heart);
  return node;
}

let watcher;
function grid(list) {
  const g = el('div', { className: 'grid' }), end = el('div', { style: 'height:1px' });
  let at = 0;
  const more = () => { g.append(...list.slice(at, at += 24).map(i => card(i))); if (at >= list.length) watcher.disconnect(); };
  watcher = new IntersectionObserver(es => es.some(e => e.isIntersecting) && more(), { rootMargin: '900px' });
  more(); watcher.observe(end);
  return [g, end];
}

function ago(iso) {
  if (!iso) return 'not checked yet';
  const h = (Date.now() - new Date(iso)) / 36e5;
  return h < 1.5 ? 'checked just now' : h < 24 ? `checked ${Math.round(h)} hours ago` : h < 48 ? 'checked yesterday' : `checked ${Math.round(h / 24)} days ago`;
}
const storeEntries = () => Object.entries(data.stores);

function dealsView() {
  if (!data) return [el('div', { className: 'empty' }, el('h1', {}, loadError ? 'Can\'t load right now' : 'Loading'), loadError && el('p', { className: 'soft' }, 'Check your connection and try again.'), loadError && el('button', { className: 'btn', onclick: () => refresh(true) }, 'Try again'))];
  if (f.store && !data.stores[f.store]) f.store = null;
  const all = matching({ ignoreCat: true });
  const cats = data.order.filter(c => all.some(i => i.c === c) || c === f.cat);
  const mins = [...new Set([0, 30, 40, 50, 60, 70])];
  const chip = (label, on, go) => el('button', { className: 'chip', 'aria-pressed': String(!!on), onclick: go }, label);
  const pick = (label, value, opts, go) => el('select', { className: 'chip', 'aria-label': label, onchange: e => go(e.target.value) }, opts.map(([v, t]) => el('option', { value: v, selected: v === value }, t)));
  const list = f.cat ? matching() : null;
  const count = (list || all).length;
  const out = [
    el('div', { className: 'pad' }, el('h1', {}, 'Deals')),
    !alerts.on && el('div', { className: 'banner' }, el('span', {}, 'Get told when a real sale starts.'), el('button', { className: 'link', onclick: () => go('settings') }, 'Turn on')),
    el('div', { className: 'stores' }, storeEntries().map(([id, s]) => el('button', { className: 'store', 'aria-pressed': String(f.store === id), onclick: () => setFilter({ store: f.store === id ? null : id }) },
      el('b', {}, s.name), el('strong', {}, s.headline || 'Nothing big on'), s.note && el('small', {}, s.note),
      el('small', { className: s.ok ? '' : 'late' }, s.ok ? ago(s.checkedAt) : `Couldn't check today. Last ${ago(s.checkedAt)}`)))),
    el('div', { className: 'filters' },
      el('div', { className: 'chips', 'aria-label': 'Category' }, chip('All', !f.cat, () => setFilter({ cat: null })), cats.map(c => chip(c, f.cat === c, () => setFilter({ cat: f.cat === c ? null : c })))),
      el('div', { className: 'chips', 'aria-label': 'Discount and more' }, mins.map(m => chip(m ? `${m}%+` : 'Any % off', f.min === m, () => setFilter({ min: m }))),
        pick('Who', f.who || '', [['', 'Everyone'], ['W', 'Women'], ['M', 'Men']], v => setFilter({ who: v || null })),
        pick('Sort', f.sort, [['match', 'Best for you'], ['off', 'Biggest discount'], ['low', 'Lowest price']], v => setFilter({ sort: v })),
        chip('Include clearance', f.clearance, () => setFilter({ clearance: !f.clearance })))),
  ];
  if (!Object.keys(data.stores).length) out.push(el('div', { className: 'empty' }, el('h2', {}, 'Getting the first deals'), el('p', { className: 'soft' }, 'The stores haven\'t been checked yet. Look again in a few minutes.')));
  else if (!count) out.push(el('div', { className: 'empty' }, el('h2', {}, 'Nothing here right now'), el('p', { className: 'soft' }, 'Only things that clear the bar show up.'), el('button', { className: 'link', onclick: () => setFilter({ store: null, cat: null, min: 0, who: null, clearance: false }) }, 'Clear filters')));
  else if (list) out.push(el('p', { className: 'pad soft', style: 'padding-top:14px' }, `${count.toLocaleString('en-CA')} styles`), ...grid(list));
  else for (const c of cats) {
    const items = all.filter(i => i.c === c);
    if (!items.length) continue;
    const see = () => { setFilter({ cat: c }); scrollTo(0, 0); };
    out.push(el('section', { className: 'shelf' }, el('header', {}, el('h2', {}, c), el('button', { className: 'link', onclick: see, 'aria-label': `See all ${items.length} ${c}` }, `See all ${items.length}`)),
      el('div', { className: 'row' }, items.slice(0, 12).map(i => card(i)))));
  }
  return out;
}

/* ---------- saved ---------- */
function savedView() {
  const list = Object.values(saved).sort((a, b) => b.at - a.at), live = new Map((data?.items || []).map(i => [i.i, i]));
  const hidden = Object.keys(no).length;
  return [
    el('div', { className: 'pad' }, el('h1', {}, 'Saved')),
    list.length ? el('div', { className: 'grid' }, list.map(i => (live.has(i.i) ? card(live.get(i.i)) : card(i, !!data))))
      : el('div', { className: 'empty' }, el('h2', {}, 'Nothing saved yet'), el('p', { className: 'soft' }, 'Tap the heart on anything you like. It stays here even after the sale moves on.')),
    hidden ? el('div', { className: 'pad', style: 'padding-top:16px' }, el('div', { className: 'panel line' }, el('span', {}, `${hidden} hidden with "not for me"`), el('button', { className: 'link', onclick: () => { no = {}; keep('no', no); render(); toast('They\'re back in Deals'); } }, 'Bring back'))) : null,
  ];
}

/* ---------- backend ---------- */
async function call(body) {
  if (!config.api) throw new Error('offline');
  const r = await fetch(config.api, { method: 'POST', body: JSON.stringify(body) }); // plain text body: no preflight
  const j = await r.json();
  if (!j.ok) throw Object.assign(new Error(j.error || 'failed'), { answered: true });
  return j;
}

/* ---------- stores ---------- */
let draft = { store: '', want: '' };
async function flushRequests() {
  for (const r of sentReqs.filter(r => !r.sent)) try { await call({ action: 'request', store: r.store, want: r.want }); r.sent = true; } catch (e) { if (e.answered) r.refused = true; }
  keep('requests', sentReqs);
}
function storesView() {
  const form = el('form', { className: 'panel stack', onsubmit: async e => {
    e.preventDefault();
    const r = { store: draft.store.trim(), want: draft.want.trim(), at: Date.now(), sent: false };
    if (!r.store || !r.want) return toast('Fill in both boxes first');
    const b = $('.btn', form); b.disabled = true; b.textContent = 'Sending';
    sentReqs.unshift(r); draft = { store: '', want: '' };
    await flushRequests(); render();
    toast(r.sent ? 'Request sent' : 'Saved. It will send itself when you\'re back online.');
  } },
  el('label', { className: 'field' }, 'Store', el('input', { name: 'store', maxLength: 80, autocomplete: 'off', placeholder: 'Lego', value: draft.store, oninput: e => { draft.store = e.target.value; } })),
  el('label', { className: 'field' }, 'What should it watch for?', el('textarea', { name: 'want', rows: 3, maxLength: 500, placeholder: 'A new flower set, or anything 30% off', value: draft.want, oninput: e => { draft.want = e.target.value; } })),
  el('button', { className: 'btn' }, 'Send request'));
  return [
    el('div', { className: 'pad' }, el('h1', {}, 'Stores')),
    el('div', { className: 'pad', style: 'padding-top:14px' }, storeEntriesSafe().map(([id, s]) => el('div', { className: 'line' }, el('div', {}, el('b', {}, s.name), el('p', { className: 'soft' }, `${s.scope}, ${s.threshold}% off or more${s.mode === 'breadth' ? '. Alerts only for wide sales, not clearance' : ''}`)), el('button', { className: 'link', onclick: () => { f = { ...f, store: id, cat: null }; keep('filters', f); go('deals'); } }, 'See deals')))),
    el('div', { className: 'pad stack', style: 'padding-top:20px' }, el('h2', {}, 'Ask for another store'), form,
      sentReqs.length ? el('div', {}, sentReqs.slice(0, 10).map(r => el('div', { className: 'line' }, el('div', {}, el('b', {}, r.store), el('p', { className: 'soft' }, r.want)), el('span', { className: 'soft' }, r.sent ? 'Sent' : 'Waiting to send')))) : null),
  ];
}
const storeEntriesSafe = () => (data ? storeEntries() : []);

/* ---------- alerts ---------- */
const mirror = async () => { try { await (await caches.open('lookout-prefs')).put('prefs', new Response(JSON.stringify({ on: alerts.on, muted: alerts.muted }))); } catch {} };
const keepAlerts = async patch => { alerts = { ...alerts, ...patch }; keep('alerts', alerts); await mirror(); };
const key = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
let busy = false;

async function register(replaces) {
  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.getSubscription() || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key(config.vapidPublicKey) });
  await call({ action: 'subscribe', subscription: sub.toJSON(), muted: alerts.muted, freq: alerts.freq, replaces: replaces && replaces !== sub.endpoint ? replaces : undefined });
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
async function savePrefs(patch) {
  await keepAlerts({ ...patch }); render();
  if (alerts.on) { await keepAlerts({ pending: { action: 'prefs', endpoint: alerts.endpoint, muted: alerts.muted, freq: alerts.freq } }); await flushAlerts(); }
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
function settingsView() {
  const live = alerts.on && pushReady() && Notification.permission === 'granted';
  return [
    el('div', { className: 'pad' }, el('h1', {}, 'Alerts')),
    el('div', { className: 'pad stack', style: 'padding-top:14px' }, alertsBlock(),
      live && el('div', {}, el('h2', { style: 'padding-top:12px' }, 'Which stores'), storeEntriesSafe().map(([id, s]) => {
        const on = !alerts.muted.includes(id);
        return el('div', { className: 'line' }, el('span', {}, s.name), el('button', { className: 'switch', role: 'switch', 'aria-checked': String(on), 'aria-label': `${s.name} alerts`, onclick: () => savePrefs({ muted: on ? [...alerts.muted, id] : alerts.muted.filter(x => x !== id) }) }));
      })),
      live && el('div', {}, el('h2', { style: 'padding-top:12px' }, 'How often'), [['every', 'Every new or deeper sale'], ['weekly', 'At most once a week']].map(([v, t]) => el('label', { className: 'line' }, t, el('input', { type: 'radio', name: 'freq', value: v, checked: alerts.freq === v, onchange: () => savePrefs({ freq: v }) }))))),
  ];
}

/* ---------- shell ---------- */
const views = { deals: dealsView, stores: storesView, saved: savedView, settings: settingsView };
const places = {};
function render() {
  watcher?.disconnect();
  const rows = [...main.querySelectorAll('.chips')].map(c => c.scrollLeft);
  main.replaceChildren(...views[tab]().filter(Boolean));
  main.querySelectorAll('.chips').forEach((c, i) => { c.scrollLeft = rows[i] || 0; });
  for (const b of document.querySelectorAll('#tabs button')) b.dataset.tab === tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current');
}
function go(t) { places[tab] = scrollY; const same = tab === t; tab = t; render(); scrollTo(0, same ? 0 : places[t] || 0); }
$('#tabs').addEventListener('click', e => { const b = e.target.closest('button'); if (b) go(b.dataset.tab); });

function openFrom(where) {
  if (!where) return;
  if (alerts.on && alerts.endpoint && where === 'hello') call({ action: 'confirm', endpoint: alerts.endpoint }).catch(() => {});
  if (data?.stores[where]) f = { ...f, store: where, cat: null, min: 0, who: null };
  go('deals');
}
let loadedAt = 0;
async function refresh(loud) {
  try {
    const r = await fetch('data/deals.json'); if (!r.ok) throw 0;
    const next = await r.json(); loadedAt = Date.now(); loadError = false;
    if (data && next.builtAt === data.builtAt && !loud) return;
    data = next;
  } catch { loadError = !data; }
  render();
}
addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - loadedAt > 18e5) { refresh(); flushRequests(); flushAlerts(); checkSubscription(); } });

(async () => {
  render();
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
    navigator.serviceWorker.addEventListener('message', async e => { await refresh(); openFrom(e.data?.open); });
  }
  try { config = await (await fetch('config.json')).json(); } catch {}
  await refresh(true);
  const where = new URLSearchParams(location.search).get('open');
  if (where) { history.replaceState(null, '', './'); openFrom(where); }
  await mirror(); await flushAlerts(); await flushRequests(); await checkSubscription();
})();
