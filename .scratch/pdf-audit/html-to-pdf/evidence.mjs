import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
import { OUT } from './harness.mjs';

const actual = fs.readFileSync(path.join(OUT, 'unicode-mix-extraction.txt'), 'utf8').trim();
const expected = 'Unicode Mix Привет · Москва · مرحبا · สวัสดี · Tiếng Việt · Café · ₹1,250 · ₺420 Line after unicode.';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1100, height: 260 } });
await page.setContent(`<body style="font:16px/1.6 monospace;padding:24px">
<h2 style="font-family:system-ui">pdf.js text extraction from unicode-mix.pdf</h2>
<p><b>Expected (source text):</b><br>${expected}</p>
<p><b>Actual (extracted):</b><br>${actual}</p>
<p style="color:#b00"><b>Mismatch:</b> spaces inserted inside "Tiếng Việt" and between ₹/₺ and their amounts.</p>
</body>`);
await page.screenshot({ path: path.join(OUT, 'unicode-spacing-evidence.png'), fullPage: true });
await browser.close();
console.log('written');
