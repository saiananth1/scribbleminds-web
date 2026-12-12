import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const defsDir = join(process.cwd(), 'src/tools/definitions');
const outDir = join(process.cwd(), 'public/icons/tools');
mkdirSync(outDir, { recursive: true });

const targetPalette = {
  pdf: '#D51F31',
  jpg: '#2251FF',
  png: '#0D9488',
  webp: '#059669',
  avif: '#4F46E5',
  gif: '#C2410C',
  tiff: '#7C3AED',
  word: '#2B579A',
  excel: '#217346',
  ppt: '#D24726',
};

const sourcePalette = {
  pdf: '#D51F31',
  jpg: '#1E40AF',
  png: '#0F766E',
  webp: '#047857',
  avif: '#3730A3',
  gif: '#9A3412',
  tiff: '#5B21B6',
  heic: '#051C2C',
  raw: '#051C2C',
  cr2: '#1E293B',
  dng: '#1E293B',
  psd: '#1E3A8A',
  svg: '#0369A1',
  bmp: '#334155',
  ico: '#334155',
  tga: '#334155',
  txt: '#334155',
  csv: '#047857',
  html: '#C2410C',
  word: '#2B579A',
  odt: '#3A7CA5',
  rtf: '#8B5CF6',
  epub: '#0D9488',
  zip: '#334155',
  ods: '#3A7CA5',
  odp: '#D24726',
  excel: '#217346',
  ppt: '#D24726',
};

function labelFontSize(text) {
  return text.length >= 4 ? 7.2 : 8.2;
}

function pairIcon(fromRaw, toRaw) {
  const from = fromRaw.toUpperCase();
  const to = toRaw.toUpperCase();
  const srcBg = sourcePalette[fromRaw] ?? '#051C2C';
  const dstBg = targetPalette[toRaw] ?? '#2251FF';

  return `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 40 40" fill="none">
  <rect x="0.5" y="0.5" width="39" height="39" fill="#FFFFFF" stroke="#D0D0D0"/>
  <rect x="3" y="4" width="22" height="14" fill="${srcBg}"/>
  <text x="14" y="13.8" text-anchor="middle" fill="#FFFFFF" font-family="system-ui,-apple-system,sans-serif" font-size="${labelFontSize(from)}" font-weight="700" letter-spacing="0.02em">${from}</text>
  <path d="M29 7h5v5m0-5-6 6" stroke="#2251FF" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
  <rect x="14" y="22" width="23" height="14" fill="${dstBg}"/>
  <text x="25.5" y="31.8" text-anchor="middle" fill="#FFFFFF" font-family="system-ui,-apple-system,sans-serif" font-size="${labelFontSize(to)}" font-weight="700" letter-spacing="0.02em">${to}</text>
</svg>
`;
}

function tile(bg, inner) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 40 40" fill="none">
  <rect width="40" height="40" fill="${bg}"/>
  ${inner}
