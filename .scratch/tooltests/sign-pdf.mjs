import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

export default async function run(t) {
  await t.goto();
  const heading = (await t.heading()) || '';
  t.note(`heading: ${heading}`);
  t.assert(/Sign PDF/i.test(heading), `page heading is Sign PDF: ${heading}`);

  const chooseText = await t.page.locator('[data-choose]').textContent().catch(() => '');
  t.assert(/Choose PDF/i.test(chooseText || ''), `Choose PDF control present: ${chooseText}`);
  const fileInputCount = await t.page.locator('input[type="file"][data-picker]').count();
  t.assert(fileInputCount >= 1, 'PDF file input present');

  // Upload own fixture PDF (2 pages)
  const origPath = path.join(process.cwd(), '.scratch', 'fixtures', 'sample.pdf');
  const origBuf = fs.readFileSync(origPath);
  t.assert(origBuf.length > 0 && origBuf.subarray(0, 4).toString() === '%PDF', `original fixture is PDF ${origBuf.length} bytes`);
  await t.uploadFirst(['sample.pdf']);

  // Wait for workspace + name field + chip
  const page = t.page;
  await page.locator('[data-name]').waitFor({ state: 'visible', timeout: 20000 }).catch(() => {});
  // poll workspace visible
  let workspaceVisible = false;
  for (let i = 0; i < 40; i++) {
    workspaceVisible = await page.locator('[data-workspace]').evaluate((el) => !el.hidden && el.offsetParent !== null || getComputedStyle(el).display !== 'none').catch(() => false);
    const nameVisible = await page.locator('[data-name]').isVisible().catch(() => false);
    if (workspaceVisible && nameVisible) break;
    await page.waitForTimeout(500);
  }
  t.assert(workspaceVisible, 'workspace becomes visible after upload');
  const signBtnVisible = await page.getByRole('button', { name: /Sign PDF/i }).first().isVisible().catch(() => false);
  t.assert(signBtnVisible, 'Sign PDF button visible after upload');

  const positionBefore = (await page.locator('[data-sig-position]').textContent().catch(() => '')) || '';
  t.note(`position before placement: ${positionBefore}`);
  t.assert(/page 2 of 2/i.test(positionBefore), `initial placement on last page (2 of 2): ${positionBefore}`);

  // Type a custom signature (distinctive name)
  const customName = 'Alexandra Mercer';
  await page.locator('[data-name]').fill(customName);
  await page.waitForTimeout(300);
  const counter = (await page.locator('[data-name-count]').textContent().catch(() => '')) || '';
  t.assert(counter.trim() === `${customName.length}/80`, `name counter reflects custom name: ${counter} expected ${customName.length}/80`);

  // Choose blue ink (custom parameter change) — click the visible label like a customer
  await page.locator('label').filter({ hasText: 'Signing blue' }).first().click().catch(async () => {
    await page.locator('input[name="sig-color"][value="blue"]').evaluate((el) => el.click()).catch(() => {});
  });
  await page.waitForTimeout(300);
  const blueChecked = await page.locator('input[name="sig-color"][value="blue"]').isChecked().catch(() => false);
  t.assert(blueChecked, 'Signing blue colour selected');

  // Chip preview should show custom name
  let chipText = '';
  for (let i = 0; i < 20; i++) {
    chipText = (await page.locator('.sign-chip').textContent().catch(() => '')) || '';
    if (chipText.includes(customName)) break;
    await page.waitForTimeout(250);
  }
  t.assert(chipText.includes(customName), `signature chip preview shows custom name: ${chipText}`);

  // Place signature by clicking overlay away from chip (centre-right, lower area: ~55% x, 75% y)
  const overlay = page.locator('[data-overlay]');
  const box = await overlay.boundingBox().catch(() => null);
  t.assert(!!box && box.width > 0 && box.height > 0, `overlay has bounding box ${JSON.stringify(box)}`);
  if (box) {
    await overlay.click({ position: { x: Math.round(box.width * 0.55), y: Math.round(box.height * 0.75) } });
  }
  // Poll position text until it reflects new placement (bottom centre/right, page 2)
  let positionAfter = '';
  for (let i = 0; i < 30; i++) {
    positionAfter = (await page.locator('[data-sig-position]').textContent().catch(() => '')) || '';
    if (/page 2 of 2/i.test(positionAfter) && positionAfter !== positionBefore) break;
    if (/centre|right/i.test(positionAfter) && /bottom|middle/i.test(positionAfter)) break;
    await page.waitForTimeout(300);
  }
  t.note(`position after click-placement: ${positionAfter}`);
  t.assert(/page 2 of 2/i.test(positionAfter), `placement still on page 2 of 2 after click: ${positionAfter}`);
  t.assert(/bottom|middle/i.test(positionAfter), `placement zone moved by click (bottom/middle): ${positionAfter}`);

  // Sign
  await page.locator('[data-sign]').click();
  // Poll result
  let resultVisible = false;
  let summary = '', status = '', errText = '';
  for (let i = 0; i < 60; i++) {
    resultVisible = await page.locator('[data-result]').evaluate((el) => !el.hidden).catch(() => false);
    summary = (await page.locator('[data-summary]').textContent().catch(() => '')) || '';
    status = (await page.locator('[data-status]').textContent().catch(() => '')) || '';
    errText = (await page.locator('[data-error]').textContent().catch(() => '')) || '';
    if (resultVisible) break;
    if (errText) break;
    await page.waitForTimeout(500);
  }
  t.note(`resultVisible=${resultVisible} summary=${summary} status=${status} err=${errText}`);
  t.assert(!errText, `no signing error: ${errText}`);
  t.assert(resultVisible, 'result panel appears after Sign PDF');
  t.assert(/signed/i.test(summary) || /sample-signed/i.test(summary), `summary mentions signed output: ${summary}`);
  t.assert(/signed PDF is ready/i.test(status), `status confirms signed PDF ready: ${status}`);
  t.assert(/page 2/i.test(status), `status confirms signed on page 2: ${status}`);

  const dlHref = await page.locator('[data-download]').getAttribute('href').catch(() => null);
  t.assert(!!dlHref && dlHref.startsWith('blob:'), `download link is blob URL: ${dlHref ? dlHref.slice(0, 30) : dlHref}`);
  const dlName = await page.locator('[data-download]').getAttribute('download').catch(() => null);
  t.note(`download filename attr: ${dlName}`);
  t.assert(/signed\.pdf$/i.test(dlName || ''), `download filename ends -signed.pdf: ${dlName}`);

  const clicked = await t.clickDownloadLink(/Download PDF/i);
  t.assert(clicked, 'Download PDF link clicked');
  const saved = await t.saveDownloads();
  t.note(`saved downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length >= 1, `download captured via saveDownloads: ${JSON.stringify(saved)}`);
  if (saved.length) {
    const d = saved[0];
    t.assert(d.magic === 'pdf', `download magic is pdf: ${d.magic}`);
    t.assert(d.bytes > origBuf.length, `download non-empty and larger than original (${d.bytes} > ${origBuf.length})`);
    t.assert(/signed\.pdf$/i.test(d.name), `saved filename is signed pdf: ${d.name}`);

    const dlPath = path.join(process.cwd(), '.scratch', 'downloads', 'sign-pdf', d.name);
    if (fs.existsSync(dlPath)) {
      const buf = fs.readFileSync(dlPath);
      t.assert(buf.subarray(0, 4).toString() === '%PDF', 'downloaded file starts %PDF');
      t.assert(!buf.equals(origBuf), 'downloaded PDF bytes differ from original (changed)');
      // Semantic check: pdf-lib Flate-compresses the new content stream and
      // hex-encodes text (<416C6578... > Tj). Inflate real streams (not
      // 'endstream' matches) and decode hex strings back to text.
      let hay = buf.toString('latin1');
      try {
        const text = buf.toString('latin1');
        const re = /(?<![A-Za-z])stream\r?\n/g;
        let m;
        while ((m = re.exec(text)) !== null) {
          const start = m.index + m[0].length;
          const e = text.indexOf('endstream', start);
          if (e < 0) break;
          let c = buf.subarray(start, e);
          if (c[c.length - 1] === 10) c = c.subarray(0, c.length - 1);
          if (c[c.length - 1] === 13) c = c.subarray(0, c.length - 1);
          try {
            const inflated = zlib.inflateSync(c).toString('latin1');
            hay += '\n' + inflated;
            for (const hm of inflated.matchAll(/<([0-9A-Fa-f]+)>/g)) {
              let decoded = '';
              for (let i = 0; i + 1 < hm[1].length; i += 2) decoded += String.fromCharCode(parseInt(hm[1].slice(i, i + 2), 16));
              hay += '\n' + decoded;
            }
          } catch {}
          re.lastIndex = e + 9;
        }
      } catch (e) { t.note(`stream inflate search error: ${e}`); }
      const hasSignedBy = hay.includes(`Signed by ${customName}`);
      const hasName = hay.includes(customName);
      t.note(`pdf text search: SignedBy=${hasSignedBy} name=${hasName} hayLen=${hay.length}`);
      t.assert(hasSignedBy || hasName, `downloaded PDF content contains custom signature text '${customName}' (SignedBy=${hasSignedBy})`);
    } else {
      t.assert(false, `downloaded file exists at ${dlPath}`);
    }
  }
}
