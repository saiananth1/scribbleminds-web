import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const BASE = 'http://127.0.0.1:4361';
const CORPUS = '.scratch/pdf-edge-corpus/files';
const OUT = '.scratch/pdf-audit/pdf-n-up/out';
fs.mkdirSync(OUT, { recursive: true });

const PDF_FIXTURES = [
  'simple-3p.pdf', 'mixed-sizes.pdf', 'rotated.pdf', 'images.pdf', 'tables.pdf',
  'acroform.pdf', 'attachment.pdf', 'scanned.pdf', 'one-page.pdf', 'twelve-pages.pdf',
  'sixty-pages.pdf', 'blank-mixed.pdf', 'corrupt.pdf', 'zero-byte.pdf', 'not-a-pdf.pdf', 'protected.pdf',
];
const EXTRA_INVALID = ['bom.csv', 'unicode.txt', 'rich.html', 'complex.md'];
const only = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const fixtures = only.length ? only : [...PDF_FIXTURES, ...EXTRA_INVALID];

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const results = [];

for (const fixture of fixtures) {
  for (const perPage of ['2', '4']) {
    const page = await context.newPage();
    const logs = [];
    page.on('console', (m) => { if (m.type() === 'error') logs.push(`[console.error] ${m.text()}`); });
    page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
    page.on('requestfailed', (r) => logs.push(`[requestfailed] ${r.url()} ${r.failure()?.errorText}`));
    const record = { fixture, perPage, meta: '', error: '', download: null, logs };
    try {
      await page.goto(`${BASE}/app/pdf-n-up/`, { waitUntil: 'networkidle' });
      const form = page.locator('form[data-wb-slug="pdf-n-up"]');
      await form.locator('input[type=file]').setInputFiles(path.join(CORPUS, fixture));
      await page.waitForTimeout(600);
      const stage = await form.getAttribute('data-wb-stage');
      record.stageAfterPick = stage;
      if (stage === 'workspace') {
        await form.locator('select#wb-pdf-n-up-perPage').selectOption(perPage);
        await form.locator('[data-wb-run]').click();
        // wait for result link or error
        const deadline = Date.now() + 180000;
        let done = false;
        while (Date.now() < deadline) {
          const link = form.locator('[data-wb-actions] a');
          const err = (await form.locator('[data-wb-error]').textContent().catch(() => '')) || '';
          if (await link.count()) { done = true; break; }
          if (err.trim()) { done = true; break; }
          await page.waitForTimeout(250);
        }
        record.meta = ((await form.locator('[data-wb-meta]').textContent().catch(() => '')) || '').trim();
        record.error = ((await form.locator('[data-wb-error]').textContent().catch(() => '')) || '').trim();
        const link = form.locator('[data-wb-actions] a').first();
        if (await link.count()) {
          const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
          const target = path.join(OUT, `${fixture.replace(/\.[^.]+$/, '')}-${perPage}up.pdf`);
          await download.saveAs(target);
          record.download = target;
          record.downloadName = download.suggestedFilename();
        }
        record.timedOut = !done;
      } else {
        record.error = ((await form.locator('[data-wb-error]').textContent().catch(() => '')) || '').trim();
        record.pageText = ((await form.locator('[data-wb-pages]').textContent().catch(() => '')) || '').trim().slice(0, 120);
      }
      await page.screenshot({ path: `.scratch/pdf-audit/pdf-n-up/run-${fixture.replace(/\.[^.]+$/, '')}-${perPage}up.png` });
    } catch (e) {
      record.harnessError = e.message;
    }
    results.push(record);
    console.log(`${fixture} ${perPage}-up | stage=${record.stageAfterPick} meta="${record.meta}" error="${record.error}" download=${record.download ? path.basename(record.download) : 'none'} logs=${logs.length}`);
    await page.close();
  }
}

fs.writeFileSync('.scratch/pdf-audit/pdf-n-up/results.json', JSON.stringify(results, null, 2));
await browser.close();