</svg>
`;
}

const customIcons = {
  'pdf-converter': tile('#2251FF', `
    <rect x="7" y="8" width="14" height="18" fill="#FFFFFF" opacity="0.28"/>
    <rect x="19" y="14" width="14" height="18" fill="#FFFFFF"/>
    <path d="M10 15h8M10 19h6" stroke="#FFFFFF" stroke-width="1.8" stroke-linecap="round"/>
    <path d="M22 22h8m-3-3 3 3-3 3" stroke="#2251FF" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
  `),
  'merge-pdf': tile('#4F46E5', `
    <rect x="7" y="10" width="12" height="16" stroke="#FFFFFF" stroke-width="1.8"/>
    <rect x="21" y="14" width="12" height="16" fill="#FFFFFF"/>
    <path d="M27 19v6m-3-3h6" stroke="#4F46E5" stroke-width="1.8" stroke-linecap="round"/>
    <path d="M13 18h6" stroke="#FFFFFF" stroke-width="1.8" stroke-linecap="round"/>
  `),
  'compress-pdf': tile('#D51F31', `
    <rect x="11" y="6" width="18" height="28" stroke="#FFFFFF" stroke-width="1.8"/>
    <path d="M20 9v7m-3-3 3 3 3-3M20 31v-7m-3 3 3-3 3 3" stroke="#FFFFFF" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
  `),
  'compress-image': tile('#2251FF', `
    <rect x="7" y="9" width="26" height="22" stroke="#FFFFFF" stroke-width="1.8"/>
    <path d="M9 11l7 7m0-4v4h-4M31 29l-7-7m0 4v-4h4" stroke="#FFFFFF" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
  `),
  'split-pdf': tile('#7C3AED', `
    <rect x="9" y="7" width="22" height="10" fill="#FFFFFF"/>
    <rect x="9" y="23" width="22" height="10" stroke="#FFFFFF" stroke-width="1.8"/>
    <path d="M6 20h4m4 0h4m4 0h4m4 0h4" stroke="#AAE6F0" stroke-width="1.8" stroke-linecap="round"/>
  `),
  'organize-pdf': tile('#051C2C', `
    <rect x="8" y="8" width="10" height="10" fill="#2251FF"/>
    <rect x="22" y="8" width="10" height="10" stroke="#FFFFFF" stroke-width="1.8"/>
    <rect x="8" y="22" width="10" height="10" stroke="#FFFFFF" stroke-width="1.8"/>
    <rect x="22" y="22" width="10" height="10" fill="#FFFFFF"/>
  `),
  'rotate-pdf-pages': tile('#0284C7', `
    <rect x="10" y="13" width="14" height="19" stroke="#FFFFFF" stroke-width="1.8"/>
    <path d="M29 19a9 9 0 0 0-9-9h-3m3-3-3 3 3 3" stroke="#FFFFFF" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
  `),
  'rotate-image': tile('#0284C7', `
    <rect x="8" y="13" width="20" height="18" stroke="#FFFFFF" stroke-width="1.8"/>
    <path d="M11 27l5-5 4 3 5-5 3 3" stroke="#FFFFFF" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M31 15a8 8 0 0 0-8-8h-3m3-3-3 3 3 3" stroke="#FFFFFF" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
  `),
  'crop-pdf-pages': tile('#0D9488', `
    <path d="M12 6v20h20M8 12h18v18" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
    <rect x="15" y="15" width="9" height="9" fill="#FFFFFF" opacity="0.35"/>
  `),
  'crop-image': tile('#0D9488', `
    <path d="M11 6v21h21M6 11h21v21" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="17" cy="17" r="2" fill="#FFFFFF"/>
    <path d="M14 25l4-4 3 2 4-4" stroke="#FFFFFF" stroke-width="1.5" stroke-linecap="round"/>
  `),
  'extract-pdf-pages': tile('#2251FF', `
    <rect x="8" y="12" width="16" height="21" stroke="#FFFFFF" stroke-width="1.6" opacity="0.65"/>
    <rect x="14" y="7" width="16" height="21" fill="#FFFFFF"/>
    <path d="M18 14h8M18 18h8M18 22h5" stroke="#2251FF" stroke-width="1.8" stroke-linecap="round"/>
  `),
  'extract-pdf-images': tile('#0891B2', `
    <rect x="7" y="8" width="16" height="22" stroke="#FFFFFF" stroke-width="1.8"/>
    <rect x="16" y="13" width="17" height="17" fill="#FFFFFF"/>
    <circle cx="21" cy="18" r="1.5" fill="#0891B2"/>
    <path d="M18 27l4-4 3 2 4-5 2 3" stroke="#0891B2" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
  `),
  'delete-pdf-pages': tile('#E11D48', `
    <rect x="9" y="8" width="18" height="24" stroke="#FFFFFF" stroke-width="1.8"/>
    <path d="M16 17l8 8M24 17l-8 8" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round"/>
  `),
  'number-pdf-pages': tile('#334155', `
    <rect x="9" y="7" width="22" height="26" stroke="#FFFFFF" stroke-width="1.8"/>
    <path d="M13 13h10M13 18h14" stroke="#FFFFFF" stroke-width="1.6" stroke-linecap="round" opacity="0.7"/>
    <rect x="20" y="21" width="13" height="13" fill="#2251FF"/>
    <text x="26.5" y="30.5" text-anchor="middle" fill="#FFFFFF" font-family="system-ui,sans-serif" font-size="9" font-weight="700">#1</text>
  `),
  'watermark-pdf': tile('#0F766E', `
    <rect x="9" y="7" width="22" height="26" stroke="#FFFFFF" stroke-width="1.8"/>
    <path d="M11 26L29 12" stroke="#AAE6F0" stroke-width="4"/>
    <path d="M13 13h8" stroke="#FFFFFF" stroke-width="1.6" stroke-linecap="round"/>
  `),
  'watermark-image': tile('#0F766E', `
    <rect x="7" y="9" width="26" height="22" stroke="#FFFFFF" stroke-width="1.8"/>
    <path d="M11 26L29 14" stroke="#AAE6F0" stroke-width="3.6"/>
    <circle cx="28" cy="25" r="2.5" fill="#FFFFFF"/>
  `),
  'fill-pdf-form': tile('#1E40AF', `
    <rect x="9" y="7" width="22" height="26" stroke="#FFFFFF" stroke-width="1.8"/>
    <path d="M14 13h11m-11 6h11m-11 6h4m3 0 2 2 4-5" stroke="#FFFFFF" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
  `),
  'flatten-pdf': tile('#334155', `
    <path d="M10 8h14l6 6v18H10z" stroke="#FFFFFF" stroke-width="1.8"/>
    <path d="M24 8v6h6M15 26h10" stroke="#FFFFFF" stroke-width="1.8"/>
    <path d="M20 16v7m-3-3 3 3 3-3" stroke="#AAE6F0" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
  `),
  'redact-pdf': tile('#172554', `
    <rect x="9" y="7" width="22" height="26" stroke="#FFFFFF" stroke-width="1.8"/>
    <path d="M14 13h12m-12 14h12" stroke="#FFFFFF" stroke-width="1.8"/>
    <path d="M12 20h16" stroke="#AAE6F0" stroke-width="5"/>
  `),
  'pdf-ocr': tile('#1E40AF', `
    <path d="M9 14V9h5m12 0h5v5m0 12v5h-5m-12 0H9v-5" stroke="#FFFFFF" stroke-width="1.8"/>
    <path d="M13 16h14m-14 5h14m-14 5h9" stroke="#AAE6F0" stroke-width="1.8"/>
  `),
  'sign-pdf': tile('#9333EA', `
    <rect x="8" y="7" width="24" height="26" stroke="#FFFFFF" stroke-width="1.8"/>
    <path d="M12 24c2-4 4-4 5 0s3 2 5-1l5-7" stroke="#FFFFFF" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M12 28h16" stroke="#E9D5FF" stroke-width="1.6" stroke-linecap="round"/>
  `),
  'protect-pdf': tile('#B91C1C', `
    <rect x="10" y="18" width="20" height="14" fill="#FFFFFF"/>
    <path d="M14 18v-4a6 6 0 0 1 12 0v4" stroke="#FFFFFF" stroke-width="2"/>
    <circle cx="20" cy="24" r="2" fill="#B91C1C"/>
    <path d="M20 26v3" stroke="#B91C1C" stroke-width="1.8" stroke-linecap="round"/>
  `),
  'unlock-pdf': tile('#059669', `
    <rect x="10" y="18" width="20" height="14" fill="#FFFFFF"/>
    <path d="M14 18v-4a6 6 0 0 1 11.4-2.5" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round"/>
    <path d="M16 25l3 3 5-5" stroke="#059669" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
  `),
  'pdf-viewer': tile('#1D4ED8', `
    <rect x="8" y="7" width="20" height="26" stroke="#FFFFFF" stroke-width="1.8"/>
    <path d="M12 13h10M12 18h8" stroke="#FFFFFF" stroke-width="1.6" stroke-linecap="round"/>
    <circle cx="25" cy="25" r="6" fill="#051C2C" stroke="#FFFFFF" stroke-width="1.8"/>
    <path d="M29.5 29.5L34 34" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round"/>
  `),
  'images-to-pdf': tile('#C2410C', `
    <rect x="6" y="10" width="16" height="16" stroke="#FFFFFF" stroke-width="1.8"/>
    <circle cx="11" cy="15" r="1.5" fill="#FFFFFF"/>
    <path d="M8 23l4-4 3 2 4-4" stroke="#FFFFFF" stroke-width="1.5" stroke-linecap="round"/>
    <rect x="18" y="16" width="16" height="16" fill="#FFFFFF"/>
    <text x="26" y="27" text-anchor="middle" fill="#C2410C" font-family="system-ui,sans-serif" font-size="8" font-weight="800">PDF</text>
  `),
  'scan-to-pdf': tile('#051C2C', `
    <path d="M8 14V8h6M26 8h6v6M8 26v6h6M26 32h6v-6" stroke="#AAE6F0" stroke-width="2" stroke-linecap="round"/>
    <rect x="13" y="12" width="14" height="16" fill="#FFFFFF"/>
    <path d="M16 17h8M16 21h8M16 25h5" stroke="#051C2C" stroke-width="1.6" stroke-linecap="round"/>
  `),
  'resize-image': tile('#2251FF', `
    <rect x="7" y="7" width="26" height="26" stroke="#FFFFFF" stroke-width="1.6" stroke-dasharray="3 2"/>
    <rect x="7" y="17" width="16" height="16" fill="#FFFFFF"/>
    <path d="M22 18l8-8m-5 0h5v5" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
  `),
  'bulk-resize-images': tile('#4F46E5', `
    <rect x="7" y="7" width="16" height="16" stroke="#FFFFFF" stroke-width="1.6"/>
    <rect x="12" y="12" width="16" height="16" stroke="#FFFFFF" stroke-width="1.6" fill="#4F46E5"/>
    <rect x="17" y="17" width="16" height="16" fill="#FFFFFF"/>
    <path d="M21 25h8M25 21v8" stroke="#4F46E5" stroke-width="1.8" stroke-linecap="round"/>
  `),
  'flip-image': tile('#0284C7', `
    <path d="M20 7v26" stroke="#AAE6F0" stroke-width="1.8" stroke-dasharray="3 2"/>
    <path d="M8 27L16 12v15H8Z" fill="#FFFFFF"/>
    <path d="M32 27L24 12v15h8Z" stroke="#FFFFFF" stroke-width="1.8" stroke-linejoin="round"/>
  `),
  'remove-image-background': tile('#7C3AED', `
    <rect x="7" y="7" width="13" height="13" fill="#FFFFFF" opacity="0.28"/>
    <rect x="20" y="20" width="13" height="13" fill="#FFFFFF" opacity="0.28"/>
    <rect x="20" y="7" width="13" height="13" fill="#FFFFFF" opacity="0.1"/>
    <rect x="7" y="20" width="13" height="13" fill="#FFFFFF" opacity="0.1"/>
    <circle cx="20" cy="16" r="4.5" fill="#FFFFFF"/>
    <path d="M12 31a8 8 0 0 1 16 0Z" fill="#FFFFFF"/>
  `),
  'upscale-image': tile('#2251FF', `
    <rect x="7" y="19" width="14" height="14" stroke="#FFFFFF" stroke-width="1.8"/>
    <path d="M21 19l11-11m-6 0h6v6" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M13 9l1 3 3 1-3 1-1 3-1-3-3-1 3-1 1-3Z" fill="#AAE6F0"/>
  `),
  'blur-faces': tile('#334155', `
    <circle cx="20" cy="18" r="10" stroke="#FFFFFF" stroke-width="1.8"/>
    <rect x="14" y="14" width="4" height="4" fill="#FFFFFF"/>
    <rect x="18" y="18" width="4" height="4" fill="#FFFFFF"/>
    <rect x="22" y="14" width="4" height="4" fill="#FFFFFF"/>
    <rect x="14" y="20" width="4" height="3" fill="#AAE6F0"/>
    <rect x="22" y="20" width="4" height="3" fill="#AAE6F0"/>
  `),
  'photo-editor': tile('#0F766E', `
    <path d="M10 13h20M10 20h20M10 27h20" stroke="#FFFFFF" stroke-width="1.8" stroke-linecap="round"/>
    <circle cx="15" cy="13" r="3" fill="#AAE6F0"/>
    <circle cx="25" cy="20" r="3" fill="#FFFFFF"/>
    <circle cx="17" cy="27" r="3" fill="#AAE6F0"/>
  `),
  // 'POWERPOINT' (10 chars) overflows the pair-icon label box, so the deck
  // tools use the 'PPT' family shorthand at the pair template's 7.2px size.
  'powerpoint-to-pdf': pairIcon('ppt', 'pdf'),
  'pdf-to-powerpoint': pairIcon('pdf', 'ppt'),
};

const only = new Set(process.argv.slice(2));
const defSlugs = readdirSync(defsDir).sort();
// Workbench-suite tools are registered from src/tools/suite/registry.ts rather
// than as definition folders; collect their slugs so every catalog tool icon
// exists (app cards render /icons/tools/<slug>.svg unconditionally).
const registryPath = join(process.cwd(), 'src/tools/suite/registry.ts');
const registrySlugs = [...new Set(
  [...readFileSyncSafe(registryPath).matchAll(/slug:\s*'([^']+)'/g)].map((m) => m[1]),
)];
function readFileSyncSafe(path) {
  try { return readFileSync(path, 'utf8'); } catch { return ''; }
}
const slugs = [...new Set([...defSlugs, ...registrySlugs])].sort()
  .filter((slug) => only.size === 0 || only.has(slug));

const fallbackPalette = ['#2251FF', '#051C2C', '#0F766E', '#7C3AED', '#C2410C', '#9B2C6D', '#0369A1', '#217346'];
function initialsTile(slug) {
  const words = slug.split('-').filter(Boolean);
  const initials = words.slice(0, 2).map((w) => w[0].toUpperCase()).join('') || 'SM';
  let hash = 0;
  for (const ch of slug) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  const bg = fallbackPalette[hash % fallbackPalette.length];
  return tile(bg, `
    <rect x="6" y="6" width="28" height="28" fill="none" stroke="#FFFFFF" stroke-opacity="0.35"/>
    <text x="20" y="27" text-anchor="middle" fill="#FFFFFF" font-family="system-ui,-apple-system,sans-serif" font-size="15" font-weight="700" letter-spacing="0.04em">${initials}</text>
  `);
}
let count = 0;

for (const slug of slugs) {
  let svg = customIcons[slug];
  if (!svg) {
    const match = slug.match(/^([a-z0-9]+)-to-([a-z0-9]+)$/);
    svg = match ? pairIcon(match[1], match[2]) : initialsTile(slug);
  }
  writeFileSync(join(outDir, `${slug}.svg`), svg);
  count += 1;
}

console.log(`Generated ${count} tool icons in ${outDir}`);
