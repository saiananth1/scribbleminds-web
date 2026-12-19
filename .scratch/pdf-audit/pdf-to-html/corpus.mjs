import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const base = 'http://127.0.0.1:4361';
const corpus = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const outDir = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-to-html';
const dlDir = path.join(outDir, 'downloads');
fs.mkdirSync(dlDir, { recursive: true });
const files = ['simple-3p.pdf','mixed-sizes.pdf','rotated.pdf','images.pdf','tables.pdf','acroform.pdf','attachment.pdf','scanned.pdf','one-page.pdf','twelve-pages.pdf','sixty-pages.pdf','blank-mixed.pdf','corrupt.pdf','zero-byte.pdf','not-a-pdf.pdf','protected.pdf'];
const only = process.argv[2] ? process.argv[2].split(',') : null;
const routes = process.argv[3] ? [process.argv[3]] : ['/app/pdf-to-html/', '/pdf-tools/pdf-to-html/'];

const browser = await chromium.launch();
const results = [];

for (const route of routes) {
  for (const name of files) {
    if (only && !only.includes(name.replace(/\.pdf$/, ''))) continue;
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    const logs = [];
    page.on('console', (m) => { if (m.type() === 'error') logs.push('console: ' + m.text()); });
    page.on('pageerror', (e) => logs.push('pageerror: ' + e.message));
    page.on('requestfailed', (r) => logs.push('requestfailed: ' + r.url() + ' ' + (r.failure()?.errorText ?? '')));
    page.on('dialog', async (d) => { logs.push('dialog: ' + d.message()); await d.dismiss(); });
    const rec = { route, file: name, phase: '', errorText: '', outputLen: 0, outputHead: '', pages: null, download: null, logs, ms: 0 };
    const t0 = Date.now();
    try {
      await page.goto(base + route, { waitUntil: 'networkidle', timeout: 30000 });
      await page.locator('input[type="file"]').setInputFiles(path.join(corpus, name));
      // wait until either Convert button visible or error shown
      let convertVisible = false;
      const deadline1 = Date.now() + 30000;
      while (Date.now() < deadline1) {
        convertVisible = await page.getByRole('button', { name: /Convert to HTML/i }).first().isVisible().catch(() => false);
        const err = (await page.locator('[data-wb-error]').innerText().catch(() => '') || '').trim();
        if (err) { rec.errorText = err; break; }
        if (convertVisible) break;
        await page.waitForTimeout(250);
      }
      rec.phase = convertVisible ? 'convert-visible' : (rec.errorText ? 'error-after-upload' : 'stuck-after-upload');
      if (convertVisible) {
        await page.getByRole('button', { name: /Convert to HTML/i }).first().click();
        const deadline2 = Date.now() + (name === 'sixty-pages.pdf' ? 90000 : 45000);
        while (Date.now() < deadline2) {
          const out = (await page.locator('[data-wb-output]').innerText().catch(() => '') || '').trim();
          const err = (await page.locator('[data-wb-error]').innerText().catch(() => '') || '').trim();
          if (out) { rec.phase = 'result'; rec.outputLen = out.length; rec.outputHead = out.slice(0, 300); break; }
          if (err) { rec.phase = 'error-after-convert'; rec.errorText = err; break; }
          await page.waitForTimeout(300);
        }
        if (rec.phase === 'convert-visible') rec.phase = 'timeout-after-convert';
      }
      if (rec.phase === 'result') {
        const m = /Page (\d+)/.exec(rec.outputHead);
        rec.pages = m ? Number(m[1]) : null;
        const anchor = page.locator('a[download]').first();
        if (await anchor.count()) {
          rec.downloadName = await anchor.getAttribute('download');
          const [dl] = await Promise.all([
            page.waitForEvent('download', { timeout: 8000 }).catch(() => null),
            anchor.click(),
          ]);
          if (dl) {
            const savePath = path.join(dlDir, `${route.includes('/app/') ? 'app' : 'landing'}--${name.replace(/\.pdf$/, '')}--${dl.suggestedFilename()}`);
            await dl.saveAs(savePath);
            const content = fs.readFileSync(savePath);
            rec.download = { name: dl.suggestedFilename(), bytes: content.length, saved: savePath, head: content.toString('utf8').slice(0, 150) };
          }
        }
      }
    } catch (e) {
      rec.phase = rec.phase || 'throw';
      rec.errorText = (rec.errorText ? rec.errorText + ' | ' : '') + 'THROW ' + e.message.split('\n')[0];
    }
    rec.ms = Date.now() - t0;
    results.push(rec);
    console.log(`[${route}] ${name}: phase=${rec.phase} pages=${rec.pages} outLen=${rec.outputLen} dl=${rec.download ? rec.download.name + '(' + rec.download.bytes + 'B)' : '-'} err=${JSON.stringify(rec.errorText).slice(0, 300)} logs=${logs.length} ${rec.ms}ms`);
    if (rec.phase === 'error-after-convert' || rec.phase === 'error-after-upload') {
      await page.screenshot({ path: path.join(outDir, `error-${route.includes('/app/') ? 'app' : 'landing'}-${name.replace(/\.pdf$/, '')}.png`) }).catch(() => {});
    }
    await page.close();
  }
}
fs.writeFileSync(path.join(outDir, 'corpus-report.json'), JSON.stringify(results, null, 2));
await browser.close();
