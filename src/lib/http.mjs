// One small fetch wrapper: counts requests, times out, retries. No keys, no paid services.
export function createHttp({ fetchImpl = globalThis.fetch, retries = 2, timeoutMs = 30000, wait = 800 } = {}) {
  const stats = { requests: 0 };
  async function request(url, options = {}, as = 'json') {
    let last;
    for (let attempt = 0; attempt <= retries; attempt++) {
      if (attempt) await new Promise(r => setTimeout(r, wait * attempt));
      stats.requests++;
      try {
        const res = await fetchImpl(url, { ...options, signal: AbortSignal.timeout(timeoutMs) });
        if (!res.ok) {
          last = new Error(`HTTP ${res.status} from ${new URL(url).host}`);
          // Asked to slow down: come back tomorrow rather than push.
          if (res.status < 500 && (res.status !== 429 || +res.headers.get('retry-after') > 5)) break;
          continue;
        }
        return as === 'text' ? await res.text() : await res.json();
      } catch (e) { last = e; }
    }
    throw last;
  }
  return { stats, json: (u, o) => request(u, o, 'json'), text: (u, o) => request(u, o, 'text') };
}
