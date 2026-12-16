import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

function decodedPdfText(buf) {
  const latin1 = buf.toString('latin1');
  let out = latin1;
  let idx = 0;
  while (true) {
    const s = latin1.indexOf('stream', idx);
    if (s < 0) break;
    const nl = latin1.indexOf('\n', s);
    if (nl < 0) break;
    const streamStart = nl + 1;
    const e = latin1.indexOf('endstream', streamStart);
    if (e < 0) break;
    const raw = buf.subarray(streamStart, e);
    try {
      out += '\n' + zlib.inflateSync(raw).toString('latin1');
    } catch {
      // uncompressed content stream: already visible in raw latin1 text
    }
    idx = e + 9;
  }
  return out;
}

export default async function run(t) {
  await t.goto();
  const heading = ((await t.heading()) || '').trim();
  t.note(`heading: ${heading}`);
  t.assert(/Duplicate Every PDF Page/i.test(heading), `heading mentions Duplicate Every PDF Page: ${heading}`);

  const body0 = await t.page.locator('body').innerText().catch(() => '');
  t.note(`initial body snippet: ${body0.replace(/\s+/g, ' ').slice(0, 300)}`);
  t.assert(/Choose PDF/i.test(body0), 'Choose PDF control present on load');
  t.assert(/Duplicate Pages/.test(body0), 'Duplicate Pages action present on load');

  const fileInputCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileInputCount > 0, 'PDF file input present');
  const dupBtnCount = await t.page.getByRole('button', { name: /Duplicate Pages/i }).count().catch(() => 0);
  t.assert(dupBtnCount > 0, 'Duplicate Pages button found');

  // PRIMARY real use case (custom, not Try sample): customer uploads their own
  // 2-page PDF fixture (page one / page two) for two-up handouts.
  await t.uploadFirst(['sample.pdf']);
  await t.page.waitForTimeout(1200);
  const body1 = await t.page.locator('body').innerText().catch(() => '');
  t.note(`after upload snippet: ${body1.replace(/\s+/g, ' ').slice(0, 400)}`);
  t.assert(/sample\.pdf/i.test(body1), 'uploaded sample.pdf is shown/accepted after upload');

  // Run the tool the way a customer would
  await t.clickButton(/Duplicate Pages/i);
  // Note: harness waitSettled() returns immediately on placeholder output text
  // ("Enter input or click Try sample..."), so poll for the real result here.
  let settledKind = 'timeout';
  const started = Date.now();
  while (Date.now() - started < 45000) {
    const errNow = await t.errorText().catch(() => '');
    if (errNow) { settledKind = 'error'; break; }
    const b = await t.page.locator('body').innerText().catch(() => '');
    const dlCount = await t.page.getByRole('link', { name: /Download/i }).count().catch(() => 0);
    if (/Exported 4 page\(s\)/.test(b) || dlCount > 0) { settledKind = 'output'; break; }
    await t.page.waitForTimeout(500);
  }
  const settled = { kind: settledKind };
  const outputText = await t.outputText().catch(() => '');
  const body2 = await t.page.locator('body').innerText().catch(() => '');
  t.note(`settled=${settled.kind} outputText=${(outputText || '').slice(0, 200)} body2snippet=${body2.replace(/\s+/g, ' ').slice(0, 500)}`);
  t.assert(settled.kind === 'output', 'duplicate produced a result (Exported 4 / Download link appeared)');

  const err = await t.errorText().catch(() => '');
  t.assert(!err, `no tool error after Duplicate Pages${err ? ': ' + err : ''}`);

  // Semantic UI evidence: 2 input pages -> 4 exported pages
  const combinedUi = `${outputText}\n${body2}`;
  t.assert(/Exported 4 page\(s\)/.test(combinedUi), 'result meta says Exported 4 page(s) (2 input pages doubled)');

  const downloadLinkCount = await t.page.getByRole('link', { name: /Download/i }).count().catch(() => 0);
  t.assert(downloadLinkCount > 0, 'Download link present after duplicate');

  await t.clickDownloadLink(/Download/i);
  const dl = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(dl)}`);
  t.assert(dl.length > 0, 'download captured via clickDownloadLink+saveDownloads');
  if (dl.length) {
    t.assert(dl[0].name === 'sample-duplicate.pdf', `download named sample-duplicate.pdf (got ${dl[0].name})`);
    t.assert(dl[0].bytes > 500, `download non-empty >500 bytes (${dl[0].bytes}b)`);
    t.assert(dl[0].magic === 'pdf', `download magic is pdf (${dl[0].magic})`);

    const dest = path.join(process.cwd(), '.scratch', 'downloads', 'pdf-duplicate', dl[0].name);
    const buf = fs.readFileSync(dest);
    const all = decodedPdfText(buf);
    const norm = all.replace(/\s+/g, ' ');
    const pageTypeCount = (all.match(/\/Type\s*\/Page(?![A-Za-z])/g) || []).length;
    const countMatch = norm.match(/\/Count\s+(\d+)/);
    const kidsMatch = norm.match(/\/Kids\s*\[([^\]]+)\]/);
    const kidsRefs = kidsMatch ? (kidsMatch[1].match(/\d+\s+0\s+R/g) || []) : [];
    const iOne = all.indexOf('Scribbleminds sample page one');
    const iTwo = all.indexOf('Scribbleminds sample page two');
    t.note(`decoded: /Count=${countMatch ? countMatch[1] : 'none'} pageTypeCount=${pageTypeCount} kidsRefs=${kidsRefs.length} oneIdx=${iOne} twoIdx=${iTwo}`);

    t.assert(iOne >= 0, 'output PDF contains "Scribbleminds sample page one"');
    t.assert(iTwo >= 0, 'output PDF contains "Scribbleminds sample page two"');
    t.assert(countMatch && countMatch[1] === '4', `output PDF declares /Count 4 (got ${countMatch ? countMatch[1] : 'none'})`);
    t.assert(pageTypeCount === 4, `output PDF has 4 /Type /Page objects, doubled from 2 (got ${pageTypeCount})`);
    t.assert(kidsRefs.length === 4, `output PDF Pages /Kids lists 4 pages (got ${kidsRefs.length})`);
  }
}
