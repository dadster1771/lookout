import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
const root = new URL('../', import.meta.url), read = p => readFile(new URL(p, root), 'utf8');
const files = async d => (await readdir(new URL(d, root), { recursive: true, withFileTypes: true })).filter(f => f.isFile() && !/\.(png|json)$/.test(f.name)).map(f => `${f.parentPath}/${f.name}`);

test('every component is listed and every price is zero', async () => {
  const costs = await read('COSTS.md'), rows = costs.split('\n').filter(l => /^\| /.test(l)).slice(1).map(l => l.split('|').map(x => x.trim()));
  assert.ok(rows.length >= 9); for (const r of rows) { assert.equal(r[3], '0', r[1]); assert.equal(r[4], 'No', r[1]); }
  const pkg = JSON.parse(await read('package.json')); for (const d of Object.keys({ ...pkg.dependencies, ...pkg.devDependencies })) assert.ok(costs.includes(`${d} (npm)`), d);
  assert.equal(Object.keys(pkg.dependencies).length, 1);
});
test('no unknown service, no model call, no larger paid runner', async () => {
  for (const f of [...await files('src'), ...await files('.github'), ...await files('backend')]) {
    const t = await readFile(f, 'utf8');
    assert.doesNotMatch(t, /anthropic|openai|api\.claude|gemini|scraperapi|brightdata|twilio|onesignal/i, f);
    for (const [, h] of t.matchAll(/https:\/\/([a-z0-9.-]+\.[a-z]{2,})/g)) assert.match(h, /(aritzia\.com|cdn\.shopify\.com|algolia\.net|gapcanada\.ca|gapinc\.com|knix\.ca|docs\.google\.com|googleapis\.com|example\.com|github\.com|script\.google\.com|github\.io)$/, `${f}: ${h}`);
    for (const [, r] of t.matchAll(/runs-on: (.+)/g)) assert.equal(r.trim(), 'ubuntu-latest');
  }
});
test('nothing personal and no secrets in the public files', async () => {
  for (const f of [...await files('src'), ...await files('site'), ...await files('backend'), ...await files('config'), ...await files('.github'), ...await files('setup'), new URL('README.md', root)])
    assert.doesNotMatch(await readFile(f, 'utf8'), /@(hotmail|gmail|outlook)|BEGIN [A-Z ]*PRIVATE KEY/i, String(f));
});
