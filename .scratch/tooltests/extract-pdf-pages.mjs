import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(/extract pdf pages/i.test(h), `heading is Extract PDF Pages: ${h}`);

  const bodyText = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/choose pdf|drop|upload/i.test(bodyText), 'page shows Choose PDF / upload control');
  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount >= 1, `file input present (count=${fileCount})`);

  // PRIMARY custom use case: upload our own 2-page fixture, select ONLY page 2
  await t.uploadFirst(['sample.pdf']);
  t.note('uploaded sample.pdf');

  // Poll until page checkboxes appear (reflects OUR uploaded file, not placeholder)
  let page2 = null;
  let page1 = null;
  for (let i = 0; i < 60; i++) {
    page1 = t.page.getByRole('checkbox', { name: 'Select page 1' });
    page2 = t.page.getByRole('checkbox', { name: 'Select page 2' });
    if ((await page2.count()) > 0 && (await page2.first().isVisible().catch(() => false))) break;
    const err = await t.errorText().catch(() => '');
    if (err) { t.note(`error while waiting thumbnails: ${err}`); break; }
    await t.page.waitForTimeout(500);
  }
  const c1 = await t.page.getByRole('checkbox', { name: 'Select page 1' }).count();
  const c2 = await t.page.getByRole('checkbox', { name: 'Select page 2' }).count();
  t.assert(c1 >= 1, `Select page 1 checkbox present (count=${c1})`);
  t.assert(c2 >= 1, `Select page 2 checkbox present (count=${c2})`);
  if (!c2) { t.assert(false, 'page 2 checkbox missing - cannot extract'); return; }

  // Customer action: click page 2 thumbnail/checkbox only
  await t.page.getByRole('checkbox', { name: 'Select page 2' }).first().check();
  await t.page.waitForTimeout(400);
  const checked2 = await t.page.getByRole('checkbox', { name: 'Select page 2' }).first().isChecked().catch(() => false);
  const checked1 = await t.page.getByRole('checkbox', { name: 'Select page 1' }).first().isChecked().catch(() => false);
  t.assert(checked2 === true, 'page 2 selected');
  t.assert(checked1 === false, 'page 1 NOT selected (custom selection)');

  // Run primary action
  await t.clickButton('Extract selected pages');
  t.note('clicked Extract selected pages');

  // Poll for Download PDF link reflecting this extraction
  let hasLink = false;
  for (let i = 0; i < 60; i++) {
    const links = t.page.getByRole('link', { name: /Download PDF/ });
    if ((await links.count()) > 0) { hasLink = true; break; }
    const err = await t.errorText().catch(() => '');
    if (err) { t.note(`error after extract: ${err}`); break; }
    await t.page.waitForTimeout(500);
  }
  const settledOutput = await t.outputText().catch(() => '');
  t.note(`outputText: ${(settledOutput || '').slice(0, 300)}`);
  t.assert(hasLink, 'Download PDF link appears after extraction');
  if (!hasLink) return;

  const clicked = await t.clickDownloadLink(/Download PDF/);
  t.assert(clicked, 'clicked Download PDF link');
  await t.page.waitForTimeout(1000);
  const saved = await t.saveDownloads();
  t.note(`saved downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length >= 1, 'download captured via saveDownloads');
  if (!saved.length) return;
  t.assert(saved[0].bytes > 0, `download non-empty bytes=${saved[0].bytes}`);
  t.assert(saved[0].magic === 'pdf', `download magic is pdf (got ${saved[0].magic}, name=${saved[0].name})`);

  // Semantic verification: extract text from downloaded PDF
  const dest = path.join(process.cwd(), '.scratch', 'downloads', 'extract-pdf-pages', saved[0].name);
  let texts = '';
  let method = '';
  try {
    const buf = fs.readFileSync(dest);
    const raw = buf.toString('latin1');
    if (raw.includes('Scribbleminds sample page two')) { texts = raw; method = 'raw-substring'; }
    // Try pdfjs for definitive text (content streams may be preserved raw too)
    try {
      const mod = await import('pdfjs-dist/legacy/build/pdf.mjs');
      const data = new Uint8Array(buf);
      const task = mod.getDocument({ data, useSystemFonts: true });
      const pdf = await task.promise;
      const pages = [];
      for (let i = 1; i <= pdf.numPages; i++) {
        const pg = await pdf.getPage(i);
        const content = await pg.getTextContent();
        pages.push(content.items.flatMap((it) => ('str' in it && it.str) ? [it.str] : []).join(''));
      }
      await task.destroy();
      texts = pages.join('\n');
      method = `pdfjs pages=${pages.length}`;
      t.note(`pdfjs pages text: ${JSON.stringify(pages)}`);
      t.assert(pages.length === 1, `extracted PDF has exactly 1 page (got ${pages.length})`);
    } catch (e) {
      t.note(`pdfjs parse unavailable (${String(e).slice(0,200)}), using ${method}`);
    }
  } catch (e) {
    t.note(`read downloaded file failed: ${String(e).slice(0,200)}`);
  }
  t.assert(/Scribbleminds sample page two/.test(texts), `output contains page two text via ${method}: ${texts.slice(0,200)}`);
  t.assert(!/Scribbleminds sample page one/.test(texts), 'output does NOT contain page one text (only page 2 extracted)');
}
