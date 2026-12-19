import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
const ROOT = '/Users/sai/Documents/Scribbleminds';
const CORPUS = path.join(ROOT, '.scratch/pdf-edge-corpus/files');
const OUT = path.join(ROOT, '.scratch/pdf-audit/pdf-version');
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await ctx.newPage();
const logs = [];
page.on('console', (m) => { if (m.type() === 'error') logs.push(`console.error: ${m.text()}`); });
page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));
const out = {};

await page.goto('http://127.0.0.1:4361/app/pdf-version/');
// Choose file label opens the native chooser
const chooserPromise = page.waitForEvent('filechooser', { timeout: 5000 }).catch(() => null);
await page.locator('.wb-drop-choose').first().click();
const chooser = await chooserPromise;
out.chooseFileOpensChooser = Boolean(chooser);
if (chooser) await chooser.setFiles(path.join(CORPUS, 'one-page.pdf'));
await page.locator('.wb-table').waitFor({ timeout: 20000 });
out.afterChooser = (await page.locator('.wb-table tr').allInnerTexts()).slice(0, 3);

// Drag & drop a PDF onto the workspace drop zone
await page.goto('http://127.0.0.1:4361/app/pdf-version/');
const b64 = fs.readFileSync(path.join(CORPUS, 'images.pdf')).toString('base64');
const dropSel = '[data-wb-drop]';
await page.evaluate(({ b64, dropSel }) => {
  const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  const file = new File([bytes], 'images.pdf', { type: 'application/pdf' });
  const dt = new DataTransfer();
  dt.items.add(file);
  const target = document.querySelector(dropSel);
  for (const type of ['dragover', 'drop']) {
    target.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt }));
  }
}, { b64, dropSel });
await page.waitForTimeout(3000);
out.afterDrop = (await page.locator('.wb-table tr').allInnerTexts().catch(() => [])).slice(0, 3);
out.dropError = await page.locator('[data-wb-error]').innerText().catch(() => '');

// Tail-linearized fixture screenshot for evidence
await page.goto('http://127.0.0.1:4361/app/pdf-version/');
await page.locator('input[type=file]').first().setInputFiles(path.join(OUT, 'fixtures/tail-linearized.pdf'));
await page.locator('.wb-table').waitFor({ timeout: 20000 });
await page.waitForTimeout(600);
out.tailRows = (await page.locator('.wb-table tr').allInnerTexts()).map((r) => r.replace(/\t/g, ' | '));
out.tailMeta = await page.locator('[data-wb-meta]').innerText();
await page.screenshot({ path: path.join(OUT, 'shots', 'tail-linearized-desktop.png'), fullPage: true });

out.logs = logs;
console.log(JSON.stringify(out, null, 2));
await browser.close();
