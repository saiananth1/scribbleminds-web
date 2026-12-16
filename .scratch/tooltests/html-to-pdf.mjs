import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

export default async function run(t) {
  const markerTitle = 'HarborReport7741';
  const markerBody = 'ZebraQuokka7741';
  const markerCity = 'LisbonHarbor9182';
  const fixtureName = 'custom-html-qa7741.html';
  const fixturePath = path.join(process.cwd(), '.scratch', 'fixtures', fixtureName);
  fs.mkdirSync(path.dirname(fixturePath), { recursive: true });
  const html = `<!doctype html><html><head><title>${markerTitle}</title><style>p{color:red}</style></head><body><h1>${markerBody} Invoice Summary</h1><p>Café summary for ${markerCity} billing.</p><ul><li>AlphaItem7741 ready</li><li>BetaItem9182 paid</li></ul><script>window.secretScriptShouldNotAppear=1</script></body></html>`;
  fs.writeFileSync(fixturePath, html, 'utf8');
  t.note(`custom fixture: ${fixturePath}`);

  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading: ${h.trim()}`);
  t.assert(/html\s+to\s+pdf/i.test(h), `heading mentions HTML to PDF: ${h.trim()}`);

  const bodyText0 = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/Choose HTML|Convert HTML to PDF|drop/i.test(bodyText0), 'page shows Choose HTML / Convert controls');
  const fileInputCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileInputCount > 0, 'file input present');

  await t.uploadFirst(fixtureName);
  await t.page.waitForTimeout(800);

  // Poll until workspace reflects our file and Convert button is usable
  let convertVisible = false;
  for (let i = 0; i < 30; i++) {
    const btn = t.page.getByRole('button', { name: 'Convert HTML to PDF' });
    if (await btn.count().catch(() => 0)) {
      const vis = await btn.first().isVisible().catch(() => false);
      const en = await btn.first().isEnabled().catch(() => false);
      if (vis && en) { convertVisible = true; break; }
    }
    const txt = await t.page.locator('body').innerText().catch(() => '');
    if (txt.includes(fixtureName) || txt.includes(markerTitle)) { /* convert may still be enabling */ }
    await t.page.waitForTimeout(500);
  }
  const afterUpload = await t.page.locator('body').innerText().catch(() => '');
  t.note(`after upload convertVisible=${convertVisible} showsFile=${afterUpload.includes(fixtureName)}`);
  t.assert(convertVisible, 'Convert HTML to PDF button visible/enabled after upload');
  t.assert(afterUpload.includes('custom-html-qa7741') || /ready|selected|1 file/i.test(afterUpload), 'page acknowledges selected custom file');

  await t.clickButton('Convert HTML to PDF');

  // Poll until Download link appears (avoid waitSettled false-positive on placeholder)
  let downloadReady = false;
  let errSeen = '';
  for (let i = 0; i < 60; i++) {
    errSeen = await t.errorText().catch(() => '');
    if (errSeen) break;
    const links = t.page.getByRole('link', { name: /Download/i });
    const cnt = await links.count().catch(() => 0);
    if (cnt > 0) {
      const href = await links.first().getAttribute('href').catch(() => '');
      const vis = await links.first().isVisible().catch(() => false);
      if (vis && (href || '').startsWith('blob:')) { downloadReady = true; break; }
      if (vis) { downloadReady = true; break; }
    }
    await t.page.waitForTimeout(500);
  }
  t.note(`downloadReady=${downloadReady} err=${errSeen}`);
  t.assert(!errSeen, `no tool error after convert${errSeen ? ': ' + errSeen : ''}`);
  t.assert(downloadReady, 'Download link appeared after Convert');

  const out = await t.page.evaluate(() => (document.querySelector('[data-wb-output]')?.textContent || '').trim()).catch(() => '');
  t.note(`output region: ${out.slice(0, 300)}`);

  const clicked = await t.clickDownloadLink(/Download/i);
  t.assert(clicked, 'clicked Download link');
  await t.page.waitForTimeout(1000);
  const saved = await t.saveDownloads();
  t.note(`saved downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, 'download captured via saveDownloads');
  t.assert(saved.some(d => d.magic === 'pdf'), 'download magic is pdf (%PDF)');
  t.assert(saved.every(d => d.bytes > 500), 'download non-empty >500 bytes');
  t.assert(saved.some(d => /\.pdf$/i.test(d.name)), 'download filename ends .pdf');

  // Semantic check: extract text from saved PDF (pdfjs if available, else flate streams)
  let pdfText = '';
  const pdfEntry = saved.find(d => /\.pdf$/i.test(d.name)) || saved[0];
  if (pdfEntry) {
    const p = path.join(process.cwd(), '.scratch', 'downloads', 'html-to-pdf', pdfEntry.name);
    const buf = fs.readFileSync(p);
    try {
      const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
      const task = pdfjs.getDocument({ data: new Uint8Array(buf), useSystemFonts: true });
      const pdf = await task.promise;
      const pages = [];
      for (let idx = 1; idx <= pdf.numPages; idx++) {
        const c = await (await pdf.getPage(idx)).getTextContent();
        pages.push(c.items.flatMap(it => 'str' in it && it.str.trim() ? [it.str] : []).join(' '));
      }
      pdfText = pages.join(' ');
      await task.destroy().catch(() => {});
      t.note(`pdfjs pages text: ${pdfText.slice(0, 400)}`);
    } catch (e) {
      t.note(`pdfjs extract failed, fallback inflate: ${String(e).slice(0, 200)}`);
      const raw = buf.toString('latin1');
      const parts = [raw];
      const re = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
      let m;
      while ((m = re.exec(raw))) {
        try { parts.push(zlib.inflateSync(Buffer.from(m[1], 'latin1')).toString('latin1')); } catch {}
      }
      pdfText = parts.join('\n');
      t.note(`fallback text sample: ${pdfText.slice(0, 400)}`);
    }
  }
  t.assert(pdfText.includes(markerTitle), `PDF text contains title ${markerTitle}`);
  t.assert(pdfText.includes(markerBody), `PDF text contains custom body marker ${markerBody}`);
  t.assert(pdfText.includes(markerCity), `PDF text contains custom city marker ${markerCity}`);
  t.assert(pdfText.includes('AlphaItem7741'), 'PDF text contains custom list item AlphaItem7741');
}
