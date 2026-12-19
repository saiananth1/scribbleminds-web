import { chromium } from 'playwright';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import fs from 'node:fs';

const BASE = 'http://127.0.0.1:4361';
const OUT = '.scratch/pdf-audit/pdf-duplicate';
const INPUT = '.scratch/pdf-audit/pdf-change-password/simple-3p-oldpass.pdf';

async function texts(file, password) {
  try {
    const task = getDocument({ data: new Uint8Array(fs.readFileSync(file)), useSystemFonts: true, ...(password ? { password } : {}) });
    const pdf = await task.promise;
    const pages = [];
    for (let i = 1; i <= pdf.numPages; i += 1) {
      const c = await (await pdf.getPage(i)).getTextContent();
      pages.push(c.items.filter((x) => 'str' in x).map((x) => x.str).join(' ').replace(/\s+/g, ' ').trim());
    }
    await task.destroy();
    return { ok: true, pages };
  } catch (e) {
    return { ok: false, name: e.name, message: e.message };
  }
}

console.log('INPUT with oldpass123:', JSON.stringify(await texts(INPUT, 'oldpass123')));

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const page = await context.newPage();
const logs = [];
page.on('console', (m) => { if (m.type() === 'error') logs.push(m.text()); });
page.on('pageerror', (e) => logs.push(e.message));
await page.goto(`${BASE}/pdf-tools/pdf-duplicate/`);
await page.locator('input[type=file]').setInputFiles(INPUT);
await page.waitForTimeout(300);
await page.locator('[data-wb-run]').click();
const outcome = await Promise.race([
  page.waitForSelector('[data-wb-meta]:not([hidden])', { timeout: 90000 }).then(() => 'success'),
  page.waitForSelector('[data-wb-error]:not([hidden])', { timeout: 90000 }).then(() => 'error'),
]).catch(() => 'timeout');
console.log('outcome:', outcome, 'meta:', JSON.stringify(await page.locator('[data-wb-meta]').textContent()), 'err:', JSON.stringify(await page.locator('[data-wb-error]').textContent()), 'status:', JSON.stringify(await page.locator('[data-wb-status]').textContent()));
if (outcome !== 'success') { await page.screenshot({ path: `${OUT}/shots/encrypted-with-content-result.png`, fullPage: true }); await browser.close(); process.exit(0); }
const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('[data-wb-actions] a').first().click()]);
const saved = `${OUT}/downloads/encrypted-simple-3p-duplicate.pdf`;
await dl.saveAs(saved);
console.log('download:', dl.suggestedFilename());
await page.screenshot({ path: `${OUT}/shots/encrypted-with-content-result.png`, fullPage: true });
await browser.close();

const bytes = fs.readFileSync(saved);
console.log('OUTPUT has /Encrypt:', bytes.toString('latin1').includes('/Encrypt'));
console.log('OUTPUT without password:', JSON.stringify(await texts(saved)));
console.log('OUTPUT with oldpass123:', JSON.stringify(await texts(saved, 'oldpass123')));
console.log('console logs:', JSON.stringify(logs));
