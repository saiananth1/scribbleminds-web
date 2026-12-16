import fs from 'node:fs';
import path from 'node:path';

const ATTACH_NAME = 'invoice-notes-9182.txt';
const ATTACH_CONTENT = 'ZEBRA-INVOICE-9182\nCustomer payment terms: Net 30, ref ALPHA-9182\n';

function writePdfWithAttachment(filePath) {
  const pageText = 'Invoice bundle with attached notes';
  const pageStream = `BT /F1 18 Tf 56 760 Td (${pageText}) Tj ET`;
  const objects = [
    `<< /Type /Catalog /Pages 2 0 R /Names << /EmbeddedFiles << /Names [(${ATTACH_NAME}) 6 0 R] >> >> >>`,
    '<< /Type /Pages /Kids [4 0 R] /Count 1 >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 5 0 R /Resources << /Font << /F1 3 0 R >> >> >>',
    `<< /Length ${pageStream.length} >>\nstream\n${pageStream}\nendstream`,
    `<< /Type /Filespec /F (${ATTACH_NAME}) /UF (${ATTACH_NAME}) /Desc (Customer invoice notes) /EF << /F 7 0 R /UF 7 0 R >> >>`,
    `<< /Type /EmbeddedFile /Subtype /text#2Fplain /Length ${Buffer.byteLength(ATTACH_CONTENT)} >>\nstream\n${ATTACH_CONTENT}endstream`,
  ];
  let out = '%PDF-1.4\n';
  const offsets = [0];
  objects.forEach((body, i) => {
    offsets.push(Buffer.byteLength(out));
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xrefPos = Buffer.byteLength(out);
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) out += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF`;
  fs.writeFileSync(filePath, out);
  return out;
}

async function pollFor(t, predicateSrc, timeout = 30000) {
  try {
    await t.page.waitForFunction(predicateSrc, null, { timeout });
    return true;
  } catch (e) {
    t.note(`poll timeout: ${String(e).slice(0, 200)}`);
    return false;
  }
}

async function pageStateText(t) {
  return t.page.evaluate(() => {
    const meta = document.querySelector('[data-wb-meta]');
    const out = document.querySelector('[data-wb-output]');
    const errEl = document.querySelector('[data-wb-error], [role="alert"], #tool-form-error');
    const err = errEl && !errEl.hidden ? (errEl.textContent || '').trim() : '';
    return {
      meta: meta ? (meta.textContent || '').trim() : '',
      output: out ? (out.textContent || '').trim() : '',
      error: err,
      body: (document.body?.textContent || '').slice(0, 3000),
    };
  }).catch(() => ({ meta: '', output: '', error: '', body: '' }));
}

export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`h1=${h}`);
  t.assert(/PDF Attachments/i.test(h), `heading names PDF Attachments: ${h}`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, `PDF file input present (count=${fileCount})`);

  const body1 = (await t.page.locator('body').textContent()) || '';
  t.assert(/embedded|attachment/i.test(body1), 'page copy mentions embedded attachments');
  const actionCount = await t.page.getByRole('button', { name: /PDF Attachments/i }).count();
  t.note(`action button count=${actionCount}; bodyHasChoosePDF=${/Choose PDF|Upload a PDF|PDF/i.test(body1)}`);
  t.assert(actionCount > 0, 'primary PDF Attachments action button present');

  // Custom realistic input: a real PDF carrying one embedded text attachment
  // with a unique marker the plain sample does not have.
  const customName = 'customer-invoice-9182.pdf';
  const customPath = path.join(t.fixtures, customName);
  const sourcePdf = writePdfWithAttachment(customPath);
  t.assert(sourcePdf.includes(ATTACH_NAME), 'custom fixture names the embedded attachment');
  t.assert(sourcePdf.includes('ZEBRA-INVOICE-9182'), 'custom fixture contains unique attachment marker');
  t.assert(sourcePdf.includes('ALPHA-9182'), 'custom fixture contains unique attachment reference');

  await t.uploadFirst(customPath);
  await t.page.waitForTimeout(600);
  const afterUpload = (await t.page.locator('body').textContent()) || '';
  t.assert(afterUpload.includes(customName), 'uploaded custom PDF filename shown in UI');

  await t.clickButton(/PDF Attachments/i);

  // Poll until the output reflects OUR custom attachment (waitSettled may
  // false-positive on placeholder text).
  const polled = await pollFor(t, () => {
    const meta = document.querySelector('[data-wb-meta]');
    const out = document.querySelector('[data-wb-output]');
    const txt = `${meta ? meta.textContent || '' : ''} ${out ? out.textContent || '' : ''}`;
    const errEl = document.querySelector('[data-wb-error]');
    const errTxt = errEl && !errEl.hidden ? (errEl.textContent || '').trim() : '';
    return /Extracted 1 embedded attachment/i.test(txt) || /invoice-notes-9182\.txt/i.test(txt) || errTxt.length > 0;
  });
  let state = await pageStateText(t);
  t.note(`after custom run polled=${polled} meta=${state.meta.slice(0, 300)} output=${state.output.slice(0, 500)} error=${state.error.slice(0, 200)}`);
  const combined = `${state.meta} ${state.output}`;
  t.assert(polled, 'tool produced its result (poll matched extracted-attachment output)');
  t.assert(/Extracted 1 embedded attachment/i.test(combined), 'output reports Extracted 1 embedded attachment(s)');
  t.assert(combined.includes(ATTACH_NAME), `output lists attachment ${ATTACH_NAME}`);
  t.assert(combined.includes(`${Buffer.byteLength(ATTACH_CONTENT)} bytes`), `output lists attachment size ${Buffer.byteLength(ATTACH_CONTENT)} bytes`);
  t.assert(!state.error, `no visible tool error${state.error ? ': ' + state.error : ''}`);

  // Enumerate download links before clicking.
  const links = await t.page.evaluate(() => {
    return [...document.querySelectorAll('a')]
      .filter((a) => /download/i.test(a.textContent || '') || a.hasAttribute('download') || (a.getAttribute('href') || '').startsWith('blob:'))
      .map((a) => ({ text: (a.textContent || '').trim().slice(0, 200), download: a.getAttribute('download') || '', href: (a.getAttribute('href') || '').slice(0, 60) }));
  }).catch(() => []);
  t.note(`download links=${JSON.stringify(links)}`);

  let clicked = await t.clickDownloadLink(new RegExp(ATTACH_NAME.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'));
  if (!clicked) clicked = await t.clickDownloadLink(/Download/i);
  if (!clicked && links.length) {
    const first = t.page.locator('a[download], a[href^="blob:"]').first();
    if (await first.count()) { await first.click().catch(() => {}); await t.page.waitForTimeout(800); clicked = true; }
  }
  t.assert(clicked, 'attachment download link clicked');
  await t.page.waitForTimeout(800);

  const saved = await t.saveDownloads();
  t.note(`downloads=${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, 'at least one download captured');
  if (!saved.length) return;
  const dl = saved.find((d) => d.name.includes('invoice-notes-9182')) || saved[0];
  t.assert(dl.bytes > 0, `download non-empty bytes=${dl.bytes}`);
  t.assert(/invoice-notes-9182\.txt$/i.test(dl.name || ''), `download named ${ATTACH_NAME}: ${dl.name}`);
  t.assert(dl.bytes === Buffer.byteLength(ATTACH_CONTENT), `download size equals embedded content (${dl.bytes} vs ${Buffer.byteLength(ATTACH_CONTENT)})`);

  const dlPath = path.join(process.cwd(), '.scratch', 'downloads', 'pdf-attachments', dl.name);
  const buf = fs.readFileSync(dlPath);
  const text = buf.toString('utf8');
  t.assert(text.includes('ZEBRA-INVOICE-9182'), 'downloaded attachment contains expected ZEBRA marker');
  t.assert(text.includes('Customer payment terms: Net 30, ref ALPHA-9182'), 'downloaded attachment contains expected payment line');
  t.note(`downloaded text=${JSON.stringify(text.slice(0, 200))}`);

  // Contrast case: a plain PDF with no attachments must say nothing was found,
  // proving the extraction above is attachment-driven, not a placeholder.
  await t.goto();
  await t.uploadFirst('sample.pdf');
  await t.page.waitForTimeout(600);
  await t.clickButton(/PDF Attachments/i);
  const polled2 = await pollFor(t, () => {
    const meta = document.querySelector('[data-wb-meta]');
    const out = document.querySelector('[data-wb-output]');
    const txt = `${meta ? meta.textContent || '' : ''} ${out ? out.textContent || '' : ''}`;
    const errEl = document.querySelector('[data-wb-error]');
    const errTxt = errEl && !errEl.hidden ? (errEl.textContent || '').trim() : '';
    return /No extractable embedded files/i.test(txt) || /No \/Filespec entries detected/i.test(txt) || errTxt.length > 0;
  });
  const state2 = await pageStateText(t);
  const combined2 = `${state2.meta} ${state2.output}`;
  t.note(`plain sample polled=${polled2} meta=${state2.meta.slice(0, 300)} output=${state2.output.slice(0, 500)} error=${state2.error.slice(0, 200)}`);
  t.assert(polled2, 'plain PDF produced its no-attachments result');
  t.assert(/No extractable embedded files|No \/Filespec entries detected/i.test(combined2), 'plain PDF correctly reports no embedded files found');
  t.assert(!/Extracted 1 embedded attachment/i.test(combined2), 'plain PDF does not falsely claim an extraction');
}
