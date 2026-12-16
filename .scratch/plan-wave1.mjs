import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';

const parseCsv = (txt) => {
  const lines = txt.trim().split('\n');
  const parseRow = (l) => {
    const out = []; let cur = '', q = false;
    for (let i = 0; i < l.length; i++) {
      const c = l[i];
      if (c === '"') { if (q && l[i + 1] === '"') { cur += '"'; i++; } else q = !q; }
      else if (c === ',' && !q) { out.push(cur); cur = ''; }
      else cur += c;
    }
    out.push(cur);
    return out;
  };
  const hdr = parseRow(lines[0]);
  return lines.slice(1).map((l) => {
    const a = parseRow(l);
    return Object.fromEntries(hdr.map((h, i) => [h, a[i]]));
  });
};

const rows = parseCsv(readFileSync('docs/research/tool-seo-usefulness-audit-612.csv', 'utf8'));
const bySlug = new Map(rows.map((r) => [r.Slug, r]));
const registryLines = readFileSync('src/tools/suite/registry.ts', 'utf8').split('\n');
const testFiles = readdirSync('tests').filter((f) => f.endsWith('.spec.ts'));

const findInRegistry = (slug) => {
  const idx = registryLines.findIndex((l) => l.includes(`slug: '${slug}'`));
  return idx >= 0 ? `src/tools/suite/registry.ts:${idx + 1}` : null;
};

const batchDefs = [
  { name: 'PDF Core Compress & Organize (10)', slugs: ['compress-pdf','merge-pdf','split-pdf','organize-pdf','delete-pdf-pages','rotate-pdf-pages','extract-pdf-pages','crop-pdf-pages','pdf-reverse','flatten-pdf'] },
  { name: 'PDF Edit Sign Annotate Security (10)', slugs: ['edit-pdf','sign-pdf','pdf-annotator','redact-pdf','fill-pdf-form','protect-pdf','unlock-pdf','watermark-pdf','number-pdf-pages','pdf-ocr'] },
  { name: 'PDF Convert & Document Suite (10)', slugs: ['pdf-converter','images-to-pdf','pdf-to-jpg','pdf-to-png','pdf-to-webp','markdown-to-pdf','csv-to-pdf','html-to-pdf','txt-to-pdf','pdf-header-footer'] },
  { name: 'Image Core Edit & Compress (10)', slugs: ['compress-image','crop-image','photo-editor','rotate-image','flip-image','blur-faces','remove-image-background','upscale-image','image-transform','image-effects'] },
  { name: 'Image Canvas Annotate & Batch (10)', slugs: ['image-filters','image-border','add-caption','add-text-to-image','watermark-image','image-viewer','bulk-resize-images','batch-compress','batch-convert','image-optimizer'] },
  { name: 'Image Format Converters Core (10)', slugs: ['png-to-jpg','jpg-to-png','webp-to-png','webp-to-jpg','heic-to-jpg','heic-to-png','svg-to-png','svg-to-jpg','dng-to-jpg','ico-to-png'] },
  { name: 'Data CSV Transform & Clean (10)', slugs: ['csv-to-json','csv-validator','csv-cleaner','csv-analyzer','csv-to-sql','csv-studio','csv-missing','csv-merge-columns','csv-split-column','csv-sort-filter'] },
  { name: 'Data Query Convert & Mock (10)', slugs: ['csv-chart','csv-delimiter-converter','json-to-csv','yaml-json','json-flatten','mock-csv','mock-data-generator','mock-json','csv-to-tsv','tsv-to-csv'] },
  { name: 'Developer JSON & Code Formats (10)', slugs: ['json-formatter','json-validator','json-diff','json-schema','json-viewer','sql-formatter','html-formatter','css-formatter','xml-formatter','yaml-formatter'] },
  { name: 'Developer Regex Markdown & Web (10)', slugs: ['regex-tester','regex-match-extractor','regex-escape','curl-converter','markdown-preview','markdown-formatter','diff-checker','http-client','url-codec','base64-codec'] },
  { name: 'Developer IDs Network & Security (10)', slugs: ['jwt-decoder','uuid-generator','password-generator','hmac-generator','rsa-key-generator','ssh-key-generator','encrypt-file','decrypt-file','cidr-splitter','ipv6-calculator'] },
  { name: 'Text Analysis & Cleanup (10)', slugs: ['text-analyzer','case-converter','line-counter','sentence-counter','paragraph-counter','unique-lines','remove-extra-spaces','find-replace','reading-time','slug-generator'] },
  { name: 'Text Generators Extract & Privacy (10)', slugs: ['lorem-ipsum','trim-whitespace','strip-html-tags','text-redactor','bold-text-generator','extract-from-text','markdown-link-extractor','sort-lines','reverse-lines','duplicate-word-finder'] },
  { name: 'Finance & Pricing Calculators (10)', slugs: ['mortgage-calculator','emi-calculator','loan-calculator','compound-interest','sip-calculator','discount-calculator','profit-margin','markup-calculator','break-even-calculator','cagr-calculator'] },
  { name: 'Health Math & Date Calculators (10)', slugs: ['bmi-calculator','calorie-calculator','age-calculator','date-difference','add-days','working-days','duration-calculator','percentage-calculator','percentage-change','aspect-ratio'] },
  { name: 'Unit Converters & Salary Core (10)', slugs: ['unit-converter','salary-calculator','weight-converter','temperature-converter','bytes-converter','area-converter','volume-converter','speed-converter','timezone-converter','world-clock'] },
  { name: 'Time QR & Business Docs (10)', slugs: ['timer','stopwatch','pomodoro-timer','qr-generator','wifi-qr','vcard-qr','barcode-generator','invoice-hours','bill-generator','receipt-generator'] },
  { name: 'Design Color & CSS Studio (10)', slugs: ['contrast-checker','color-converter','gradient-generator','css-shadow-generator','clamp-generator','type-scale','spacing-calculator','grid-calculator','border-radius-generator','glassmorphism-generator'] },
  { name: 'Audio & Video Core Tools (10)', slugs: ['audio-converter','audio-trim','audio-joiner','video-compress','video-converter','video-trim','video-to-gif','extract-audio','mute-video','screen-recorder'] },
  { name: 'Files Social & Career Essentials (10)', slugs: ['zip-tool','zip-browser','file-type-detector','file-size-analyzer','duplicate-files','folder-inspector','youtube-thumbnail-image','instagram-post-image','linkedin-banner-image','cover-letter-layout'] },
];

