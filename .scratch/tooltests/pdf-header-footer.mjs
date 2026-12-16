import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

export default async function run(t) {
  await t.goto();
  await t.page.waitForTimeout(800);

  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(/Header/i.test(h) && /Footer/i.test(h), `heading mentions Header & Footer: ${h}`);

  const bodyText = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/Choose PDF/i.test(bodyText), 'Choose PDF file control visible');
  t.assert(/Header label/i.test(bodyText), 'Header label control visible');
  t.assert(/Add Header\/Footer/i.test(bodyText), 'Add Header/Footer primary action visible');

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, `file input present (count=${fileCount})`);

  // Primary real use case with OWN realistic input: upload fixture PDF (2 pages)
  // and stamp a customer-specific running header (NOT the default CONFIDENTIAL).
  const CUSTOM_HEADER = 'ACME Legal - Confidential Draft 2026';
  await t.uploadFirst(['sample.pdf']);
  await t.page.waitForTimeout(600);
  t.note('uploaded sample.pdf');

  // Fill header text via named field `text` (harness fill by name attr)
  let filled = '';
  try {
    await t.fill('text', CUSTOM_HEADER);
    filled = await t.page.locator('input[name="text"], textarea[name="text"]').first().inputValue().catch(() => '');
  } catch (e) {
    t.note(`fill text via name failed: ${e.message}, trying fallback`);
    await t.fillFirstInput(CUSTOM_HEADER).catch(() => {});
    filled = await t.page.locator('input[name="text"], textarea[name="text"]').first().inputValue().catch(() => '');
  }
  t.note(`header field value: ${filled}`);
  t.assert(filled === CUSTOM_HEADER, `custom header text filled (value=${filled})`);
  t.assert(filled !== 'CONFIDENTIAL', 'custom header differs from default CONFIDENTIAL');

  const afterUpload = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/sample\.pdf/i.test(afterUpload), 'uploaded filename sample.pdf shown in UI');

  // Run the tool the way a customer would
  await t.clickButton(/Add Header\/Footer/i);
  // NOTE: harness waitSettled returns immediately on the placeholder output text
  // ("Enter input or click Try sample..."), so poll ourselves for the real result:
  // a download link or "Stamped 2 page(s)" meta (or a visible error).
  let settled = { kind: 'timeout', output: '' };
  for (let i = 0; i < 90; i++) {
    await t.page.waitForTimeout(500);
    const errNow = await t.errorText().catch(() => '');
    if (errNow) { settled = { kind: 'error', error: errNow, output: '' }; break; }
    const probe = await t.page.evaluate(() => {
      const outEl = document.querySelector('[data-wb-output]');
      const out = outEl ? (outEl.textContent || '').trim() : '';
      const hasDl = [...document.querySelectorAll('a')].some((a) => /download/i.test(a.textContent || '') && ((a).hasAttribute('download') || (a.getAttribute('href') || '').startsWith('blob:')));
      return { out, hasDl };
    }).catch(() => ({ out: '', hasDl: false }));
    if (probe.hasDl || /Stamped \d+ page/i.test(probe.out)) {
      settled = { kind: 'output', output: probe.out };
      break;
    }
    if (i === 10 || i === 30 || i === 60) {
      const snap = await t.page.locator('body').innerText().catch(() => '');
      t.note(`poll i=${i} out=${probe.out.slice(0, 200)} hasDl=${probe.hasDl} bodyTail=${snap.slice(-500).replace(/\s+/g, ' ')}`);
    }
  }
  t.note(`settled: ${settled.kind} output=${(settled.output || '').slice(0, 300)}${settled.kind === 'error' ? ' err=' + settled.error : ''}`);
  t.assert(settled.kind === 'output', `tool produced output (kind=${settled.kind}${settled.kind === 'error' ? ' err=' + settled.error : ''})`);

  const err = await t.errorText().catch(() => '');
  t.assert(!err, `no tool error after stamp${err ? ': ' + err : ''}`);

  const out = (await t.page.evaluate(() => {
    const el = document.querySelector('[data-wb-output]');
    return el ? (el.textContent || '').trim() : '';
  }).catch(() => '')) || settled.output || '';
  t.note(`output text: ${out.slice(0, 400)}`);
  // Meta "Stamped 2 page(s)." renders in the Output panel body (above the
  // placeholder preview), not inside [data-wb-output] — search whole body.
  const bodyAfter = await t.page.locator('body').innerText().catch(() => '');
  t.note(`body contains Stamped: ${/Stamped 2 page/i.test(bodyAfter)}`);
  // sample.pdf has 2 pages, implementation meta: Stamped 2 page(s).
  t.assert(/Stamped 2 page/i.test(bodyAfter), `output meta says Stamped 2 pages (body search): ${bodyAfter.slice(bodyAfter.indexOf('Stamped'), bodyAfter.indexOf('Stamped') + 60)}`);

  const hasDownload = await t.page.evaluate(() => {
    return [...document.querySelectorAll('a')].some((a) => /download/i.test(a.textContent || '') && ((a).hasAttribute('download') || (a.getAttribute('href') || '').startsWith('blob:')));
  }).catch(() => false);
  t.assert(hasDownload, 'download link present after run');

  const clicked = await t.clickDownloadLink();
  t.assert(clicked, 'download link clickable');

  const saved = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, 'download captured via clickDownloadLink+saveDownloads');
  t.assert(saved.some((d) => d.bytes > 0), 'download non-empty');
  t.assert(saved.some((d) => d.magic === 'pdf'), `download magic is pdf (${saved.map((d) => d.magic).join(',')})`);
  t.assert(saved.some((d) => /header-footer/i.test(d.name)), `download filename contains header-footer (${saved.map((d) => d.name).join(',')})`);
  t.assert(saved.some((d) => d.bytes > 500), `download size plausible >500 bytes (${saved.map((d) => d.bytes).join(',')})`);

  // Semantic verification: stamped PDF contains BOTH original page text
  // AND the custom header text on the pages. Search latin1 direct, and
  // also inflate any FlateDecode streams (pdf-lib may compress).
  const pdfDl = saved.find((d) => d.magic === 'pdf') || saved[0];
  if (pdfDl) {
    const dest = path.join(process.cwd(), '.scratch', 'downloads', 'pdf-header-footer', pdfDl.name);
    const buf = fs.readFileSync(dest);
    let hay = buf.toString('latin1');
    // Try inflating stream...endstream blocks and appending decompressed text
    try {
      const marker = Buffer.from('stream\n', 'latin1');
      const endMarker = Buffer.from('\nendstream', 'latin1');
      let idx = 0;
      let inflatedText = '';
      while (true) {
        const s = buf.indexOf(marker, idx);
        if (s < 0) break;
        const dataStart = s + marker.length;
        const e = buf.indexOf(endMarker, dataStart);
        if (e < 0) break;
        const chunk = buf.subarray(dataStart, e);
        try { inflatedText += zlib.inflateSync(chunk).toString('latin1') + '\n'; } catch { /* not flate */ }
        idx = e + endMarker.length;
      }
      if (inflatedText) hay += '\n' + inflatedText;
      t.note(`haystack length=${hay.length} inflated=${inflatedText.length}`);
    } catch (e) {
      t.note(`inflate scan failed: ${e.message}`);
    }
    t.assert(hay.includes('Scribbleminds sample page one'), 'stamped PDF contains original page-one text');
    t.assert(hay.includes('Scribbleminds sample page two'), 'stamped PDF contains original page-two text');
    // pdf-lib drawText encodes the stamped string as a hex Tj string, e.g.
    // <41434D4520...> Tj (= "ACME Legal - ..."). Decode every hex Tj operand
    // in the (inflated) content streams and search the decoded text.
    let decoded = '';
    for (const m of hay.matchAll(/<([0-9a-fA-F\s]+)>\s*Tj/g)) {
      const hex = m[1].replace(/\s+/g, '');
      if (hex.length % 2 === 0) {
        let s = '';
        for (let i = 0; i < hex.length; i += 2) s += String.fromCharCode(parseInt(hex.slice(i, i + 2), 16));
        decoded += s + '\n';
      }
    }
    t.note(`decoded hex Tj strings: ${decoded.replace(/\n/g, ' | ').slice(0, 400)}`);
    t.assert(decoded.includes(CUSTOM_HEADER), `stamped PDF contains custom header "${CUSTOM_HEADER}" (hex-decoded)`);
    // Header must appear on every page: sample.pdf has 2 pages => >=2 stamps.
    const occurrences = decoded.split(CUSTOM_HEADER).length - 1;
    t.note(`custom header occurrences in decoded PDF text: ${occurrences}`);
    t.assert(occurrences >= 2, `custom header stamped on every page >=2 times (occurrences=${occurrences})`);
  }
}
