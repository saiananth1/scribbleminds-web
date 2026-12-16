import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  async function snapshot() {
    const out = await t.outputText().catch(() => '');
    const body = await t.page.evaluate(() => document.body?.innerText || '').catch(() => '');
    return { out, body, combined: `${out}\n${body}` };
  }

  async function waitForColor(needles, timeoutMs = 45000) {
    const deadline = Date.now() + timeoutMs;
    let snap = { out: '', body: '', combined: '' };
    let err = '';
    while (Date.now() < deadline) {
      snap = await snapshot();
      err = await t.errorText().catch(() => '');
      if (err) break;
      const processing = /Processing locally/i.test(snap.combined);
      const allFound = needles.every((n) => (n instanceof RegExp ? n.test(snap.combined) : snap.combined.includes(n)));
      if (!processing && allFound) break;
      await t.page.waitForTimeout(500);
    }
    return { combined: snap.combined, out: snap.out, err };
  }

  function streamObj(dict, data) {
    return `<< ${dict} /Length ${data.length} >>\nstream\n${data}\nendstream`;
  }

  // Build a realistic CUSTOM PDF (not a fixture, not Try-sample) with KNOWN
  // color-space markers exercising both code paths in pdf-extras.ts:
  //  - /ColorSpace /DeviceRGB   x2  (two RGB image XObjects)
  //  - /ColorSpace /DeviceCMYK  x1
  //  - /ColorSpace /DeviceGray  x1
  //  - /ColorSpace /ICCBased    x1
  //  - /ColorSpace /Indexed     x1
  //  - /Lab x1 (named resource, counted by the fallback name scan)
  // Expected distinct = 6. Subtype markers: 1 font (/Type1) + 6 images (/Image) = 7.
  function buildCustomPdf(filePath) {
    const content = 'BT /F1 24 Tf 56 760 Td (QA color spaces) Tj ET';
    const objs = [
      `<< /Type /Catalog /Pages 2 0 R >>`,
      `<< /Type /Pages /Kids [4 0 R] /Count 1 >>`,
      `<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>`,
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 5 0 R /Resources << /Font << /F1 3 0 R >> /XObject << /ImRGB1 6 0 R /ImRGB2 7 0 R /ImCMYK 8 0 R /ImGray 9 0 R /ImICC 10 0 R /ImIndexed 11 0 R >> /ColorSpace << /CSLab /Lab >> >> >>`,
      streamObj('', content),
      streamObj(`/Type /XObject /Subtype /Image /Width 2 /Height 2 /ColorSpace /DeviceRGB /BitsPerComponent 8`, 'ABCDEFGHIJKL'),
      streamObj(`/Type /XObject /Subtype /Image /Width 2 /Height 2 /ColorSpace /DeviceRGB /BitsPerComponent 8`, 'MNOPQRSTUVWX'),
      streamObj(`/Type /XObject /Subtype /Image /Width 2 /Height 2 /ColorSpace /DeviceCMYK /BitsPerComponent 8`, 'ABCDEFGHIJKLMNOP'),
      streamObj(`/Type /XObject /Subtype /Image /Width 2 /Height 2 /ColorSpace /DeviceGray /BitsPerComponent 8`, 'ABCD'),
      streamObj(`/Type /XObject /Subtype /Image /Width 2 /Height 2 /ColorSpace /ICCBased /BitsPerComponent 8 /N 3`, 'ABCDEFGHIJKL'),
      streamObj(`/Type /XObject /Subtype /Image /Width 2 /Height 2 /ColorSpace /Indexed /BitsPerComponent 8`, 'ABCD'),
    ];
    let out = '%PDF-1.4\n';
    const offsets = [0];
    objs.forEach((body, i) => {
      offsets.push(Buffer.byteLength(out));
      out += `${i + 1} 0 obj\n${body}\nendobj\n`;
    });
    const xrefPos = Buffer.byteLength(out);
    out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
    for (let i = 1; i <= objs.length; i++) out += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
    out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF`;
    fs.writeFileSync(filePath, out);
    return out;
  }

  // (1) Open page, verify heading / controls
  await t.goto();
  await t.page.waitForTimeout(1000);
  const heading = (await t.heading()) || '';
  t.note(`heading: ${heading.trim()}`);
  t.assert(/pdf color space/i.test(heading), `heading is PDF Color Space (got: "${heading.trim()}")`);

  const body0 = await t.page.locator('body').innerText().catch(() => '');
  t.note(`body0 excerpt: ${body0.slice(0, 600).replace(/\s+/g, ' ')}`);
  t.assert(/PDF Color Space Inspector|Image color spaces|Choose.*PDF|Drop.*PDF/i.test(body0), 'page shows PDF Color Space Inspector / color-spaces copy or choose-PDF control');

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, `file upload control present (count=${fileCount})`);

  // (2) Custom input: our own PDF with known expected values
  const customPath = path.join(t.fixtures, 'custom-qa-color-space.pdf');
  const rawPdf = buildCustomPdf(customPath);
  const countOf = (re) => (rawPdf.match(re) || []).length;
  t.note(`custom pdf: ${customPath} bytes=${fs.statSync(customPath).size} RGB=${countOf(/\/DeviceRGB\b/g)} CMYK=${countOf(/\/DeviceCMYK\b/g)} Gray=${countOf(/\/DeviceGray\b/g)} ICC=${countOf(/\/ICCBased\b/g)} Indexed=${countOf(/\/Indexed\b/g)} Lab=${countOf(/\/Lab\b/g)} Subtype=${countOf(/\/Subtype\s*\/\w+/g)}`);
  t.assert(countOf(/\/ColorSpace \/DeviceRGB\b/g) === 2, 'custom PDF fixture has 2x /ColorSpace /DeviceRGB');
  t.assert(countOf(/\/ColorSpace \/DeviceCMYK\b/g) === 1, 'custom PDF fixture has 1x /ColorSpace /DeviceCMYK');
  t.assert(countOf(/\/ColorSpace \/DeviceGray\b/g) === 1, 'custom PDF fixture has 1x /ColorSpace /DeviceGray');
  t.assert(countOf(/\/ColorSpace \/ICCBased\b/g) === 1, 'custom PDF fixture has 1x /ColorSpace /ICCBased');
  t.assert(countOf(/\/ColorSpace \/Indexed\b/g) === 1, 'custom PDF fixture has 1x /ColorSpace /Indexed');
  t.assert(countOf(/\/Lab\b/g) === 1, 'custom PDF fixture has 1x /Lab');
  t.assert(countOf(/\/Subtype\s*\/\w+/g) === 7, 'custom PDF fixture has 7 subtype markers (1 font + 6 images)');

  await t.uploadFirst([customPath]);
  await t.page.waitForTimeout(800);

  const btnCount = await t.page.getByRole('button', { name: /pdf color space/i }).count();
  t.assert(btnCount > 0, `primary action button present after upload (count=${btnCount})`);

  // (3) Run the way a customer would: click primary action after uploading
  try {
    await t.clickButton(/pdf color space/i);
    t.note('clicked primary PDF Color Space button');
  } catch (e) {
    t.note(`primary button click failed (may auto-run on upload): ${String(e).slice(0, 200)}`);
  }

  // (4) Poll until output reflects OUR custom input, not placeholder/default
  const first = await waitForColor(
    ['DeviceRGB', 'DeviceCMYK', 'DeviceGray', 'ICCBased', 'Indexed', /6 color space\(s\) scanned/i],
    45000,
  );
  t.note(`first outputText[:1200]=${first.out.slice(0, 1200)}`);
  t.note(`first error=${first.err || '(none)'}`);

  t.assert(!first.err, `no tool error for custom PDF${first.err ? `: ${first.err}` : ''}`);
  t.assert(first.combined.length > 0, 'page produced output after custom PDF');
  t.assert(/6 color space\(s\) scanned/i.test(first.combined), 'output meta reports 6 color space(s) scanned for custom PDF');
  t.assert(/7 subtype markers total/i.test(first.combined), 'output meta reports 7 subtype markers total (1 font + 6 images)');
  t.assert(/Color space/i.test(first.combined), 'output table has "Color space" header');
  t.assert(/Occurrences/i.test(first.combined), 'output table has "Occurrences" header');

  // Semantic per-row counts (table cells flatten in body text; windowed regex)
  t.assert(/DeviceRGB[\s\S]{0,60}?\b2\b/.test(first.combined), 'DeviceRGB row shows 2 occurrences');
  t.assert(/DeviceCMYK[\s\S]{0,60}?\b1\b/.test(first.combined), 'DeviceCMYK row shows 1 occurrence');
  t.assert(/DeviceGray[\s\S]{0,60}?\b1\b/.test(first.combined), 'DeviceGray row shows 1 occurrence');
  t.assert(/ICCBased[\s\S]{0,60}?\b1\b/.test(first.combined), 'ICCBased row shows 1 occurrence');
  t.assert(/Indexed[\s\S]{0,60}?\b1\b/.test(first.combined), 'Indexed row shows 1 occurrence');
  t.assert(/(?<![A-Za-z])Lab(?![A-Za-z])[\s\S]{0,60}?\b1\b/.test(first.combined), 'Lab row shows 1 occurrence');
  t.assert(!/No color spaces detected/i.test(first.out), 'custom output is not the "no color spaces" default');

  // (Second custom run) Plain fixture sample.pdf (text-only, no color spaces)
  // must report none — proves differentiation from the custom colored PDF.
  await t.goto();
  await t.page.waitForTimeout(1000);
  const heading2 = (await t.heading()) || '';
  t.assert(/pdf color space/i.test(heading2), `heading still present on reload: ${heading2.trim()}`);
  await t.uploadFirst(['sample.pdf']);
  await t.page.waitForTimeout(800);
  try {
    await t.clickButton(/pdf color space/i);
    t.note('clicked PDF Color Space button for sample.pdf');
  } catch (e) {
    t.note(`primary button click failed for sample.pdf (may auto-run): ${String(e).slice(0, 200)}`);
  }
  const second = await waitForColor([/No color spaces detected/i], 45000);
  t.note(`second outputText[:1200]=${second.out.slice(0, 1200)}`);
  t.note(`second error=${second.err || '(none)'}`);
  t.assert(!second.err, `no tool error for sample.pdf${second.err ? `: ${second.err}` : ''}`);
  t.assert(/No color spaces detected by scanning/i.test(second.combined), 'sample.pdf output reports "No color spaces detected by scanning"');
  t.assert(!/DeviceRGB/.test(second.out), 'sample.pdf output has no DeviceRGB row (differentiates from custom colored PDF)');
  t.assert(!/DeviceCMYK/.test(second.out), 'sample.pdf output has no DeviceCMYK row');

  // Report tool: download not required; only validate if one appears
  const dls = await t.saveDownloads().catch(() => []);
  if (dls && dls.length) {
    t.note(`downloads captured: ${JSON.stringify(dls)}`);
    t.assert(dls.every((d) => d.bytes > 0), 'any captured download is non-empty');
  } else {
    t.note('no download expected for color-space report tool; verified via output text');
  }
}
