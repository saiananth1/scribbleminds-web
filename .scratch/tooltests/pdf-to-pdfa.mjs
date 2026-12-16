import fs from 'node:fs';
import path from 'node:path';

const CUSTOM_TEXT = 'QX7Zebra7741 archival customer report';
const CUSTOM_LINE2 = 'Invoice 7741 - preserve for long-term archive';

async function makeCustomPdf(filePath) {
  // Preferred: real pdf-lib generated PDF (mirrors the repo's own pdfa test).
  try {
    const { PDFDocument, StandardFonts } = await import('pdf-lib');
    const pdf = await PDFDocument.create();
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    const page = pdf.addPage([612, 792]);
    page.drawText(CUSTOM_TEXT, { x: 72, y: 720, size: 14, font });
    page.drawText(CUSTOM_LINE2, { x: 72, y: 696, size: 12, font });
    fs.writeFileSync(filePath, Buffer.from(await pdf.save()));
    return 'pdf-lib';
  } catch (e) {
    // Fallback: minimal valid one-page PDF written by hand (no external dep).
    const stream = `BT /F1 14 Tf 72 720 Td (${CUSTOM_TEXT}) Tj ET`;
    const stream2 = `BT /F1 12 Tf 72 696 Td (${CUSTOM_LINE2}) Tj ET`;
    const objs = [
      '<< /Type /Catalog /Pages 2 0 R >>',
      '<< /Type /Pages /Kids [4 0 R] /Count 1 >>',
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
      '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 5 0 R /Resources << /Font << /F1 3 0 R >> >> >>',
      `<< /Length ${stream.length + stream2.length + 1} >>\nstream\n${stream}\n${stream2}\nendstream`,
    ];
    let out = '%PDF-1.4\n';
    const offsets = [0];
    objs.forEach((body, i) => { offsets.push(Buffer.byteLength(out)); out += `${i + 1} 0 obj\n${body}\nendobj\n`; });
    const xref = Buffer.byteLength(out);
    out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
    for (let i = 1; i <= objs.length; i++) out += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
    out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
    fs.writeFileSync(filePath, out);
    return `fallback (${String(e).slice(0, 120)})`;
  }
}

