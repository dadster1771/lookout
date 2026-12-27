// One small fetch wrapper: counts requests, times out, retries. No keys, no paid services.
// A paced host is asked one thing at a time with a pause in between, and a host that says no is not asked again this run.
export function createHttp({ fetchImpl = globalThis.fetch, retries = 2, timeoutMs = 30000, wait = 800, pace = {} } = {}) {
  const stats = { requests: 0 }, refused = new Map(), lanes = {};
  // Main pages go ahead of extras, so if a store stops answering the catalogue is already in.
  async function lane(host, later, job) {
    const l = (lanes[host] ??= { main: [], later: [], busy: false });
    return new Promise((ok, no) => {
      l[later ? 'later' : 'main'].push(() => job().then(ok, no));
      if (l.busy) return;
      l.busy = true;
      (async () => { for (let next; (next = l.main.shift() || l.later.shift());) { await next(); await new Promise(r => setTimeout(r, pace[host])); } l.busy = false; })();
    });
  }
  const request = (url, { later, ...options } = {}, as) => { const { host } = new URL(url); return host in pace ? lane(host, later, () => ask(url, options, as)) : ask(url, options, as); };
  async function ask(url, options = {}, as = 'json') {
    const { host } = new URL(url);
    if (refused.has(host)) throw refused.get(host);
    let last;
    for (let attempt = 0; attempt <= retries; attempt++) {
      if (attempt) await new Promise(r => setTimeout(r, wait * attempt));
      stats.requests++;
      try {
        const res = await fetchImpl(url, { ...options, signal: AbortSignal.timeout(timeoutMs) });
        if (!res.ok) {
          last = new Error(`HTTP ${res.status} from ${host}`);
          // Asked to slow down: come back tomorrow rather than push.
          if (res.status < 500 && (res.status !== 429 || +res.headers.get('retry-after') > 5)) { if (res.status === 403 || res.status === 429) refused.set(host, last); break; }
          continue;
        }
        return as === 'text' ? await res.text() : await res.json();
      } catch (e) { last = e; }
    }
    throw last;
  }
  return { stats, json: (u, o) => request(u, o, 'json'), text: (u, o) => request(u, o, 'text') };
}
