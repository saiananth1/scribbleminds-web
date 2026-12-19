// Preview overlay bounds on rotated / mixed-size corpus pages: the overlay must
// stay inside each rendered page sheet (the tool claims rotation-aware previews).
import { chromium } from 'playwright';

const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:4361';
const CORPUS = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const browser = await chromium.launch();
for (const name of ['rotated.pdf', 'mixed-sizes.pdf', 'blank-mixed.pdf']) {
  for (const viewport of [{ width: 1440, height: 1000 }, { width: 390, height: 844 }]) {
    const page = await browser.newPage({ viewport });
    await page.goto(`${BASE}/app/watermark-pdf/`, { waitUntil: 'networkidle' });
    await page.locator('input[type=file]').setInputFiles(`${CORPUS}/${name}`);
    await page.waitForFunction(() => document.querySelector('[data-generic-preview] .preview-paper'), null, { timeout: 25000 });
    await page.locator('input[name=text]').fill('CONFIDENTIAL DRAFT');
    await page.waitForTimeout(700);
    const rows = await page.evaluate(() => [...document.querySelectorAll('[data-generic-preview] .preview-paper')].map((paper) => {
      const label = paper.querySelector('[data-watermark-preview] text, [data-watermark-preview] g');
      const pr = paper.getBoundingClientRect();
      const lr = label?.getBoundingClientRect();
      return {
        page: paper.dataset.pageNumber, size: [paper.dataset.width, paper.dataset.height],
        rendered: [Math.round(pr.width), Math.round(pr.height)],
        inside: lr ? lr.left >= pr.left - 1 && lr.right <= pr.right + 1 && lr.top >= pr.top - 1 && lr.bottom <= pr.bottom + 1 : null,
        label: lr ? [Math.round(lr.left - pr.left), Math.round(lr.top - pr.top), Math.round(lr.width), Math.round(lr.height)] : null,
      };
    }));
    console.log(name, `${viewport.width}x${viewport.height}`, JSON.stringify(rows));
    await page.screenshot({ path: `/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/watermark-pdf/shots/preview-${name.replace('.pdf', '')}-${viewport.width}.png`, fullPage: false });
    await page.close();
  }
}
await browser.close();