const seen = new Set();
const missing = [];
for (const b of batchDefs) {
  for (const s of b.slugs) {
    if (!bySlug.has(s)) missing.push({ batch: b.name, slug: s });
    if (seen.has(s)) throw new Error(`Duplicate slug in Wave 1: ${s}`);
    seen.add(s);
  }
}
if (missing.length) {
  console.error('Missing:', missing);
  process.exit(1);
}

const enrichedBatches = batchDefs.map((b, i) => ({
  batchId: i + 1,
  name: b.name,
  tools: b.slugs.map((slug) => {
    const r = bySlug.get(slug);
    const defPath = existsSync(`src/tools/definitions/${slug}/definition.ts`) ? `src/tools/definitions/${slug}/definition.ts` : findInRegistry(slug);
    const procPath = existsSync(`src/tools/definitions/${slug}/processor.ts`)
      ? `src/tools/definitions/${slug}/processor.ts`
      : existsSync(`src/tools/definitions/${slug}/workspace.astro`)
        ? `src/tools/definitions/${slug}/workspace.astro`
        : 'src/tools/suite/';
    const relatedTests = testFiles.filter((f) => f === `${slug}.spec.ts` || f.startsWith(`${slug}-`));
    return {
      slug,
      title: r.Title,
      route: r.Route,
      category: r.Category,
      workflow: r.Workflow,
      currentWords: Number(r.TotalVisibleWords),
      tier: r.UsefulnessTier,
      inboundLinks: Number(r.InboundLinksTotal),
      issues: r.Issues,
      landingPath: `src/tools/definitions/${slug}/landing.astro`,
      landingExists: existsSync(`src/tools/definitions/${slug}/landing.astro`),
      editorialPath: `src/tools/editorial/${slug}.ts`,
      editorialExists: existsSync(`src/tools/editorial/${slug}.ts`),
      defSource: defPath,
      implSource: procPath,
      testFiles: relatedTests.map((t) => `tests/${t}`),
    };
  }),
}));

writeFileSync('.scratch/wave1-batches.json', JSON.stringify(enrichedBatches, null, 2));
console.log('Wave 1 verified:', enrichedBatches.length, 'batches,', seen.size, 'unique tools.');
