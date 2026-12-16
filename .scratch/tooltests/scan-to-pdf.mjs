import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  await t.page.waitForTimeout(800);

  const h = (await t.heading()) || '';
  t.note(`heading=${h}`);
  t.assert(/scan to pdf/i.test(h), `heading is Scan to PDF: ${h}`);

  const body0 = await t.page.evaluate(() => document.body.innerText || '');
  t.assert(/Choose images/i.test(body0), 'Choose images control present');
  t.assert(/Use camera/i.test(body0), 'Use camera control present (camera capture entry point)');
  t.assert(/Save scanned PDF/i.test(body0), 'Save scanned PDF primary action present in copy/flow');

  // Primary real use case: assemble a 2-page scan from existing photos (upload path).
  // Headless camera is unavailable, but the workspace allows file input feeding the same page list.
  let uploaded = false;
  try {
    await t.upload('[data-picker]', ['sample.png', 'photo.jpg']);
    uploaded = true;
    t.note('uploaded via [data-picker] sample.png+photo.jpg');
  } catch (e) {
    t.note(`[data-picker] upload failed: ${String(e).slice(0, 200)}; trying uploadFirst`);
    try {
      await t.uploadFirst(['sample.png', 'photo.jpg']);
      uploaded = true;
    } catch (e2) {
      t.note(`uploadFirst also failed: ${String(e2).slice(0, 300)}`);
    }
  }
  t.assert(uploaded, 'uploaded two scanned-page fixtures (sample.png, photo.jpg)');

  // Poll until page list reflects OUR inputs (avoid waitSettled false-positive on placeholder)
  let listText = '';
  let statusText = '';
  for (let i = 0; i < 30; i++) {
    listText = await t.page.evaluate(() => {
      const list = document.querySelector('[data-list]');
      const status = document.querySelector('[data-status]');
      statusText = status ? status.textContent || '' : '';
      return list ? list.textContent || '' : '';
    }).catch(() => '');
    statusText = await t.page.evaluate(() => document.querySelector('[data-status]')?.textContent || '').catch(() => '');
    if (/sample\.png/.test(listText) && /photo\.jpg/.test(listText)) break;
    await t.page.waitForTimeout(500);
  }
  t.note(`listText=${listText.slice(0, 300)} status=${statusText}`);
  t.assert(/sample\.png/.test(listText), 'page list contains sample.png as page 1');
  t.assert(/photo\.jpg/.test(listText), 'page list contains photo.jpg as page 2');
  t.assert(/2\s+image|2 image|selected/i.test(statusText + listText) || (/sample\.png/.test(listText) && /photo\.jpg/.test(listText)), 'status/list reflects 2 selected images');

  // Custom actions (NOT just Try sample): rotate first page 90° and set US Letter paper
  let rotated = false;
  try {
    const rotateBtn = t.page.getByRole('button', { name: /Rotate right/i }).first();
    if (await rotateBtn.count()) {
      await rotateBtn.click({ timeout: 5000 });
      await t.page.waitForTimeout(600);
      rotated = true;
    }
  } catch (e) {
    t.note(`rotate failed (non-fatal): ${String(e).slice(0, 200)}`);
  }
  const afterRotate = await t.page.evaluate(() => document.querySelector('[data-list]')?.textContent || '').catch(() => '');
  t.note(`afterRotate list=${afterRotate.slice(0, 300)} rotatedAttempt=${rotated}`);
  if (rotated) {
    t.assert(/90°|\+90|90deg/i.test(afterRotate), 'first page shows +90° rotation after Rotate right');
  }

  let paperSet = false;
  try {
    const paper = t.page.locator('[data-paper]').first();
    if (await paper.count()) {
      await paper.selectOption('letter');
      const v = await paper.inputValue().catch(() => '');
      paperSet = v === 'letter';
      t.note(`paper value=${v}`);
    }
  } catch (e) {
    t.note(`paper select failed: ${String(e).slice(0, 200)}`);
  }
  t.assert(paperSet, 'custom paper size set to US Letter (letter)');

  // Run primary action
  const errBefore = await t.errorText().catch(() => '');
  t.note(`errorBeforeRun=${errBefore}`);
  await t.clickButton(/Save scanned PDF/i);
  t.note('clicked Save scanned PDF');

  // Poll for ready/download link reflecting this run
  let ready = false;
  let downloadLinkText = '';
  let finalStatus = '';
  let finalError = '';
  for (let i = 0; i < 60; i++) {
    finalStatus = await t.page.evaluate(() => document.querySelector('[data-status]')?.textContent || '').catch(() => '');
    finalError = await t.page.evaluate(() => document.querySelector('[data-error]')?.textContent || '').catch(() => '');
    const dl = t.page.getByRole('link', { name: /Download PDF/i }).first();
    const dlCount = await dl.count().catch(() => 0);
    if (dlCount) {
      downloadLinkText = (await dl.textContent().catch(() => '')) || '';
      const vis = await dl.isVisible().catch(() => false);
      if (vis) { ready = true; break; }
    }
    if (/Your PDF is ready/i.test(finalStatus)) { ready = true; break; }
    if (finalError && i > 4) { t.note(`error during run: ${finalError}`); break; }
    await t.page.waitForTimeout(500);
  }
  t.note(`finalStatus=${finalStatus} finalError=${finalError} downloadLink=${downloadLinkText}`);
  t.assert(!finalError, `no error after Save scanned PDF${finalError ? ': ' + finalError : ''}`);
  t.assert(/Your PDF is ready to download/i.test(finalStatus), `status says Your PDF is ready to download: ${finalStatus}`);
  t.assert(ready, 'download link appeared after Save scanned PDF');

  const clicked = await t.clickDownloadLink(/Download PDF/i);
  t.assert(clicked, 'clicked Download PDF link');
  await t.page.waitForTimeout(800);

  const saved = await t.saveDownloads();
  t.note(`savedDownloads=${JSON.stringify(saved)}`);
  t.assert(saved.length >= 1, 'download captured via saveDownloads');
  if (saved.length) {
    const d = saved[0];
    t.assert(d.bytes > 1000, `download non-empty bytes=${d.bytes}`);
    t.assert(d.magic === 'pdf', `download magic is pdf (magic=${d.magic})`);
    t.assert(/scan\.pdf$/i.test(d.name), `download filename is scan.pdf (${d.name})`);

    // Semantic check on saved file: %PDF header, EOF, and page count if parsable in plain text
    try {
      const dest = path.join(process.cwd(), '.scratch', 'downloads', 'scan-to-pdf', d.name);
      if (fs.existsSync(dest)) {
        const buf = fs.readFileSync(dest);
        const txt = buf.toString('latin1');
        t.assert(txt.startsWith('%PDF'), 'saved file starts with %PDF');
        t.assert(txt.includes('%%EOF'), 'saved PDF has %%EOF trailer');
        const countMatch = txt.match(/\/Count\s+(\d+)/);
        const pageTypeCount = (txt.match(/\/Type\s*\/Page(?![a-zA-Zs])/g) || []).length;
        t.note(`pdf plain-text checks: /Count=${countMatch?.[1]} /Type/Page occurrences=${pageTypeCount} bytes=${buf.length}`);
        // Only assert page-count when the generator exposes it plainly; pdf-lib usually does.
        if (countMatch) t.assert(countMatch[1] === '2', `PDF /Count is 2 pages for our 2 images (got ${countMatch[1]})`);
        else if (pageTypeCount) t.assert(pageTypeCount >= 2, `PDF has >=2 page objects (got ${pageTypeCount})`);
        else t.note('page count not plainly readable (possibly compressed) - relying on ready status + 2-page list before run');
      }
    } catch (e) {
      t.note(`saved-file semantic check exception: ${String(e).slice(0, 200)}`);
    }
  }

  // Camera note: headless camera unavailable, but upload path exercised same assembly engine.
  const hasCameraBtn = await t.page.getByRole('button', { name: /Use camera/i }).count().catch(() => 0);
  t.note(`Use camera button count after run=${hasCameraBtn}; headless camera not exercised, upload assembly path verified`);
  t.assert(hasCameraBtn >= 1, 'Use camera button present for real customers (headless camera itself unavailable)');

  await t.screenshot().catch(() => {});
}
