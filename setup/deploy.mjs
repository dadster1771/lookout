// One command that puts the app online, for free. Needs the GitHub CLI signed in.
//   node setup/deploy.mjs <repo-name> <apps-script-url>       (BACKEND_SECRET in the environment)
// Leave the last argument out to publish now and connect notifications later.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import * as webpush from 'web-push';

const [repo = 'lookout', backend] = process.argv.slice(2);
const run = (cmd, args, input) => execFileSync(cmd, args, { encoding: 'utf8', input, stdio: ['pipe', 'pipe', 'inherit'] }).trim();
const quiet = (cmd, args) => { try { return execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { return null; } };
const login = run('gh', ['api', 'user', '--jq', '.login']), full = `${login}/${repo}`;
const existing = quiet('gh', ['api', `repos/${full}`, '--jq', '.description']);
if (existing != null && !/^Lookout:/.test(existing)) { console.error(`${full} already exists and is not this app. Pick another name.`); process.exit(1); }

const secret = (name, value) => run('gh', ['secret', 'set', name, '--repo', full], value); // sent over stdin, never printed
const config = JSON.parse(readFileSync('site/config.json', 'utf8'));
if (existing == null) run('gh', ['repo', 'create', full, '--public', '--description', 'Lookout: speaks up only when a sale is worth a look']);
if (!config.vapidPublicKey) {
  const k = webpush.generateVAPIDKeys();
  secret('VAPID_PRIVATE_KEY', k.privateKey);
  config.vapidPublicKey = k.publicKey;
}
if (backend) {
  if (!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(backend) || !process.env.BACKEND_SECRET) { console.error('Need the /exec address and BACKEND_SECRET.'); process.exit(1); }
  secret('BACKEND_URL', backend); secret('BACKEND_SECRET', process.env.BACKEND_SECRET);
  config.api = backend;
}
writeFileSync('site/config.json', JSON.stringify(config) + '\n');

const url = `https://github.com/${full}.git`;
if (!quiet('git', ['rev-parse', '--git-dir'])) run('git', ['init', '-b', 'main']);
if (!quiet('git', ['remote', 'get-url', 'origin'])) run('git', ['remote', 'add', 'origin', url]);
run('git', ['add', '-A']);
// A no-reply address keeps a personal email out of the public history.
quiet('git', ['-c', `user.name=${login}`, '-c', `user.email=${login}@users.noreply.github.com`, 'commit', '-m', 'Update Lookout']);
run('git', ['-c', 'credential.helper=', '-c', 'credential.helper=!gh auth git-credential', 'push', '-u', 'origin', 'main']);
if (!quiet('gh', ['api', `repos/${full}/pages`])) run('gh', ['api', '-X', 'POST', `repos/${full}/pages`, '-f', 'build_type=workflow']);
run('gh', ['workflow', 'run', 'daily.yml', '--repo', full]);
console.log(`Started. The app will be at https://${login.toLowerCase()}.github.io/${repo}/ in a few minutes.`);
