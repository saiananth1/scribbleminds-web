import fs from 'node:fs';
import path from 'node:path';

function writePdf(filePath, pagesText) {
  const objects = [];
  const add = (body) => { objects.push(body); return objects.length; };
  const pageIds = [];
  const contentIds = [];
  let nextId = 4;
  for (let i = 0; i < pagesText.length; i++) { pageIds.push(nextId++); contentIds.push(nextId++); }
  add(`<< /Type /Catalog /Pages 2 0 R >>`);
  add(`<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pagesText.length} >>`);
  add(`<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>`);
  pagesText.forEach((text, i) => {
    add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents ${contentIds[i]} 0 R /Resources << /Font << /F1 3 0 R >> >> >>`);
    const safe = text.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
    const stream = `BT /F1 20 Tf 56 760 Td (${safe}) Tj ET`;
    add(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
  });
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
}

export default async function run(t) {
  await t.goto();
  await t.page.waitForTimeout(800);
  const heading = ((await t.heading()) || '').trim();
  t.note(`heading: ${heading}`);
  t.assert(/Rotate PDF Pages/i.test(heading), `heading is Rotate PDF Pages: ${heading}`);

  const body0 = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/Choose PDF/i.test(body0), 'Choose PDF control present on load');
  t.assert(/Save rotations|Rotate right/i.test(body0), 'rotate/save controls mentioned in page text');
  const fileInputCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileInputCount > 0, `file input present (count=${fileInputCount})`);

  // Primary realistic custom case (not Try sample alone):
  // 2-page PDF, rotate ONLY page 1 right twice => +180deg, page 2 unchanged.
  const customPath = path.join(t.fixtures, 'custom-rotate-qa7741.pdf');
  writePdf(customPath, ['ROTATE7741 upside-down first page', 'ROTATE7741 upright second page']);
  t.note(`custom=${customPath}`);

  await t.uploadFirst(customPath);

  let loaded = false;
  for (let i = 0; i < 60; i++) {
    const txt = await t.page.locator('body').innerText().catch(() => '');
    const cb1 = await t.page.getByRole('checkbox', { name: 'Select page 1' }).count().catch(() => 0);
    const cb2 = await t.page.getByRole('checkbox', { name: 'Select page 2' }).count().catch(() => 0);
    const rotCount = await t.page.getByRole('button', { name: 'Rotate right' }).count().catch(() => 0);
    if (/custom-rotate-qa7741\.pdf/.test(txt) && cb1 > 0 && cb2 > 0 && rotCount > 0) { loaded = true; break; }
    const errNow = await t.errorText().catch(() => '');
    if (errNow) { t.note(`error during upload wait: ${errNow}`); break; }
    await t.page.waitForTimeout(500);
  }
  t.assert(loaded, 'workspace loaded custom-rotate-qa7741.pdf with Select page 1/2 checkboxes and Rotate right');
  const afterUpload = await t.page.locator('body').innerText().catch(() => '');
  t.note(`afterUpload: ${String(afterUpload).replace(/\s+/g, ' ').slice(0, 700)}`);
  t.assert(/Page 1/.test(afterUpload) && /Page 2/.test(afterUpload), 'after upload page shows Page 1 and Page 2');

  // Select ONLY page 1 (customer fixing one upside-down page)
  const box1 = t.page.getByRole('checkbox', { name: 'Select page 1' });
  if (!(await box1.isChecked().catch(() => false))) await box1.check().catch(async () => { await box1.press('Space'); });
  t.assert(await box1.isChecked().catch(() => false), 'Select page 1 is checked');
  const box2 = t.page.getByRole('checkbox', { name: 'Select page 2' });
  // Ensure page 2 unchecked (default); if checked, uncheck to prove per-page differentiation
  if (await box2.isChecked().catch(() => false)) await box2.uncheck().catch(() => {});
  t.assert(!(await box2.isChecked().catch(() => true)), 'Select page 2 remains unchecked');

  // Rotate right twice => 180 degrees
  await t.clickButton('Rotate right');
  await t.page.waitForTimeout(600);
  // poll for +90 badge/status after first click before second, to avoid race
  for (let i = 0; i < 20; i++) {
    const txt = await t.page.locator('body').innerText().catch(() => '');
    if (/\+90°/.test(txt) || /Rotation updated/i.test(txt)) break;
    await t.page.waitForTimeout(400);
  }
  let afterFirst = await t.page.locator('body').innerText().catch(() => '');
  t.note(`afterFirstRotate: ${String(afterFirst).replace(/\s+/g, ' ').slice(0, 500)}`);
  t.assert(/\+90°|Rotation updated/i.test(afterFirst), 'after first Rotate right, UI shows +90° / Rotation updated');

  await t.clickButton('Rotate right');

  let rotated180 = false;
  let bodyAfterRotate = '';
  for (let i = 0; i < 40; i++) {
    bodyAfterRotate = await t.page.locator('body').innerText().catch(() => '');
    if (/\+180°/.test(bodyAfterRotate) && /Rotation updated\. Save rotations/i.test(bodyAfterRotate)) { rotated180 = true; break; }
    if (/\+180°/.test(bodyAfterRotate)) { rotated180 = true; break; }
    await t.page.waitForTimeout(400);
  }
  t.note(`afterSecondRotate rotated180=${rotated180} snippet=${String(bodyAfterRotate).replace(/\s+/g, ' ').slice(0, 700)}`);
  t.assert(rotated180, 'after second Rotate right, page shows +180° badge (two 90° steps)');
  const errMid = await t.errorText().catch(() => '');
  t.assert(!errMid, `no error after rotations${errMid ? ': ' + errMid : ''}`);

  // Save rotations = primary action button
  await t.clickButton(/Save rotations/i);

  let ready = false;
  let bodyAfterSave = '';
  for (let i = 0; i < 90; i++) {
    bodyAfterSave = await t.page.locator('body').innerText().catch(() => '');
    const dlCount = await t.page.getByRole('link', { name: /Download PDF/i }).count().catch(() => 0);
    if (/Your PDF is ready to download/i.test(bodyAfterSave) && dlCount > 0) { ready = true; break; }
    const errNow = await t.errorText().catch(() => '');
    if (errNow && dlCount === 0 && i > 10) t.note(`error during save wait: ${errNow}`);
    await t.page.waitForTimeout(500);
  }
  t.note(`ready=${ready} afterSave=${String(bodyAfterSave).replace(/\s+/g, ' ').slice(0, 800)}`);
  t.assert(ready, 'Save rotations produced ready-to-download result with Download PDF link');
  const err = await t.errorText().catch(() => '');
  t.assert(!err, `no tool error after Save rotations${err ? ': ' + err : ''}`);

  const clicked = await t.clickDownloadLink(/Download PDF/i);
  t.assert(clicked, 'Download PDF link clicked');
  const dl = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(dl)}`);
  t.assert(dl.length > 0, 'download captured via clickDownloadLink+saveDownloads');
  if (!dl.length) return;

  t.assert(dl[0].bytes > 500, `download non-empty >500 bytes (${dl[0].bytes}b)`);
  t.assert(dl[0].magic === 'pdf', `download magic is pdf (${dl[0].magic})`);
  t.assert(/\.pdf$/i.test(dl[0].name), `download name ends .pdf (${dl[0].name})`);
  t.assert(/rotat/i.test(dl[0].name) || /custom-rotate-qa7741/.test(dl[0].name), `download name reflects custom/rotated file (${dl[0].name})`);

  const dest = path.join(process.cwd(), '.scratch', 'downloads', 'rotate-pdf-pages', dl[0].name);
  const buf = fs.readFileSync(dest);
  t.assert(buf.subarray(0, 4).toString() === '%PDF', 'downloaded file starts with %PDF');

  // Semantic verification with pdf-lib: page1 rotation 180, page2 rotation 0
  try {
    const { PDFDocument } = await import('pdf-lib');
    const doc = await PDFDocument.load(buf);
    const pages = doc.getPages();
    t.assert(pages.length === 2, `parsed output page count = 2 (got ${pages.length})`);
    const r1 = pages[0].getRotation().angle;
    const r2 = pages[1].getRotation().angle;
    t.note(`rotations: page1=${r1} page2=${r2}`);
    t.assert(r1 === 180, `page 1 rotation is 180deg after two Rotate right clicks (got ${r1})`);
    t.assert(r2 === 0, `page 2 rotation is 0deg (unchecked, unchanged) (got ${r2})`);
    // markers (content streams preserved by pdf-lib in this fixture)
    const raw = buf.toString('latin1');
    if (raw.includes('ROTATE7741')) {
      t.assert(raw.includes('ROTATE7741'), 'custom ROTATE7741 marker present in downloaded PDF');
    } else {
      t.note('markers not in latin1 raw (may be compressed) - rotation angles above are primary semantic proof');
      // fallback raw rotation dict check
      t.assert(/\/Rotate\s+180/.test(raw), 'raw PDF contains /Rotate 180 entry');
    }
  } catch (e) {
    t.note(`pdf-lib parse failed: ${String(e).slice(0, 300)}`);
    t.assert(false, `pdf-lib semantic parse of download failed: ${String(e).slice(0, 200)}`);
    const raw = buf.toString('latin1');
    const rots = [...raw.matchAll(/\/Rotate\s+(\d+)/g)].map(m => m[1]);
    t.note(`raw /Rotate entries: ${JSON.stringify(rots)}`);
    t.assert(rots.includes('180'), 'fallback: raw /Rotate 180 present');
  }

  await t.screenshot();
}
