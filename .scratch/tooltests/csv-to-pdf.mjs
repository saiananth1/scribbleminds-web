import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

export default async function run(t) {
  await t.goto();
  const h = ((await t.heading()) || '').trim();
  t.note(`heading: ${h}`);
  t.assert(/csv\s+to\s+pdf/i.test(h), `heading mentions CSV to PDF: "${h}"`);

  const body0 = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/Choose CSV/i.test(body0), 'page shows Choose CSV control');
  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, `file input present (count=${fileCount})`);
  const accept = await t.page.locator('input[type="file"]').first().getAttribute('accept').catch(() => '');
  t.note(`file accept: ${accept}`);
  t.assert(/\.csv/i.test(accept || ''), 'file input accepts .csv');

  // Primary button is a submit button in DOM; its accessible role may only
  // become available/enabled after a file is selected (observed live), so
  // verify DOM presence now and role-button presence after upload below.
  const submitCount = await t.page.locator('button[type="submit"]').filter({ hasText: /Convert CSV to PDF/i }).count();
  t.assert(submitCount > 0, `primary "Convert CSV to PDF" submit button present in DOM (count=${submitCount})`);

  // PRIMARY custom use case: realistic Q-sales CSV typed/uploaded by customer,
  // with a unique sentinel product and a quoted comma cell.
  const customName = 'custom-csv-to-pdf-qa7741.csv';
  const customPath = path.join(process.cwd(), '.scratch', 'fixtures', customName);
  const csv = [
    'Product,Region,Units,RevenueUSD',
    '"Falcon, Pro Widget",Southwest,275,9075',
    'Quokka Trail Mix 418,Northwest,132,3960',
    'ZebraLantern-7741,Northeast,98,4410',
    'Pioneer Lantern Deluxe,WestCentral,64,2688',
    '',
  ].join('\n');
  fs.mkdirSync(path.dirname(customPath), { recursive: true });
  fs.writeFileSync(customPath, csv);
  t.note(`custom CSV written: ${customPath}`);

  await t.uploadFirst([customPath]);
  await t.page.waitForTimeout(400);

  // Poll until file label reflects OUR file (not placeholder/default)
  let labelSeen = false;
  for (let i = 0; i < 12; i++) {
    const b = await t.page.locator('body').innerText().catch(() => '');
    if (b.includes(customName)) { labelSeen = true; break; }
    await t.page.waitForTimeout(400);
  }
  t.assert(labelSeen, `file label shows custom uploaded file ${customName}`);

  // Run the way a customer would: click primary action after upload.
  // Poll for the role-button to become available (it was count=0 before upload in probe).
  let runBtnCount = 0;
  for (let i = 0; i < 20; i++) {
    runBtnCount = await t.page.getByRole('button', { name: /Convert CSV to PDF/i }).count();
    if (runBtnCount > 0) break;
    await t.page.waitForTimeout(500);
  }
  t.assert(runBtnCount > 0, `primary "Convert CSV to PDF" button available after upload (count=${runBtnCount})`);
  t.note(`runBtnCount after upload poll=${runBtnCount}`);
  if (runBtnCount > 0) {
    await t.clickButton(/Convert CSV to PDF/);
  } else {
    // Fallback: submit button in DOM
    await t.page.locator('button[type="submit"]').filter({ hasText: /Convert CSV to PDF/i }).first().click();
  }

  // Poll until output reflects OUR custom input: download link for our filename
  const expectedPdf = customName.replace(/\.csv$/i, '.pdf');
  let downloadReady = false;
  let lastBody = '';
  for (let i = 0; i < 60; i++) {
    lastBody = await t.page.locator('body').innerText().catch(() => '');
    const errNow = typeof t.errorText === 'function' ? await t.errorText().catch(() => '') : '';
    if (errNow) { t.note(`error during poll: ${errNow}`); break; }
    if (lastBody.includes(expectedPdf) && /Download/i.test(lastBody)) { downloadReady = true; break; }
    await t.page.waitForTimeout(500);
  }
  t.note(`downloadReady=${downloadReady} bodySnippet=${lastBody.slice(0, 600).replace(/\n/g, ' | ')}`);
  const err = typeof t.errorText === 'function' ? await t.errorText().catch(() => '') : '';
  t.assert(!err, `no tool error after conversion${err ? ': ' + err : ''}`);
  t.assert(downloadReady, `output download link for custom file (${expectedPdf}) appeared`);

  const clicked = await t.clickDownloadLink(new RegExp(expectedPdf.replace('.', '\\.'), 'i'));
  t.note(`clickDownloadLink returned: ${clicked}`);
  if (!clicked) await t.clickDownloadLink();
  const saved = await t.saveDownloads();
  t.note(`saved downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, 'download captured via clickDownloadLink/saveDownloads');
  if (!saved.length) return;

  const pdf = saved.find((d) => /7741\.pdf$/i.test(d.name)) || saved[0];
  t.assert(pdf.bytes > 500, `download non-empty (${pdf.bytes} bytes)`);
  t.assert(pdf.magic === 'pdf', `download magic is pdf (got ${pdf.magic}, name=${pdf.name})`);
  t.assert(pdf.name === expectedPdf, `download filename is ${expectedPdf} (got ${pdf.name})`);

  // Semantic check: inflate FlateDecode streams and decode hex/literal Tj text
  try {
    const filePath = path.join(process.cwd(), '.scratch', 'downloads', 'csv-to-pdf', pdf.name);
    const buf = fs.readFileSync(filePath);
    t.assert(buf.subarray(0, 4).toString() === '%PDF', 'PDF file starts with %PDF header');
    let inflated = '';
    let pos = 0;
    while (true) {
      const sIdx = buf.indexOf('stream', pos);
      if (sIdx < 0) break;
      let start = sIdx + 6;
      if (buf[start] === 13) start++;
      if (buf[start] === 10) start++;
      const eIdx = buf.indexOf('endstream', start);
      if (eIdx < 0) break;
      let rawStream = buf.subarray(start, eIdx);
      while (rawStream.length && (rawStream[rawStream.length - 1] === 10 || rawStream[rawStream.length - 1] === 13)) {
        rawStream = rawStream.subarray(0, rawStream.length - 1);
      }
      try { inflated += zlib.inflateSync(rawStream).toString('latin1') + '\n'; } catch { /* not flate */ }
      pos = eIdx + 9;
    }
    let decoded = '';
    for (const m of inflated.matchAll(/<([0-9A-Fa-f\s]+)>\s*Tj/g)) {
      const hex = m[1].replace(/\s/g, '');
      for (let i = 0; i + 1 < hex.length; i += 2) decoded += String.fromCharCode(parseInt(hex.slice(i, i + 2), 16));
      decoded += '\n';
    }
    // literal-string Tj fallback: (...) Tj
    for (const m of inflated.matchAll(/\(((?:\\.|[^()\\])*)\)\s*Tj/g)) {
      decoded += m[1].replace(/\\(.)/g, '$1') + '\n';
    }
    // TJ arrays fallback
    for (const m of inflated.matchAll(/\[([^\]]*)\]\s*TJ/g)) {
      for (const hm of m[1].matchAll(/<([0-9A-Fa-f\s]+)>/g)) {
        const hex = hm[1].replace(/\s/g, '');
        for (let i = 0; i + 1 < hex.length; i += 2) decoded += String.fromCharCode(parseInt(hex.slice(i, i + 2), 16));
      }
      for (const lm of m[1].matchAll(/\(((?:\\.|[^()\\])*)\)/g)) decoded += lm[1].replace(/\\(.)/g, '$1');
      decoded += '\n';
    }
    t.note(`decoded PDF text: ${decoded.replace(/\n/g, ' | ')}`);
    const allText = buf.toString('latin1') + '\n' + inflated + '\n' + decoded;
    t.assert(decoded.includes('Product'), 'PDF contains header cell "Product"');
    t.assert(decoded.includes('RevenueUSD'), 'PDF contains header cell "RevenueUSD"');
    t.assert(decoded.includes('Falcon, Pro Widget'), 'PDF contains quoted-comma cell "Falcon, Pro Widget" as one cell');
    t.assert(decoded.includes('Southwest'), 'PDF contains region "Southwest" from custom CSV');
    t.assert(decoded.includes('9075'), 'PDF contains revenue value 9075 for Falcon row');
    t.assert(decoded.includes('Quokka Trail Mix 418'), 'PDF contains custom product "Quokka Trail Mix 418"');
    t.assert(decoded.includes('ZebraLantern-7741'), 'PDF contains sentinel product "ZebraLantern-7741"');
    t.assert(decoded.includes('4410'), 'PDF contains revenue value 4410 for ZebraLantern row');
    t.assert(decoded.includes('Pioneer Lantern Deluxe'), 'PDF contains "Pioneer Lantern Deluxe" row');
    t.assert(!decoded.includes('Alice') && !allText.includes('Alice, A.'), 'PDF does not contain fixture/sample Alice values (custom input confirmed)');
  } catch (e) {
    t.note(`semantic PDF read failed: ${e.message}`);
    t.assert(false, `could not read/verify PDF content: ${e.message}`);
  }
}
