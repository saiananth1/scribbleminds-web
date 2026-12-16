#!/usr/bin/env node
/**
 * Moves <slot /> before passive helper markup in interface.astro and tags helpers.
 * Usage: node scripts/reorder-interface-slot.mjs [slug ...]
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const SLUGS = process.argv.slice(2);
const SKIP = new Set(['scientific-calculator']);

function addPreheroClass(helperBlock) {
  return helperBlock.replace(
    /<(section|p|div)(\s[^>]*)?>/,
    (full, tag, attrs = '') => {
      if (/\btool-interface-prehero\b/.test(attrs)) return full;
      if (/class="/.test(attrs)) return `<${tag}${attrs.replace(/class="/, 'class="tool-interface-prehero ')}>`;
      if (/class='/.test(attrs)) return `<${tag}${attrs.replace(/class='/, "class='tool-interface-prehero ")}>`;
      return `<${tag} class="tool-interface-prehero"${attrs}>`;
    },
  );
}

function reorder(source) {
  let body = source;
  let prefix = '';
  if (source.startsWith('---')) {
    const end = source.indexOf('\n---', 3);
    if (end >= 0) {
      prefix = source.slice(0, end + 4);
      body = source.slice(end + 4).replace(/^\s*/, '');
    }
  }
  const slotMatch = body.match(/(\s*)<slot\s*\/>\s*/);
  if (!slotMatch) return null;
  const slotIdx = slotMatch.index;
  const before = body.slice(0, slotIdx);
  const afterSlot = body.slice(slotIdx + slotMatch[0].length);
  const wrap = before.match(/^(\s*<div[^>]*>\s*)([\s\S]+)$/);
  if (!wrap) return null;
  const [, open, helper] = wrap;
  if (!helper.trim()) return null;
  const helperTrim = helper.trimEnd();
  const helperMoved = /^<(section|p|div)\b/.test(helperTrim.trim())
    ? addPreheroClass(helperTrim + '\n')
    : `<div class="tool-interface-prehero">\n${helperTrim}\n</div>\n`;
  const slotLine = `${slotMatch[1]}<slot />\n`;
  return `${prefix}${open}${slotLine}${helperMoved}${afterSlot}`;
}

for (const slug of SLUGS) {
  if (SKIP.has(slug)) {
    console.log('skip', slug);
    continue;
  }
  const path = join('src/tools/definitions', slug, 'interface.astro');
  if (!existsSync(path)) {
    console.warn('missing', slug);
    continue;
  }
  const next = reorder(readFileSync(path, 'utf8'));
  if (!next) {
    console.warn('no-change', slug);
    continue;
  }
  writeFileSync(path, next);
  console.log('ok', slug);
}