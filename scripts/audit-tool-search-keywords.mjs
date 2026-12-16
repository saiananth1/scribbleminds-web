#!/usr/bin/env node
/**
 * Audits catalog search coverage (searchTerms + what the UI indexes today).
 * Run: node scripts/audit-tool-search-keywords.mjs
 * Out: docs/research/tool-search-keywords-612.csv
 */
import { readFileSync, readdirSync, existsSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
const defRoot = join(root, 'src/tools/definitions');
const registryPath = join(root, 'src/tools/suite/registry.ts');
const editorialDir = join(root, 'src/tools/editorial');
const outDir = join(root, 'docs/research');
const outPath = join(outDir, 'tool-search-keywords-612.csv');

const MIN_TERMS = 8;
const CATEGORY_LABEL = {
  pdf: 'PDF tools',
  image: 'Image tools',
  files: 'File & Archive tools',
  security: 'Security & Privacy tools',
  text: 'Text tools',
  data: 'Data tools',
  developer: 'Developer tools',
  utilities: 'Utilities & Calculators',
  design: 'Design & CSS tools',
  business: 'Business & Finance tools',
  social: 'Social & Creator tools',
  media: 'Audio & Video tools',
  career: 'Career & Résumé tools',
};

function csvEscape(value) {
  const s = String(value ?? '');
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

function extractQuotedStrings(block) {
  if (!block) return [];
  return [...block.matchAll(/['"]([^'"]+)['"]/g)].map((m) => m[1]);
}

function firstMatch(text, re) {
  const m = text.match(re);
  return m?.[1] ?? '';
}

function parseDefinition(slug) {
  const path = join(defRoot, slug, 'definition.ts');
  if (!existsSync(path)) return null;
  const text = readFileSync(path, 'utf8');
  const category = firstMatch(text, /category:\s*['"]([a-z]+)['"]/);
  const workflow = firstMatch(text, /workflow:\s*['"]([a-z]+)['"]/);
  let title = firstMatch(text, /title:\s*['"]([^'"]+)['"]/);
  let description = firstMatch(text, /description:\s*['"]([^'"]+)['"]/);
  const terms = [];
  for (const m of text.matchAll(/searchTerms:\s*\[([\s\S]*?)\]/g)) {
    terms.push(...extractQuotedStrings(m[1]));
  }
  const isJellyDerive =
    text.includes('advancedPdfTool(') ||
    text.includes('pdfForm(') ||
    text.includes('pdfWorkspace(');
  return {
    slug,
    source: 'definition.ts',
    category,
    workflow: workflow || (isJellyDerive ? 'browser' : ''),
    title,
    description,
    searchTerms: [...new Set(terms)],
    path,
  };
}

function parseRegistry() {
  const text = readFileSync(registryPath, 'utf8');
  const tools = new Map();
  const makeToolBlocks = text.split(/makeTool\(\{/);
  for (const block of makeToolBlocks.slice(1)) {
    const slug = firstMatch(block, /slug:\s*['"]([a-z0-9-]+)['"]/);
    if (!slug) continue;
    const category = firstMatch(block, /category:\s*['"]([a-z]+)['"]/);
    const title = firstMatch(block, /title:\s*['"]([^'"]+)['"]/);
    const description = firstMatch(block, /description:\s*['"]([^'"]+)['"]/);
    const st = block.match(/searchTerms:\s*\[([\s\S]*?)\]/);
    const searchTerms = st ? extractQuotedStrings(st[1]) : [];
    tools.set(slug, {
      slug,
      source: 'registry.ts#makeTool',
      category,
      workflow: 'workbench',
      title,
      description,
      searchTerms: [...new Set(searchTerms)],
    });
  }
  const jellyBlocks = text.split(/makeJellyTool\(\{/);
  for (const block of jellyBlocks.slice(1)) {
    const slug = firstMatch(block, /slug:\s*['"]([a-z0-9-]+)['"]/);
    if (!slug || tools.has(slug)) continue;
    const category = firstMatch(block, /category:\s*['"]([a-z]+)['"]/);
    const title = firstMatch(block, /title:\s*['"]([^'"]+)['"]/);
    const description = firstMatch(block, /description:\s*['"]([^'"]+)['"]/);
    const action = firstMatch(block, /action:\s*['"]([^'"]+)['"]/);
    tools.set(slug, {
      slug,
      source: 'registry.ts#makeJellyTool',
      category,
      workflow: 'workbench',
      title,
      description,
      action,
      searchTerms: [...new Set([slug.replace(/-/g, ' '), title.toLowerCase()].filter(Boolean))],
      jellyDefaultTerms: true,
    });
  }
  return tools;
}

function slugTokens(slug) {
  return slug.split('-').filter(Boolean);
}

function recommend(tool) {
  const actions = [];
  const n = tool.searchTerms.length;
  if (n === 0) actions.push('ADD_SEARCH_TERMS_FROM_SCRATCH');
  else if (n < MIN_TERMS) actions.push(`EXPAND_SEARCH_TERMS_TO_${MIN_TERMS}_PLUS`);
  if (tool.jellyDefaultTerms) actions.push('REPLACE_AUTO_JELLY_TERMS_WITH_RESEARCHED_SET');
  if (tool.slug.includes('-to-')) actions.push('ADD_DIRECTION_AND_FORMAT_ALIASES');
  if (tool.category === 'pdf') actions.push('MAP_PDF_TASK_SYNONYMS');
  if (tool.category === 'image') actions.push('MAP_IMAGE_TASK_SYNONYMS');
  if (['data', 'developer', 'text'].includes(tool.category)) actions.push('ADD_DEV_TASK_AND_FORMAT_ALIASES');
  if (tool.hasEditorial) actions.push('MINE_EDITORIAL_AND_FAQS_FOR_PHRASES');
  else actions.push('OPTIONAL_DRAFT_EDITORIAL_KEYWORDS');
  actions.push('ADD_VERB_PHRASES_USERS_TYPE');
  actions.push('WIRE_INTO_SHARED_SEARCH_BLOB');
  if (tool.workflow === 'browser' || tool.workflow === 'custom') actions.push('INCLUDE_ACTION_AND_LIMITS_LABELS');
  return actions.join('; ');
}

function synonymBuckets(tool) {
  const buckets = ['slug_tokens', 'title_words'];
  if (tool.category === 'pdf') buckets.push('pdf_global', 'acrobat_alternatives', 'page_ops');
  if (tool.category === 'image') buckets.push('image_global', 'format_extensions', 'resize_compress_crop');
  if (tool.slug.includes('compress')) buckets.push('shrink_reduce_optimize');
  if (tool.slug.includes('merge')) buckets.push('combine_join_append');
  if (tool.slug.includes('split')) buckets.push('separate_divide_extract');
  if (tool.slug.includes('convert') || tool.slug.includes('-to-')) buckets.push('convert_export_transform');
  if (tool.slug.includes('qr')) buckets.push('barcode_scan_mobile');
  if (tool.slug.includes('json')) buckets.push('json_syntax_tree');
  if (tool.slug.includes('csv')) buckets.push('spreadsheet_excel');
  buckets.push('category_display_name');
  return buckets.join('|');
}

function proposedTermSeeds(tool) {
  const seeds = new Set();
  for (const t of slugTokens(tool.slug)) seeds.add(t);
  seeds.add(tool.slug.replace(/-/g, ' '));
  if (tool.title) {
    seeds.add(tool.title.toLowerCase());
    for (const w of tool.title.toLowerCase().split(/\s+/)) if (w.length > 2) seeds.add(w);
  }
  if (tool.action) seeds.add(tool.action.toLowerCase());
  const desc = tool.description || '';
  for (const phrase of desc.split(/[.—–]/)) {
    const p = phrase.trim().toLowerCase();
    if (p.length >= 4 && p.length <= 48) seeds.add(p);
  }
  for (const term of tool.searchTerms) seeds.add(term.toLowerCase());
  return [...seeds].filter(Boolean).slice(0, 12).join(' | ');
}

function priority(tool) {
  if (['compress-pdf', 'merge-pdf', 'split-pdf', 'pdf-converter', 'compress-image', 'resize-image', 'json-formatter', 'word-count'].includes(tool.slug)) {
    return 'P0_flagship';
  }
  if (tool.searchTerms.length === 0 || tool.jellyDefaultTerms) return 'P1_thin';
  if (tool.searchTerms.length < MIN_TERMS) return 'P2_expand';
  return 'P3_polish';
}

function collectTools() {
  const bySlug = new Map();
  const defSlugs = readdirSync(defRoot, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
  for (const slug of defSlugs) {
    const parsed = parseDefinition(slug);
    if (parsed) bySlug.set(slug, parsed);
  }
  for (const [slug, reg] of parseRegistry()) {
    if (bySlug.has(slug)) {
      const cur = bySlug.get(slug);
      if (cur.searchTerms.length === 0 && reg.searchTerms.length) cur.searchTerms = reg.searchTerms;
      if (!cur.category) cur.category = reg.category;
      if (!cur.workflow) cur.workflow = reg.workflow;
      if (reg.jellyDefaultTerms && cur.searchTerms.length <= 2) cur.jellyDefaultTerms = true;
    } else {
      bySlug.set(slug, reg);
    }
  }
  return [...bySlug.values()].sort((a, b) => a.slug.localeCompare(b.slug));
}

const tools = collectTools();
for (const tool of tools) {
  tool.hasEditorial = existsSync(join(editorialDir, `${tool.slug}.ts`));
  tool.categoryLabel = CATEGORY_LABEL[tool.category] ?? tool.category;
  tool.indexedToday =
    'ToolCard title+description + data-keywords(description + searchTerms); homepage JSON also adds category title; app adds category title + searchTerms; AND-match on normalized word tokens';
}

const header = [
  'Slug',
  'Title',
  'Category',
  'Workflow',
  'Source',
  'SearchTermCount',
  'Priority',
  'HasEditorial',
  'CurrentSearchTerms',
  'ProposedTermSeeds',
  'SynonymBuckets',
  'RecommendedActions',
  'IndexedInUI_Today',
  'Notes',
];

const rows = tools.map((tool) => {
  const notes = [];
  if (tool.jellyDefaultTerms) notes.push('Only auto jelly terms (slug words + title).');
  if (!tool.title) notes.push('Missing parsed title — verify definition.');
  return [
    tool.slug,
    tool.title,
    tool.categoryLabel,
    tool.workflow || 'unknown',
    tool.source,
    tool.searchTerms.length,
    priority(tool),
    tool.hasEditorial ? 'Yes' : 'No',
    tool.searchTerms.join(' | '),
    proposedTermSeeds(tool),
    synonymBuckets(tool),
    recommend(tool),
    tool.indexedToday,
    notes.join(' '),
  ];
});

mkdirSync(outDir, { recursive: true });
const csv = [header, ...rows].map((row) => row.map(csvEscape).join(',')).join('\n') + '\n';
writeFileSync(outPath, csv);

const counts = {
  total: tools.length,
  zero: tools.filter((t) => t.searchTerms.length === 0).length,
  underMin: tools.filter((t) => t.searchTerms.length < MIN_TERMS).length,
  jelly: tools.filter((t) => t.jellyDefaultTerms).length,
  p0: tools.filter((t) => priority(t).startsWith('P0')).length,
};
console.log(JSON.stringify({ outPath, ...counts }, null, 2));