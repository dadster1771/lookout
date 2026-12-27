// Runs the real backend/Code.gs against an in-memory stand-in for Google's services.
import http from 'node:http';
import vm from 'node:vm';
import crypto from 'node:crypto';
import { readFileSync } from 'node:fs';

export async function startBackend() {
  const props = {}, sheets = {};
  const cell = v => (typeof v === 'string' && v.startsWith("'") ? v.slice(1) : v);
  const make = () => {
    const s = { rows: [], name: '' };
    Object.assign(s, {
      setName(n) { delete sheets[s.name]; s.name = n; sheets[n] = s; return s; }, appendRow(r) { s.raw = r; s.rows.push(s.name === 'requests' ? r : r.map(cell)); return s; }, getLastRow: () => s.rows.length, deleteRow(n) { s.rows.splice(n - 1, 1); },
      getRange: (r, c, nr, nc) => ({ getValues: () => s.rows.slice(r - 1, r - 1 + nr).map(x => Array.from({ length: nc }, (_, i) => x[i] ?? '')), setValues: v => { s.rows[r - 1] = v[0].map(cell); } }),
    });
    return s;
  };
  const book = { getId: () => 'id', getSheets: () => [sheets.first], insertSheet: n => make().setName(n), getSheetByName: n => sheets[n] };
  sheets.first = make();
  const secret = crypto.randomBytes(32).toString('hex');
  const ctx = vm.createContext({
    SHARED_SECRET: secret,
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] ?? null, setProperty: (k, v) => { props[k] = v; } }) }, SpreadsheetApp: { create: () => book, openById: () => book },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) }, Utilities: { getUuid: () => crypto.randomUUID() }, Logger: { log() {} },
    ContentService: { MimeType: { JSON: 'application/json' }, createTextOutput: t => ({ t, setMimeType() { return this; } }) },
  });
  vm.runInContext(readFileSync(new URL('../backend/Code.gs', import.meta.url), 'utf8'), ctx);
  ctx.setup();
  const server = http.createServer((req, res) => {
    let b = ''; req.on('data', d => { b += d; }); req.on('end', () => { const out = ctx.doPost({ postData: { contents: b } }).t; res.writeHead(200, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }); res.end(out); });
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  return { url: `http://127.0.0.1:${server.address().port}/`, secret, sheets, close: () => server.close(), server };
}
