#!/usr/bin/env node
/**
 * Reports tools where public landing markup can appear above the hero drop zone.
 * Run: node scripts/audit-landing-hero-order.mjs
 */
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const defs = join('src/tools/definitions');
const EXCEPTIONS = new Set(['scientific-calculator']);

function stripFrontmatter(source) {
  return source.replace(/^---[\s\S]*?---\n?/, '');
}

function interfacePrehero(slug) {
  const path = join(defs, slug, 'interface.astro');
  if (!existsSync(path)) return null;
  const body = stripFrontmatter(readFileSync(path, 'utf8'));
  const slot = body.match(/<slot\b[^>]*\/>/);
  if (!slot) return 'missing-slot';
  let before = body.slice(0, slot.index);
  const wrap = before.match(/^(\s*<div[^>]*>\s*)$/);
  if (wrap) return null;
  before = before
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .trim();
  if (!before) return null;
  if (/<(section|h[1-6]|p|article)\b/i.test(before)) {
    return EXCEPTIONS.has(slug) ? 'exception-interactive-prehero' : 'content-before-slot';
  }
  return null;
}

const slugs = readdirSync(defs).sort();
const withInterface = slugs.filter((name) => existsSync(join(defs, name, 'interface.astro')));
const issues = [];
const exceptions = [];
for (const slug of withInterface) {
  const hit = interfacePrehero(slug);
  if (hit === 'exception-interactive-prehero') exceptions.push(slug);
  else if (hit) issues.push({ slug, kind: hit });
}

console.log(`Tool folders: ${slugs.length}`);
console.log(`With interface.astro: ${withInterface.length}`);
console.log(`Interface pre-hero issues: ${issues.length}`);
for (const { slug, kind } of issues) console.log(`  - ${slug} (${kind})`);
if (exceptions.length) {
  console.log(`Documented exceptions (interactive UI before slot): ${exceptions.join(', ')}`);
}
console.log('Landing marketing uses the after-hero slot; no folder-level issues checked for the other tools.');
process.exit(issues.length ? 1 : 0);