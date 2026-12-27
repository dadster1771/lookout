// Command line wrapper around run.mjs: reads the last published catalogue, writes the next one.
import { readFile, writeFile, mkdir, rm } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { run, CHUNKS, chunkOf } from './run.mjs';

const read = async (p, d) => { try { return JSON.parse(await readFile(p, 'utf8')); } catch (e) { if (e.code === 'ENOENT') return d; throw e; } };
const write = async (p, o) => { await mkdir(dirname(p), { recursive: true }); await writeFile(p, JSON.stringify(o) + '\n'); };

// The catalogue is published but not kept in the repository, so yesterday's is read back from the app itself.
export async function published(site, fetchImpl = fetch) {
  if (!site) return null;
  const get = async p => {
    for (let k = 0; ; k++) try {
      const r = await fetchImpl(`${site}data/${p}?at=${Date.now()}`, { signal: AbortSignal.timeout(30000) });
      if (r.status === 404) return null;
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return await r.json();
    } catch (e) { if (k === 2) throw e; await new Promise(r => setTimeout(r, 1500)); }
  };
  const index = await get('index.json'); if (!index) return null;
  const items = [], more = {};
  for (const id of Object.keys(index.stores)) {
    items.push(...(await get(`${id}.json`) || []));
    for (const c of await Promise.all(Array.from({ length: CHUNKS }, (_, n) => get(`more/${id}-${n}.json`)))) Object.assign(more, c || {});
  }
  return { ...index, items, more };
}
export function files(data) {
  const { items, more, ...index } = data, out = { 'index.json': index };
  for (const id of Object.keys(index.stores)) {
    out[`${id}.json`] = items.filter(i => i.s === id);
    const parts = Array.from({ length: CHUNKS }, () => ({}));
    for (const [k, v] of Object.entries(more)) if (k.startsWith(id + ':')) parts[chunkOf(k)][k] = v;
    parts.forEach((p, n) => { out[`more/${id}-${n}.json`] = p; });
  }
  return out;
}

if (import.meta.url === (await import('node:url')).pathToFileURL(process.argv[1] || '').href) {
  const root = resolve(process.env.LOOKOUT_ROOT || '.');
  const f = { config: `${root}/config/watches.json`, data: `${root}/site/data`, state: `${root}/state/state.json`, runs: `${root}/state/runs.json` };
  let previous = null;
  try { previous = await published(process.env.SITE_URL); } catch (e) { console.error(`::warning::Yesterday's catalogue could not be read back: ${e.message}`); }
  const out = await run({ full: process.env.FULL === 'true', config: await read(f.config), previous, state: await read(f.state, { stores: {}, outbox: [] }) });
  await rm(f.data, { recursive: true, force: true });
  for (const [name, body] of Object.entries(files(out.data))) await write(`${f.data}/${name}`, body);
  await write(f.state, out.state);
  const runs = await read(f.runs, []);
  if (out.metrics.requests) await write(f.runs, [...runs, out.metrics].slice(-120)); // a publish that asked nobody is not a check
  // Efficiency is checked every day, not once: say so if a run needs clearly more than usual.
  const usual = k => { const v = runs.filter(r => r.ok).slice(-14).map(r => r[k]).sort((a, b) => a - b); return v[v.length >> 1]; };
  if (runs.length >= 5) for (const [k, slack] of [['requests', 5], ['seconds', 30]]) if (out.metrics[k] > usual(k) * 1.5 + slack) console.error(`::warning::This run took ${out.metrics[k]} ${k}, usually ${usual(k)}`);
  console.log(JSON.stringify({ metrics: out.metrics, log: out.log, outbox: out.state.outbox }, null, 2));
  for (const x of out.failures) console.error(`::warning::${x}`);
  if (out.failures.length === Object.keys(out.data.stores).length) process.exitCode = 1;
}
