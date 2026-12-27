/**
 * Free backend: one Google Sheet, one web app. Stores push subscriptions, store requests and feedback.
 * Run setup() once. It creates the Sheet. The secret comes from Secret.gs, a one-line file
 * (var SHARED_SECRET = '...') that lives only in the private script project, never in the repository.
 */
var SUBS = ['endpoint', 'p256dh', 'auth', 'muted', 'freq', 'createdAt', 'updatedAt', 'welcomedAt', 'confirmedAt', 'lastSentAt', 'sent', 'watching'];
var SAYS = ['at', 'kind', 'what they said'];
var REQS = ['at', 'store', 'watch for', 'status'];
var MAX_SUBS = 20, MAX_REQS = 300;

function setup() {
  var props = PropertiesService.getScriptProperties();
  if (!props.getProperty('SHEET_ID')) {
    var ss = SpreadsheetApp.create('Lookout: store requests and phones');
    ss.getSheets()[0].setName('requests').appendRow(REQS);
    ss.insertSheet('phones').appendRow(SUBS);
    props.setProperty('SHEET_ID', ss.getId());
  }
  Logger.log('Sheet: https://docs.google.com/spreadsheets/d/' + props.getProperty('SHEET_ID'));
  Logger.log('All done. You can close this tab.');
}

function doGet() { return reply({ ok: true, service: 'lookout' }); }

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    var raw = e && e.postData && e.postData.contents || '';
    if (raw.length > 60000) throw new Error('too large');
    var body = JSON.parse(raw);
    var open = { subscribe: subscribe, prefs: prefs, unsubscribe: unsubscribe, confirm: confirm, request: request, feedback: feedback };
    var closed = { list: list, sent: sent };
    var fn = open.hasOwnProperty(body.action) && open[body.action];
    if (!fn && closed.hasOwnProperty(body.action)) {
      var secret = typeof SHARED_SECRET === 'string' && SHARED_SECRET.length >= 32 ? SHARED_SECRET : null;
      if (!secret || body.secret !== secret) throw new Error('not allowed');
      fn = closed[body.action];
    }
    if (!fn) throw new Error('unknown action');
    lock.waitLock(20000);
    var out = fn(body) || {};
    out.ok = true;
    return reply(out);
  } catch (err) {
    return reply({ ok: false, error: String(err && err.message || err) });
  } finally { try { lock.releaseLock(); } catch (ignored) {} }
}

function reply(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function sheet(name) { return SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty('SHEET_ID')).getSheetByName(name); }
function now() { return new Date().toISOString(); }
// Text typed by a visitor must never run as a spreadsheet formula.
function text(v, max) { var s = String(v == null ? '' : v).replace(/[\u0000-\u001f]+/g, ' ').trim().slice(0, max); return /^[=+\-@']/.test(s) ? "'" + s : s; }
function stamp(v) { return v instanceof Date ? v.toISOString() : String(v || ''); }

function rows() {
  var sh = sheet('phones'), last = sh.getLastRow();
  if (last < 2) return [];
  return sh.getRange(2, 1, last - 1, SUBS.length).getValues().map(function (r, i) {
    var o = { row: i + 2 };
    SUBS.forEach(function (k, j) { o[k] = r[j]; });
    return o;
  });
}
function save(o) { sheet('phones').getRange(o.row, 1, 1, SUBS.length).setValues([SUBS.map(function (k) { return o[k] == null ? '' : o[k]; })]); }
function find(endpoint) { return rows().filter(function (r) { return r.endpoint === endpoint; })[0]; }

function cleanPrefs(b, o) {
  if (b.muted) o.muted = JSON.stringify(b.muted.filter(function (x) { return /^[a-z0-9-]{1,30}$/.test(x); }).slice(0, 30));
  if (b.watch) o.watching = JSON.stringify(b.watch.filter(function (x) { return /^[a-z0-9-]{1,30}:[A-Za-z0-9-]{1,40}(:c)?$/.test(x); }).slice(0, 80));
  if (b.freq) o.freq = b.freq === 'weekly' ? 'weekly' : 'every';
}
function subscribe(b) {
  var s = b.subscription || {}, k = s.keys || {};
  if (!/^https:\/\/([a-z0-9-]+\.)*(push\.apple\.com|fcm\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com)\//.test(s.endpoint || '')) throw new Error('bad subscription');
  if (!/^[\w-]{80,100}=*$/.test(k.p256dh || '') || !/^[\w-]{20,30}=*$/.test(k.auth || '') || s.endpoint.length > 1000) throw new Error('bad subscription');
  if (b.replaces && b.replaces !== s.endpoint) unsubscribe({ endpoint: b.replaces });
  var o = find(s.endpoint), isNew = !o;
  if (isNew) {
    if (rows().length >= MAX_SUBS) throw new Error('full');
    sheet('phones').appendRow([s.endpoint]);
    o = { row: sheet('phones').getLastRow(), endpoint: s.endpoint, createdAt: now(), muted: '[]', freq: 'every', sent: '[]' };
  }
  o.p256dh = "'" + k.p256dh; o.auth = "'" + k.auth; o.updatedAt = now();
  cleanPrefs(b, o); save(o);
}
function prefs(b) { var o = find(b.endpoint); if (!o) throw new Error('unknown phone'); cleanPrefs(b, o); o.p256dh = "'" + o.p256dh; o.auth = "'" + o.auth; o.updatedAt = now(); save(o); }
function unsubscribe(b) { var o = find(b.endpoint); if (o) sheet('phones').deleteRow(o.row); }
function confirm(b) { var o = find(b.endpoint); if (!o) throw new Error('unknown phone'); o.confirmedAt = now(); o.p256dh = "'" + o.p256dh; o.auth = "'" + o.auth; save(o); }
function request(b) {
  var store = text(b.store, 80), want = text(b.want, 500);
  if (!store || !want) throw new Error('store and request are both needed');
  var sh = sheet('requests');
  if (sh.getLastRow() > MAX_REQS) throw new Error('full');
  sh.appendRow([now(), store, want, 'new']);
}
function feedback(b) {
  var kind = ['love', 'change', 'wish'].indexOf(b.kind) < 0 ? 'other' : b.kind, said = text(b.text, 1000);
  if (!said) throw new Error('nothing was written');
  var book = SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty('SHEET_ID')), sh = book.getSheetByName('your say');
  if (!sh) { sh = book.insertSheet('your say'); sh.appendRow(SAYS); }
  if (sh.getLastRow() > 1000) throw new Error('full');
  sh.appendRow([now(), kind, said]);
}
function list() {
  return { subs: rows().map(function (r) {
    return { endpoint: r.endpoint, p256dh: r.p256dh, auth: r.auth, muted: JSON.parse(r.muted || '[]'), freq: r.freq || 'every',
      welcomedAt: stamp(r.welcomedAt), confirmedAt: stamp(r.confirmedAt), lastSentAt: stamp(r.lastSentAt), sent: JSON.parse(r.sent || '[]'), watching: JSON.parse(r.watching || '[]') };
  }) };
}
function sent(b) {
  (b.delivered || []).forEach(function (d) {
    var o = find(d.endpoint); if (!o) return;
    if (d.id === 'hello') o.welcomedAt = now();
    else { o.lastSentAt = now(); o.sent = JSON.stringify(JSON.parse(o.sent || '[]').concat(d.id).slice(-20)); }
    o.p256dh = "'" + o.p256dh; o.auth = "'" + o.auth; save(o);
  });
  (b.gone || []).forEach(function (endpoint) { unsubscribe({ endpoint: endpoint }); });
}
