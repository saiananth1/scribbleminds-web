import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';
import { PDFDocument } from 'pdf-lib';
import { inflateSync } from 'node:zlib';
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage();
await page.goto('http://127.0.0.1:4361/app/pdf-booklet/');
await page.locator('input[type=file]').first().setInputFiles('.scratch/pdf-edge-corpus/files/rotated.pdf');
await page.waitForTimeout(1500);
await page.locator('[data-run]:visible, [data-wb-run]:visible').first().click();
const link = page.locator('a[download]').first();
await link.waitFor({ timeout: 60000 });
const [d] = await Promise.all([page.waitForEvent('download'), link.click()]);
const doc = await PDFDocument.load(await readFile(await d.path()));
for (const [i, p] of doc.getPages().entries()) {
  const raw = p.node.Contents();
  const streams = raw && 'asArray' in raw ? raw.asArray() : [raw];
  let text = '';
  for (const ref of streams) {
    const s = ref && doc.context.lookup(ref);
    if (s && 'getContents' in s) { const raw = s.getContents(); try { text += new TextDecoder('latin1').decode(inflateSync(raw)); } catch { text += new TextDecoder('latin1').decode(raw); } }
  }
  console.log('--- sheet', i + 1, '---');
  console.log(text.slice(0, 500));
}
await browser.close();
