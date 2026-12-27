// Command line wrapper around run.mjs: reads and writes the files.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { run } from './run.mjs';

const read = async (p, d) => { try { return JSON.parse(await readFile(p, 'utf8')); } catch (e) { if (e.code === 'ENOENT') return d; throw e; } };
const write = async (p, o) => { await mkdir(dirname(p), { recursive: true }); await writeFile(p, JSON.stringify(o) + '\n'); };

const root = resolve(process.env.LOOKOUT_ROOT || '.');
const f = { config: `${root}/config/watches.json`, data: `${root}/site/data/deals.json`, state: `${root}/state/state.json`, runs: `${root}/state/runs.json` };
const out = await run({ config: await read(f.config), previous: await read(f.data, null), state: await read(f.state, { stores: {}, outbox: [] }) });
await write(f.data, out.data);
await write(f.state, out.state);
const runs = await read(f.runs, []);
await write(f.runs, [...runs, out.metrics].slice(-120));
// Efficiency is checked every day, not once: say so if a run needs clearly more than usual.
const usual = k => { const v = runs.filter(r => r.ok).slice(-14).map(r => r[k]).sort((a, b) => a - b); return v[v.length >> 1]; };
if (runs.length >= 5) for (const [k, slack] of [['requests', 5], ['seconds', 30]]) if (out.metrics[k] > usual(k) * 1.5 + slack) console.error(`::warning::This run took ${out.metrics[k]} ${k}, usually ${usual(k)}`);
console.log(JSON.stringify({ metrics: out.metrics, log: out.log, outbox: out.state.outbox }, null, 2));
for (const x of out.failures) console.error(`::warning::${x}`);
if (out.failures.length === Object.keys(out.data.stores).length) process.exitCode = 1;
