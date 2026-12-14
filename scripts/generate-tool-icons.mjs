// Run node scripts/generate-tool-icons.mjs [slug ...] to refresh the static assets.
// Lucide paths are bundled at generation time. See public/licenses/lucide-LICENSE.txt.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { symbols } from './tool-symbols.mjs';

const outDir = 'public/icons/tools';
const lucide = 'node_modules/lucide-static';
const palette = {
  blue: ['#204EBB', '#508AFF', '#DDEAFF'],
  green: ['#00674F', '#28C99B', '#D6F9EA'],
  red: ['#B82F42', '#FF6D70', '#FFE3E6'],
  purple: ['#6436B9', '#A582FF', '#EEE6FF'],
  orange: ['#AC4910', '#FFA535', '#FFF0CF'],
  teal: ['#006881', '#34CBDA', '#D7F7FC'],
  pink: ['#A62367', '#F870AC', '#FFE1F0'],
  indigo: ['#4239BE', '#8189FF', '#E5E8FF'],
};
const ink = '#172C56';
const line = (d, stroke = ink, width = 2) => `<path d="${d}" stroke="${stroke}" stroke-width="${width}"/>`;
const shape = (d, fill, stroke = ink) => `<path d="${d}" fill="${fill}" stroke="${stroke}"/>`;
const rect = (x, y, w, h, r, fill, stroke = ink) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" stroke="${stroke}"/>`;

function glyph(name, color, size, x, y, width = 2) {
  const source = readFileSync(join(lucide, 'icons', name + '.svg'), 'utf8');
  const body = source
    .split(/<svg[^>]*>/)[1]
    .split('</svg>')[0]
    .trim()
    .replace(/\s*\n\s*/g, '');
  return `<g transform="translate(${x} ${y}) scale(${size / 24})" stroke="${color}" stroke-width="${width}">${body}</g>`;
}

// A folded sheet and a separate, saturated action mark stay readable at rail size.
function page(tone = 'blue') {
  const [dark, mid, light] = palette[tone];
  return (
    shape('M11 4h15l10 10v24q0 3-3 3H11q-3 0-3-3V7q0-3 3-3Z', light, dark) +
    shape('M26 4v8q0 2 2 2h8Z', mid, dark) +
    line('M14 16h6m-6 6h14m-14 6h7', dark, 2.5)
  );
}

function badge(symbol, tone) {
  const [dark, mid] = palette[tone];
  return rect(23, 23, 22, 22, 6, mid, dark) + glyph(symbol, '#142348', 17, 25.5, 25.5, 2.6);
}

function photo() {
  return (
    rect(4, 7, 36, 32, 5, '#fff') +
    rect(8, 11, 28, 23, 2, '#BFE9FF', 'none') +
    '<circle cx="28" cy="17" r="3.5" fill="#FFBB36"/>' +
    shape('M8 30l8-10 7 8 5-5 8 8v3H8Z', '#46D3A8', '#176560')
  );
}

const art = {
  'merge-pdf': () =>
    rect(4, 5, 22, 30, 3, '#98BDFF', '#204EBB') +
    rect(12, 11, 23, 31, 3, '#E8F2FF', '#204EBB') +
    line('M18 18h11M18 24h8M18 30h3', '#204EBB', 2.4) +
    rect(25, 24, 20, 20, 6, '#3462F3', '#204EBB') +
    line('M35 29v10m-5-5h10', 'white', 2.7),
  'compress-pdf': () => page('red') + badge('minimize-2', 'orange'),
  'resize-image': () => photo() + badge('move-diagonal', 'green'),
  'word-count': () =>
    rect(5, 5, 33, 36, 5, '#ECE5FF', '#5839AA') +
    line('M12 17v-4h19v4m-9.5-4v15m-5 0h10', '#5839AA', 3) +
    badge('hash', 'purple'),
  'split-pdf': () =>
    rect(4, 6, 29, 35, 4, '#EBE5FF', '#6238BB') +
    '<path d="M5 23h23" stroke="#6339BD" stroke-dasharray="3 4"/>' +
    glyph('scissors', ink, 28, 18, 9, 2.2),
  'json-formatter': () =>
    rect(3, 6, 42, 36, 6, '#E3EEFF', '#194990') +
    shape('M3 16v-4a6 6 0 0 1 6-6h30a6 6 0 0 1 6 6v4Z', '#69A0FF', '#194990') +
    line('M9 11h.2m5 0h.2m5 0h.2', ink, 3) +
    glyph('braces', '#1446C0', 22, 13, 18, 2.6),
  'qr-generator': () =>
    rect(5, 5, 38, 38, 7, '#D4F9F4', '#07786D') + glyph('qr-code', '#07534E', 30, 9, 9, 2.2),
  'edit-pdf': () =>
    page('blue') + shape('M22 42l2-8 15-15 6 6-15 15Z', '#FFCA4B') + line('M36 22l6 6M24 34l6 6'),
  'compress-image': () => photo() + badge('minimize-2', 'orange'),
  'password-generator': () =>
    shape('M5 9 21 3l16 6v11q0 14-16 22Q5 34 5 20Z', '#AEF4D5', '#07765E') +
    glyph('check', '#006854', 21, 10, 11, 3) +
    badge('key-round', 'orange'),
  'crop-image': () => photo() + badge('crop', 'green'),
  'images-to-pdf': () => photo() + formatLabel('pdf'),
  'csv-to-json': () =>
    rect(4, 6, 32, 35, 4, '#C9F4ED', '#006756') +
    line('M4 16h32M4 25h19M4 33h19M14 16v25M25 16v6', '#086D60') +
    badge('braces', 'purple'),
  'redact-pdf': () => page('red') + rect(12, 20, 27, 6, 1, ink, 'none') + rect(12, 30, 20, 6, 1, ink, 'none'),
  'rotate-pdf-pages': () => page('teal') + badge('rotate-cw', 'teal'),
  'organize-pdf': () =>
    ['#AAC6FF', '#FFCF54', '#53DAB3', '#BEAAFF']
      .map((c, i) => rect(5 + 21 * (i % 2), 4 + 21 * Math.floor(i / 2), 16, 18, 3, c))
      .join(''),
  'crop-pdf-pages': () => page('orange') + badge('crop', 'orange'),
  'extract-pdf-pages': () => page('purple') + badge('arrow-up-right', 'teal'),
  'extract-pdf-images': () => page('blue') + '<g transform="translate(16 17) scale(.73)">' + photo() + '</g>',
  'sign-pdf': () => page('purple') + glyph('signature', ink, 30, 16, 17, 2.3),
  'protect-pdf': () => page('red') + badge('lock', 'orange'),
  'unlock-pdf': () => page('teal') + badge('lock-open', 'green'),
  'pdf-converter': () => page('blue') + badge('arrow-right-left', 'purple'),
};