export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.assert(/Convert PDF to PDF\/A/i.test(h), `heading is Convert PDF to PDF/A (got: ${h.trim().slice(0, 120)})`);
  t.note(`heading: ${h.trim().slice(0, 160)}`);

  // Choose PDF button should hydrate/enable; Convert copy + PDF/A-2b profile should be on page.
  const choose = t.page.getByRole('button', { name: 'Choose PDF', exact: true }).first();
  t.assert(await choose.count() > 0, 'Choose PDF button present');
  try { await choose.waitFor({ state: 'visible', timeout: 15000 }); } catch {}
  let chooseEnabled = false;
  for (let i = 0; i < 30 && !chooseEnabled; i++) {
    chooseEnabled = await choose.isEnabled().catch(() => false);
    if (!chooseEnabled) await t.page.waitForTimeout(500);
  }
  t.assert(chooseEnabled, 'Choose PDF button enabled after hydration');
  const body1 = await t.page.evaluate(() => document.body.innerText || '');
  t.assert(body1.includes('PDF/A-2b'), 'page mentions PDF/A-2b profile');
  t.assert(body1.includes('Choose or drop an unlocked PDF') || /PDF file/.test(body1), 'page shows PDF file instruction/limit copy');
  t.note(`initial convert button count: ${await t.page.getByRole('button', { name: 'Convert to PDF/A-2b' }).count()}`);

  // OWN realistic custom input (not Try sample / not stock fixture).
  const inName = 'archival-report-7741.pdf';
  const inPath = path.join(t.fixtures, inName);
  const how = await makeCustomPdf(inPath);
  t.note(`custom input generated via ${how}: ${inPath}`);
  const inBuf = fs.readFileSync(inPath);
  t.assert(inBuf.length > 500 && inBuf.subarray(0, 5).toString() === '%PDF-', `custom input is a real PDF (${inBuf.length} bytes, magic %PDF-)`);

  await t.uploadFirst([inPath]);
  await t.page.waitForTimeout(800);

  // Workspace should appear with our filename and an enabled Convert button.
  let workspaceVisible = false;
  let convertEnabled = false;
  for (let i = 0; i < 30; i++) {
    workspaceVisible = await t.page.locator('[data-generic-workspace]').isVisible().catch(() => false);
    const conv = t.page.getByRole('button', { name: 'Convert to PDF/A-2b' }).first();
    convertEnabled = workspaceVisible ? await conv.isEnabled().catch(() => false) : false;
    if (workspaceVisible && convertEnabled) break;
    await t.page.waitForTimeout(500);
  }
  const body2 = await t.page.evaluate(() => document.body.innerText || '');
  t.assert(workspaceVisible, 'generic workspace visible after uploading custom PDF');
  t.assert(body2.includes(inName), `selected file name shown on page (${inName})`);
  t.assert(convertEnabled, 'Convert to PDF/A-2b button enabled after upload');

  await t.clickButton('Convert to PDF/A-2b');
  t.note('clicked Convert to PDF/A-2b; waiting for result link / error (engine may download ~243MB on first run)');

  // Poll up to 240s (repo Playwright test allows 120s for the link; be generous).
  const expectedDlName = 'archival-report-7741-pdfa.pdf';
  const dlLink = t.page.getByRole('link', { name: new RegExp(`Download PDF/A ${expectedDlName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`) }).first();
  let dlVisible = false;
  let errText = '';
  let lastStatus = '';
  const deadline = Date.now() + 240000;
  while (Date.now() < deadline) {
    dlVisible = await dlLink.isVisible().catch(() => false);
    if (dlVisible) break;
    errText = await t.page.locator('[data-error]').first().textContent().catch(() => '');
    errText = (errText || '').trim();
    if (errText) break;
    lastStatus = await t.page.locator('[data-status]').first().textContent().catch(() => '');
    await t.page.waitForTimeout(2000);
  }
  t.note(`poll end: dlVisible=${dlVisible} status="${(lastStatus || '').trim().slice(0, 200)}" error="${errText.slice(0, 300)}"`);
  t.assert(dlVisible, `Download PDF/A ${expectedDlName} link appeared (error so far: ${errText.slice(0, 200)})`);
  if (!dlVisible) {
    const bodyEnd = await t.page.evaluate(() => (document.body.innerText || '').slice(0, 2000));
    t.note(`page text at failure: ${bodyEnd.replace(/\s+/g, ' ').slice(0, 1200)}`);
    return;
  }

  const body3 = await t.page.evaluate(() => document.body.innerText || '');
  t.note(`success-area text present: ready=${/ready to download/i.test(body3)} pageImages=${/contains page images/i.test(body3)}`);
  t.assert(/ready to download|Download PDF\/A/i.test(body3), 'page shows ready/download result copy for the PDF/A copy');

  const clicked = await t.clickDownloadLink(new RegExp(expectedDlName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  t.assert(clicked, 'clicked Download PDF/A link for custom file');
  await t.page.waitForTimeout(1000);
  const saved = await t.saveDownloads();
  t.note(`saved downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, 'a download was captured');
  const dl = saved.find((d) => d.name === expectedDlName) || saved[0];
  t.assert(!!dl && dl.bytes > 0, `download non-empty (${dl ? dl.name + ' ' + dl.bytes + ' bytes magic=' + dl.magic : 'none'})`);
  if (dl) t.assert(dl.magic === 'pdf', `download magic is pdf (got ${dl.magic})`);
  t.assert(!!dl && dl.name === expectedDlName, `download filename is ${expectedDlName} (got ${dl && dl.name})`);

  // Semantic verification of the artifact itself (independent of on-page claims).
  if (dl && dl.bytes > 0) {
    const outPath = path.join(t.fixtures, '..', 'downloads', t.slug, dl.name);
    const raw = fs.readFileSync(outPath);
    const header = raw.subarray(0, 8).toString('latin1');
    t.assert(header === '%PDF-1.7', `output header is %PDF-1.7 (got: ${header})`);
    const latin = raw.toString('latin1');
    t.assert(latin.includes('OutputIntents'), 'output contains OutputIntents (PDF/A-2b)');
    t.assert(latin.toLowerCase().includes('pdfaid'), 'output contains pdfaid XMP profile marker');
    // Page count must match MY custom 1-page input; parse with pdf-lib if available.
    try {
      const { PDFDocument } = await import('pdf-lib');
      const doc = await PDFDocument.load(new Uint8Array(raw), { updateMetadata: false });
      t.assert(doc.getPageCount() === 1, `output page count matches custom 1-page input (got ${doc.getPageCount()})`);
      const sz = doc.getPage(0).getSize();
      t.assert(Math.abs(sz.width - 612) < 2 && Math.abs(sz.height - 792) < 2, `output page size preserved 612x792 (got ${Math.round(sz.width)}x${Math.round(sz.height)})`);
    } catch (e) {
      t.note(`pdf-lib page check skipped: ${String(e).slice(0, 200)}`);
    }
  }
}
