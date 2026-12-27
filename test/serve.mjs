// Static server for the app. `state.down` simulates a dead connection.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', webmanifest: 'application/manifest+json', png: 'image/png' };
export async function serve(root, overrides = {}) {
  const state = { down: false, overrides };
  const server = http.createServer(async (req, res) => {
    if (state.down) return req.socket.destroy();
    let p = new URL(req.url, 'http://x').pathname; if (p.endsWith('/')) p += 'index.html';
    try { const body = state.overrides[p] ?? await readFile(root + p); res.writeHead(200, { 'Content-Type': TYPES[p.split('.').pop()] || 'text/plain' }); res.end(body); } catch { res.writeHead(404).end(); }
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  return { url: `http://localhost:${server.address().port}/`, state, close: () => { server.closeAllConnections(); server.close(); } };
}