const formatTone = {
  pdf: 'red',
  pdfa: 'red',
  png: 'green',
  jpg: 'orange',
  webp: 'teal',
  avif: 'purple',
  tiff: 'indigo',
  gif: 'pink',
  excel: 'green',
  csv: 'green',
  word: 'blue',
  powerpoint: 'orange',
};
const abbreviations = { powerpoint: 'PPT', excel: 'XLS', word: 'DOC', markdown: 'MD', text: 'TXT' };
function formatLabel(format) {
  const label = abbreviations[format] ?? format.toUpperCase();
  const [color] = palette[formatTone[format] ?? 'blue'];
  return (
    rect(12, 26, 34, 18, 4, color, 'white') +
    `<text x="29" y="39" font-family="Arial,sans-serif" font-size="${label.length > 3 ? 10 : 12}" text-anchor="middle" fill="white" stroke="none" font-weight="bold">${label}</text>`
  );
}

function pair(from, to) {
  const [dark, , light] = palette[formatTone[from] ?? 'blue'];
  const label = abbreviations[from] ?? from.toUpperCase();
  return (
    rect(3, 4, 34, 26, 4, light, dark) +
    `<text x="20" y="18" font-family="Arial,sans-serif" font-size="${label.length > 3 ? 10 : 12}" text-anchor="middle" fill="${dark}" stroke="none" font-weight="bold">${label}</text>` +
    line('M3 34v3q0 2 2 2h4m-3-3 3 3-3 3', ink, 2.2) +
    formatLabel(to)
  );
}

function symbolIcon({ tone, symbol }) {
  const [dark, mid, light] = palette[tone];
  return (
    rect(4, 6, 40, 39, 11, mid, 'none') +
    rect(4, 3, 40, 39, 11, light, 'none') +
    glyph(symbol, dark, 28, 10, 8.5, 1.95)
  );
}

function draw(slug) {
  if (art[slug]) return art[slug]();
  if (symbols.has(slug)) return symbolIcon(symbols.get(slug));
  const pairMatch = slug.match(/^([a-z0-9]+)-to-([a-z0-9]+)$/);
  if (pairMatch) return pair(pairMatch[1], pairMatch[2]);
  throw new Error(`Assign an icon to ${slug} in scripts/tool-symbols.mjs`);
}

const registry = readFileSync('src/tools/suite/registry.ts', 'utf8');
const catalog = new Set([
  ...readdirSync('src/tools/definitions', { withFileTypes: true }).filter(entry => entry.isDirectory()).map(entry => entry.name),
  ...Array.from(registry.matchAll(/slug:\s*'([^']+)'/g), (m) => m[1]),
]);
const only = process.argv.slice(2).filter((arg) => !arg.startsWith('--'));
const check = process.argv.includes('--check');
const slugs = only.length ? only : [...catalog];
const assets = slugs.map((slug) => {
  if (!catalog.has(slug)) throw new Error('Unknown tool ' + slug);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" fill="none" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">
  ${draw(slug)}
</svg>\n`;
  return [join(outDir, slug + '.svg'), svg];
});
assets.push(['public/licenses/lucide-LICENSE.txt', readFileSync(join(lucide, 'LICENSE'), 'utf8')]);
mkdirSync(outDir, { recursive: true });
for (const [path, body] of assets) {
  if (!check) writeFileSync(path, body);
  else if (readFileSync(path, 'utf8') !== body) throw new Error('Stale asset ' + path);
}
console.log(`${check ? 'Verified' : 'Generated'} ${slugs.length} tool icons.`);
