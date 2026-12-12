// Duplication guardrail for built tool landing pages (Layer 4 of the
// Google update readiness spec). Run `npm run build` first, then
// `npm run check:duplication` (or pass a dist/client directory).
//
// Fails when generated copy regresses to scale:
// - a feature-block heading shared by more than 25 tool pages
// - an FAQ question or answer shared by more than 5 tool pages
// - a trust bullet shared by more than 200 tool pages (category-level
//   processing notes are expected; tighten as bespoke pages grow)
// - a tool landing with no heading that is uncommon across the catalog
// - a homepage over 300 KB or rendering more than 30 tool cards
//   (featured-only initial grid; full catalog belongs in search/category pages)
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const root = process.argv[2] ?? 'dist/client';
const limits = { feature: 25, faq: 5, trust: 200, homepageBytes: 300 * 1024, homepageCards: 30 };

const decode = (s) =>
  s
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'");
const text = (html) => decode(html.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();

function walk(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) out.push(...walk(path));
    else if (name === 'index.html') out.push(path);
  }
  return out;
}

const featurePages = new Map();
const faqQuestionPages = new Map();
const faqAnswerPages = new Map();
const trustPages = new Map();
const headingPages = new Map();
const toolPages = [];

function bump(map, key, page) {
  if (!map.has(key)) map.set(key, new Set());
  map.get(key).add(page);
}

for (const file of walk(root)) {
  const rel = relative(root, file).split('/').join('/');
  if (rel === 'index.html' || rel.startsWith('app/') || rel.startsWith('guides/')) continue;
  if (rel.split('/').length !== 3) continue; // category landing pages only
  const html = readFileSync(file, 'utf8');
  if (!html.includes('tool-marketing-stack')) continue;
  const page = rel;
  toolPages.push(page);

  for (const m of html.matchAll(/<h3[^>]*>(.*?)<\/h3>/gs)) {
    const value = text(m[1]);
    if (value) bump(headingPages, value, page);
  }
  for (const m of html.matchAll(/<h2[^>]*>(.*?)<\/h2>/gs)) {
    const value = text(m[1]);
    if (value) bump(headingPages, value, page);
  }
  const features = html.match(/<ul class="features-grid">(.*?)<\/ul>/s)?.[1] ?? '';
  for (const m of features.matchAll(/<h3[^>]*>(.*?)<\/h3>/gs)) {
    const value = text(m[1]);
    if (value) bump(featurePages, value, page);
  }
  const trust = html.match(/<ul class="trust-list">(.*?)<\/ul>/s)?.[1] ?? '';
  for (const m of trust.matchAll(/<li[^>]*>(.*?)<\/li>/gs)) {
    const value = text(m[1]);
    if (value) bump(trustPages, value, page);
  }
  for (const m of html.matchAll(/application\/ld\+json">(.*?)<\/script>/gs)) {
    let data;
    try { data = JSON.parse(m[1]); } catch { continue; }
    for (const item of data?.['@graph'] ?? []) {
      if (item?.['@type'] !== 'FAQPage') continue;
      for (const entity of item.mainEntity ?? []) {
        if (entity.name) bump(faqQuestionPages, text(entity.name), page);
        if (entity.acceptedAnswer?.text) bump(faqAnswerPages, text(entity.acceptedAnswer.text), page);
      }
    }
  }
}

const failures = [];
function report(label, map, max) {
  const offenders = [...map.entries()]
    .filter(([, pages]) => pages.size > max)
    .sort((a, b) => b[1].size - a[1].size);
  for (const [value, pages] of offenders) {
    failures.push(`${label} on ${pages.size} pages (limit ${max}): ${value.slice(0, 120)}`);
  }
  const top = [...map.entries()].sort((a, b) => b[1].size - a[1].size).slice(0, 3);
  for (const [value, pages] of top) console.log(`  ${label}: ${pages.size} pages — ${value.slice(0, 90)}`);
  return offenders.length;
}

console.log(`Tool landing pages scanned: ${toolPages.length}`);
console.log('Most-shared strings:');
const bad = [
  report('feature heading', featurePages, limits.feature),
  report('FAQ question', faqQuestionPages, limits.faq),
  report('FAQ answer', faqAnswerPages, limits.faq),
  report('trust bullet', trustPages, limits.trust),
];

// Every tool landing needs at least one uncommon heading (its own job, limits, or FAQ section).
const common = new Set([...headingPages.entries()].filter(([, pages]) => pages.size > 5).map(([value]) => value));
for (const file of walk(root)) {
  const rel = relative(root, file).split('/').join('/');
  if (rel === 'index.html' || rel.startsWith('app/') || rel.startsWith('guides/')) continue;
  if (rel.split('/').length !== 3) continue;
  const html = readFileSync(file, 'utf8');
  if (!html.includes('tool-marketing-stack')) continue;
  const headings = [...html.matchAll(/<h[23][^>]*>(.*?)<\/h[23]>/gs)].map((m) => text(m[1])).filter(Boolean);
  if (!headings.some((h) => !common.has(h))) {
    failures.push(`no uncommon heading (tool-specific fact proxy): ${rel}`);
  }
}

const homePath = join(root, 'index.html');
try {
  const home = readFileSync(homePath, 'utf8');
  const bytes = Buffer.byteLength(home);
  const cards = [...home.matchAll(/class="tool-card"/g)].length;
  console.log(`Homepage: ${bytes} bytes, ${cards} tool cards (limits ${limits.homepageBytes} bytes, ${limits.homepageCards} cards)`);
  if (bytes > limits.homepageBytes) failures.push(`homepage ${bytes} bytes exceeds ${limits.homepageBytes}`);
  if (cards > limits.homepageCards) failures.push(`homepage renders ${cards} tool cards (limit ${limits.homepageCards}); use featured-only`);
} catch {
  failures.push(`homepage not found at ${homePath} — build first`);
}

if (failures.length) {
  console.error(`\nDuplication guardrail FAILED (${failures.length}):`);
  for (const failure of failures.slice(0, 40)) console.error(`- ${failure}`);
  process.exit(1);
}
console.log('\nDuplication guardrail passed.');
