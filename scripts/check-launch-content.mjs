// Run against the standalone build so server-rendered tools are covered too.
import { strict as assert } from 'node:assert';
import { existsSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';

const base = new URL(process.env.E2E_BASE_URL ?? 'http://127.0.0.1:4361');
assert(['127.0.0.1', 'localhost'].includes(base.hostname), 'Use a local build');
const dir = 'dist/client';
assert(!existsSync(dir + '/examples'), 'Example files were bundled');
const violations = [];
function inspect(path, html) {
  const match = /trust-list|trustBullets|data-wb-sample|(?:try|load|use|open) (?:a |an |the )?(?:sample|example)\b|(?:src|href)="[^"]*\/examples\/|class="[^"]*tool-example|worked[- ]example|Alex Rivera|Acme Corp|api\.example\.com\/v1\/items|my-local-dev-secret|local-webhook-secret/i.exec(html);
  if (match) violations.push([path, match[0]]);
  const intro = html.match(/<p class="sub-lead"[^>]*>(.*?)<\/p>/s)?.[1] ?? '';
  const reassurance = /runs? in your browser|zero uploads|no sign[- ]?up required|your original stays intact|no account required/i.exec(intro);
  if (reassurance) violations.push([path, reassurance[0]]);
}

const files = (await readdir(dir, { recursive: true })).filter(path => path.endsWith('.html'));
for (const file of files) inspect(file, await readFile(dir + '/' + file, 'utf8'));
const home = await readFile(dir + '/index.html', 'utf8');
const tools = JSON.parse(home.match(/<script[^>]+id="catalog-search-index"[^>]*>(.*?)<\/script>/s)[1]);
assert(tools.length >= 612, 'Incomplete tool catalog');
const routes = tools.flatMap(({ href, slug }) => [href, '/app/' + slug + '/']);
assert.equal(new Set(routes).size, routes.length);
await Promise.all(Array.from({ length: 4 }, async () => {
  while (routes.length) {
    const path = routes.shift();
    const response = await fetch(new URL(path, base), { redirect: 'manual' });
    if (response.status !== 200) violations.push([path, response.status]);
    inspect(path, await response.text());
  }
}));
console.log('Checked', files.length, 'built pages and', tools.length, 'public/app pairs');
if (violations.length) {
  console.error(violations.slice(0, 15));
  process.exitCode = 1;
}
