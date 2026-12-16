import fs from 'node:fs';
import path from 'node:path';

function writePdfWithMetadata(filePath) {
  const pageText = 'Quarterly compensation review - staff only';
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [4 0 R] /Count 1 >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 5 0 R /Resources << /Font << /F1 3 0 R >> >> >>',
    `<< /Length ${`BT /F1 18 Tf 56 760 Td (${pageText}) Tj ET`.length} >>\nstream\nBT /F1 18 Tf 56 760 Td (${pageText}) Tj ET\nendstream`,
    '<< /Title (Confidential Compensation Review 7741) /Author (Priya Sharma QA7741) /Subject (Q4 Salary Bands 7741) /Keywords (confidential salary 7741) /Creator (SecretCreatorTool 7741) /Producer (SecretProducerTool 7741) >>',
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
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info 6 0 R >>\nstartxref\n${xrefPos}\n%%EOF`;
  fs.writeFileSync(filePath, out);
  return out;
}

export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`h1=${h}`);
  t.assert(/strip pdf metadata|remove.*metadata/i.test(h), `heading names metadata stripper: ${h}`);

  const bodyText = await t.page.locator('body').textContent();
  t.assert(/Scrub Metadata/i.test(bodyText || ''), 'primary Scrub Metadata action present');
  t.assert(/Choose PDF|Upload a PDF/i.test(bodyText || ''), 'PDF file input/label present');

  // Custom realistic input: a PDF carrying identifying metadata that must be scrubbed.
  const customName = 'confidential-comp-review-7741.pdf';
  const customPath = path.join(t.fixtures, customName);
  const sourcePdf = writePdfWithMetadata(customPath);
  t.assert(sourcePdf.includes('Priya Sharma QA7741'), 'custom fixture contains unique author before scrub');
  t.assert(sourcePdf.includes('Confidential Compensation Review 7741'), 'custom fixture contains unique title before scrub');

  await t.uploadFirst(customPath);
  await t.page.waitForTimeout(600);
  const afterUpload = await t.page.locator('body').textContent();
  t.assert((afterUpload || '').includes(customName), 'uploaded custom PDF filename shown in UI');

  await t.clickButton(/Scrub Metadata/i);
  // waitSettled() returns immediately on the placeholder text, so poll for the real result.
  let pollOut = '';
  try {
    await t.page.waitForFunction(() => {
      const meta = document.querySelector('[data-wb-meta]');
      const txt = meta ? (meta.textContent || '') : '';
      const hasLink = [...document.querySelectorAll('a')].some((a) => /clean\.pdf/i.test(a.textContent || ''));
      const errEl = document.querySelector('[data-wb-error]');
      const errTxt = errEl && !errEl.hidden ? (errEl.textContent || '').trim() : '';
      return /Cleared PDF metadata/i.test(txt) || hasLink || errTxt.length > 0;
    }, null, { timeout: 30000 });
    pollOut = await t.page.locator('[data-wb-meta]').textContent().catch(() => '');
  } catch (e) {
    pollOut = await t.page.locator('[data-wb-meta]').textContent().catch(() => '');
    t.note(`poll timeout: ${String(e).slice(0, 200)}`);
  }
  const settled = { kind: /Cleared PDF metadata/i.test(pollOut || '') ? 'output' : 'timeout', output: pollOut };
  t.note(`settled=${settled.kind} out=${(settled.output || '').slice(0, 200)}`);
  t.assert(settled.kind === 'output', `tool produced output (kind=${settled.kind})`);

  const outputText = settled.output || (await t.page.locator('[data-wb-meta]').textContent().catch(() => '')) || '';
  t.note(`output=${outputText}`);
  t.assert(/Cleared PDF metadata/i.test(outputText), 'output reports cleared metadata fields');
  t.assert(/1 page/.test(outputText), 'output reports 1 page preserved');

  const err = await t.page.evaluate(() => {
    const e = document.querySelector('[role="alert"], #tool-form-error, [data-wb-error]');
    return e ? (e.textContent || '').trim() : '';
  }).catch(() => '');
  t.assert(!err, `no visible tool error${err ? ': ' + err : ''}`);

  const clicked = await t.clickDownloadLink(/Download.*clean\.pdf/i);
  t.assert(clicked, 'clean PDF download link clicked');
  const saved = await t.saveDownloads();
  t.note(`downloads=${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, 'at least one download captured');
  if (!saved.length) return;
  t.assert(saved[0].bytes > 500, `download non-empty bytes=${saved[0]?.bytes}`);
  t.assert(saved[0].magic === 'pdf', `download magic is pdf (got ${saved[0]?.magic})`);
  t.assert(/clean\.pdf$/i.test(saved[0]?.name || ''), `download named *-clean.pdf: ${saved[0]?.name}`);

  // Semantic verification of the downloaded file.
  const dlPath = path.join(process.cwd(), '.scratch', 'downloads', 'pdf-remove-metadata', saved[0].name);
  const buf = fs.readFileSync(dlPath);
  const raw = buf.toString('latin1');
  t.assert(raw.startsWith('%PDF'), 'downloaded file starts with %PDF');
  t.assert(!raw.includes('Priya Sharma QA7741'), 'raw download does not contain unique author string');
  t.assert(!raw.includes('Confidential Compensation Review 7741'), 'raw download does not contain unique title string');
  t.assert(!raw.includes('SecretProducerTool 7741'), 'raw download does not contain unique producer string');

  try {
    const { PDFDocument } = await import('pdf-lib');
    const doc = await PDFDocument.load(buf);
    t.assert(doc.getPageCount() === 1, `parsed output page count = 1 (got ${doc.getPageCount()})`);
    const title = doc.getTitle() || '';
    const author = doc.getAuthor() || '';
    const subject = doc.getSubject() || '';
    const creator = doc.getCreator() || '';
    const producer = doc.getProducer() || '';
    const keywords = (typeof doc.getKeywords === 'function' ? doc.getKeywords() : '') || '';
    t.note(`parsed meta title=${JSON.stringify(title)} author=${JSON.stringify(author)} subject=${JSON.stringify(subject)} creator=${JSON.stringify(creator)} producer=${JSON.stringify(producer)} keywords=${JSON.stringify(keywords)}`);
    t.assert(title === '', 'parsed Title cleared (empty)');
    t.assert(author === '', 'parsed Author cleared (empty)');
    t.assert(subject === '', 'parsed Subject cleared (empty)');
    t.assert(creator === '', 'parsed Creator cleared (empty)');
    // pdf-lib's save() unconditionally re-stamps Producer with its generic name;
    // the customer's unique producer must be gone even if that generic stamp remains.
    t.assert(producer === '' || producer === 'pdf-lib (https://github.com/Hopding/pdf-lib)', `parsed Producer scrubbed of user value (got ${JSON.stringify(producer)})`);
    t.assert(!producer.includes('SecretProducerTool'), 'parsed Producer does not contain unique secret producer');
    t.assert(keywords === '', 'parsed Keywords cleared (empty)');
  } catch (e) {
    t.note(`pdf-lib parse unavailable, relied on raw checks: ${String(e).slice(0, 200)}`);
    t.assert(false, `pdf-lib semantic parse of download failed: ${String(e).slice(0, 200)}`);
  }
}
