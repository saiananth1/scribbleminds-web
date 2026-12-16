import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  async function bodyText() {
    const out = await t.outputText().catch(() => '');
    const body = await t.page.evaluate(() => document.body?.innerText || '').catch(() => '');
    return { out, body, combined: `${out}\n${body}` };
  }

  async function waitForFonts(needles, timeoutMs = 45000) {
    const deadline = Date.now() + timeoutMs;
    let snap = { out: '', body: '', combined: '' };
    let err = '';
    while (Date.now() < deadline) {
      snap = await bodyText();
      err = await t.errorText().catch(() => '');
      if (err) break;
      const processing = /Processing locally/i.test(snap.combined);
      const allFound = needles.every((n) => (n instanceof RegExp ? n.test(snap.combined) : snap.combined.includes(n)));
      if (!processing && allFound) break;
      await t.page.waitForTimeout(500);
    }
    return { combined: snap.combined, out: snap.out, err };
  }

  // Build a realistic CUSTOM PDF (not a fixture, not Try-sample):
  // - /Times-Roman with /FontDescriptor nearby -> embedded=yes, subset=no, refs=1
  // - /ABCDEF+Courier-Bold (subset prefix), padded >400 bytes away from any
  //   FontDescriptor -> embedded=no/not detected, subset=yes (ABCDEF+), refs=1
  // - 2 pages, distinct fonts = 2
  function buildCustomPdf(filePath) {
    const pad = 'x'.repeat(700);
    const objs = [
      `<< /Type /Catalog /Pages 2 0 R >>`,
      `<< /Type /Pages /Kids [5 10] /Count 2 >>`,
      `<< /Type /Font /Subtype /Type1 /BaseFont /Times-Roman /Encoding /WinAnsiEncoding /FontDescriptor 4 0 R >>`,
      `<< /Type /FontDescriptor /FontName /Times-Roman /Flags 32 /FontBBox [0 -218 1000 898] /Ascent 891 /Descent -216 /CapHeight 662 /StemV 80 >>`,
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 8 0 R /Resources << /Font << /F1 3 0 R /F2 7 0 R >> >> >>`,
      `<< /QA-Padding (${pad}) >>`,
      `<< /Type /Font /Subtype /TrueType /BaseFont /ABCDEF+Courier-Bold /Encoding /WinAnsiEncoding >>`,
      `<< /Length 70 >>\nstream\nBT /F1 24 Tf 56 760 Td (QA custom fonts page one) Tj ET\nendstream`,
      `<< /Length 10 >>\nstream\nBT ET\nendstream`,
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 11 0 R /Resources << /Font << /F1 3 0 R >> >> >>`,
      `<< /Length 60 >>\nstream\nBT /F1 24 Tf 56 760 Td (QA custom fonts page two) Tj ET\nendstream`,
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
  t.assert(/pdf fonts/i.test(heading), `heading is PDF Fonts (got: "${heading.trim()}")`);

  const body0 = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/PDF Font Inspector|Which fonts are used/i.test(body0), 'page shows PDF Font Inspector / which-fonts copy');

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, `file upload control present (count=${fileCount})`);

  // Primary action button (registry action = "PDF Fonts"); may be enabled only after upload
  const btnCount = await t.page.getByRole('button', { name: /pdf fonts/i }).count();
  t.note(`PDF Fonts button count before upload=${btnCount}`);

  // (2) Custom input: generate our own 2-font PDF with known expected values
  const customPath = path.join(t.fixtures, 'custom-qa-fonts.pdf');
  const rawPdf = buildCustomPdf(customPath);
  t.assert(rawPdf.includes('/BaseFont /Times-Roman'), 'custom PDF fixture contains /Times-Roman');
  t.assert(rawPdf.includes('/BaseFont /ABCDEF+Courier-Bold'), 'custom PDF fixture contains subset /ABCDEF+Courier-Bold');
  t.note(`custom pdf written: ${customPath} bytes=${fs.statSync(customPath).size}`);

  await t.uploadFirst([customPath]);
  await t.page.waitForTimeout(800);

  // (3) Run the way a customer would: click primary button after uploading
  try {
    await t.clickButton(/pdf fonts/i);
    t.note('clicked primary PDF Fonts button');
  } catch (e) {
    t.note(`primary button click failed (may auto-run on upload): ${String(e).slice(0, 200)}`);
  }

  // (4) Poll until output reflects OUR custom input, not placeholder/default
  const first = await waitForFonts(['Times-Roman', 'Courier-Bold', /2 distinct font/i], 45000);
  t.note(`first outputText[:1000]=${first.out.slice(0, 1000)}`);
  t.note(`first combined excerpt: ${first.combined.slice(0, 2000).replace(/\s+/g, ' ')}`);
  t.note(`first error=${first.err || '(none)'}`);

  t.assert(!first.err, `no tool error for custom PDF${first.err ? `: ${first.err}` : ''}`);
  t.assert(first.combined.length > 0, 'page produced output after custom PDF');
  t.assert(/2 distinct font/i.test(first.combined), 'output reports 2 distinct fonts for custom PDF');
  t.assert(first.combined.includes('Times-Roman'), 'output names Times-Roman from custom PDF');
  t.assert(first.combined.includes('Courier-Bold'), 'output names Courier-Bold (subset prefix stripped) from custom PDF');
  t.assert(/1 distinct font/i.test(first.combined) === false, 'custom output is not the 1-font sample default');

  // Table headers from pdf-extras.ts rows: Font | Subset? | Embedded descriptor nearby | References
  t.assert(/Subset\?/i.test(first.combined), 'output has Subset? column header');
  t.assert(/Embedded descriptor nearby/i.test(first.combined), 'output has Embedded descriptor nearby column header');
  t.assert(/References/i.test(first.combined), 'output has References column header');

  // Semantic row checks: Times-Roman embedded descriptor nearby = yes
  // Courier-Bold subset = yes (ABCDEF+). Body text flattens table cells,
  // so check proximity-ish presence of the row labels with their values.
  t.assert(/Times-Roman[\s\S]{0,120}?\byes\b/i.test(first.combined), 'Times-Roman row shows embedded/subset cell "yes" (FontDescriptor nearby)');
  t.assert(/ABCDEF\+/i.test(first.combined), 'Courier-Bold row indicates subset ABCDEF+');

  // (Second custom run) Real fixture sample.pdf: Helvetica, 1 distinct, not embedded
  await t.goto();
  await t.page.waitForTimeout(1000);
  const heading2 = (await t.heading()) || '';
  t.assert(/pdf fonts/i.test(heading2), `heading still present on reload: ${heading2.trim()}`);
  await t.uploadFirst(['sample.pdf']);
  await t.page.waitForTimeout(800);
  try {
    await t.clickButton(/pdf fonts/i);
    t.note('clicked PDF Fonts button for sample.pdf');
  } catch (e) {
    t.note(`primary button click failed for sample.pdf (may auto-run): ${String(e).slice(0, 200)}`);
  }
  const second = await waitForFonts(['Helvetica', /1 distinct font/i], 45000);
  t.note(`second outputText[:1000]=${second.out.slice(0, 1000)}`);
  t.note(`second error=${second.err || '(none)'}`);
  t.assert(!second.err, `no tool error for sample.pdf${second.err ? `: ${second.err}` : ''}`);
  t.assert(second.combined.includes('Helvetica'), 'sample.pdf output names Helvetica');
  t.assert(/1 distinct font/i.test(second.combined), 'sample.pdf output reports 1 distinct font (differentiates from custom 2-font PDF)');
  t.assert(/no \/ not detected/i.test(second.combined), 'sample.pdf Helvetica shows embedded "no / not detected" (no FontDescriptor in fixture)');

  // Report tool: download not required; only validate if one appears
  const dls = await t.saveDownloads().catch(() => []);
  if (dls && dls.length) {
    t.note(`downloads captured: ${JSON.stringify(dls)}`);
    t.assert(dls.every((d) => d.bytes > 0), 'any captured download is non-empty');
  } else {
    t.note('no download expected for font-report tool; verified via output text');
  }
}
