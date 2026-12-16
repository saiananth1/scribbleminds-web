import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(/resize image/i.test(h), `heading is Resize image (got "${h.trim()}")`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, `file input present (count=${fileCount})`);

  const body0 = await t.page.locator('body').innerText().catch(() => '');
  t.note(`initial body snippet: ${body0.replace(/\s+/g, ' ').slice(0, 800)}`);
  t.assert(/resize image/i.test(body0), 'primary action/title visible on page');

  // Primary real use case: upload our own 480x300 PNG fixture (not Try sample)
  await t.uploadFirst(['sample.png']);

  // Poll until preview / controls reflect upload
  let controlsVisible = false;
  for (let i = 0; i < 40; i++) {
    const mode = t.page.getByLabel('Resize method');
    const cnt = await mode.count().catch(() => 0);
    if (cnt > 0 && await mode.first().isVisible().catch(() => false)) { controlsVisible = true; break; }
    const err = await t.errorText().catch(() => '');
    if (err) { t.note(`error after upload: ${err}`); break; }
    await t.page.waitForTimeout(500);
  }
  const afterUpload = await t.page.locator('body').innerText().catch(() => '');
  t.note(`after upload snippet: ${afterUpload.replace(/\s+/g, ' ').slice(0, 1200)}`);
  t.assert(controlsVisible, 'Resize method control visible after uploading sample.png (480x300)');

  // Controls expected per definition: Resize method, Width (px), Height (px), Scale (%)
  for (const label of ['Width (px)', 'Height (px)', 'Scale (%)']) {
    const loc = t.page.getByLabel(label, { exact: true });
    t.assert((await loc.count().catch(() => 0)) > 0, `control present: ${label}`);
  }
  const btnCount = await t.page.getByRole('button', { name: 'Resize image', exact: true }).count().catch(() => 0);
  t.note(`Resize image button count=${btnCount}`);
  t.assert(btnCount > 0, 'primary "Resize image" button present after upload');
  if (!controlsVisible || btnCount === 0) return;

  // Custom action: Exact dimensions 180x120 (deliberately different aspect from 480x300, and not defaults)
  const expectedW = 180, expectedH = 120;
  const modeLoc = t.page.getByLabel('Resize method');
  await modeLoc.first().selectOption('exact');
  const modeVal = await modeLoc.first().inputValue().catch(() => '');
  t.note(`mode value after select exact: ${modeVal}`);
  t.assert(modeVal === 'exact', `Resize method set to exact (got ${modeVal})`);

  await t.page.getByLabel('Width (px)', { exact: true }).first().fill(String(expectedW));
  await t.page.getByLabel('Height (px)', { exact: true }).first().fill(String(expectedH));
  const wVal = await t.page.getByLabel('Width (px)', { exact: true }).first().inputValue().catch(() => '');
  const hVal = await t.page.getByLabel('Height (px)', { exact: true }).first().inputValue().catch(() => '');
  t.note(`width=${wVal} height=${hVal}`);
  t.assert(wVal === String(expectedW), `Width (px) set to ${expectedW} (got ${wVal})`);
  t.assert(hVal === String(expectedH), `Height (px) set to ${expectedH} (got ${hVal})`);

  // Run the tool the way a customer would
  await t.page.getByRole('button', { name: 'Resize image', exact: true }).first().click();

  // Poll until output reflects OUR custom input (180x120), not placeholder/default
  let found = false;
  let settledText = '';
  for (let i = 0; i < 80; i++) {
    await t.page.waitForTimeout(500);
    const err = await t.errorText().catch(() => '');
    if (err) { t.note(`error during poll: ${err}`); break; }
    settledText = await t.page.locator('body').innerText().catch(() => '');
    const links = await t.page.getByRole('link', { name: /Download/i }).count().catch(() => 0);
    if (links > 0 && (/180\s*[x×]\s*120/i.test(settledText) || /resize/i.test(settledText) || links > 0)) {
      // require download link visible; dimension text checked later if present
      const vis = await t.page.getByRole('link', { name: /Download/i }).first().isVisible().catch(() => false);
      if (vis) { found = true; t.note(`poll ok at ${i} links=${links}`); break; }
    }
    if (i % 10 === 0) t.note(`poll ${i} snippet=${settledText.replace(/\s+/g, ' ').slice(0, 500)}`);
  }
  t.note(`settled snippet: ${settledText.replace(/\s+/g, ' ').slice(0, 1500)}`);
  const errFinal = await t.errorText().catch(() => '');
  t.assert(!errFinal, `no tool error after Resize image (error="${errFinal}")`);
  t.assert(found, 'download link visible after resizing to custom 180x120');
  // Semantic page-text check if dimensions are shown (note, don't hard-fail solely on text format if download is correct)
  t.note(`output shows 180x120 in text: ${/180\s*[x×]\s*120/i.test(settledText)}`);
  if (!found) return;

  const clicked = await t.clickDownloadLink();
  t.assert(clicked, 'clicked download link');
  await t.page.waitForTimeout(1000);

  const saved = await t.saveDownloads();
  t.note(`saved downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, `download captured (count=${saved.length})`);
  if (!saved.length) return;
  const d = saved[0];
  t.assert(d.bytes > 0, `download non-empty (${d.bytes} bytes)`);
  t.assert(d.magic === 'png', `download magic is png (got ${d.magic})`);
  t.note(`download name: ${d.name}`);

  const dest = path.join(process.cwd(), '.scratch', 'downloads', 'resize-image', d.name);
  const buf = fs.readFileSync(dest);
  const isPngSig = buf.length >= 24 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  t.assert(isPngSig, 'file starts with PNG signature');
  if (isPngSig) {
    const w = buf.readUInt32BE(16);
    const hgt = buf.readUInt32BE(20);
    t.note(`PNG dimensions: ${w}x${hgt}, bytes=${buf.length}, name=${d.name}`);
    t.assert(w === expectedW, `resized width = ${expectedW}px exact (got ${w})`);
    t.assert(hgt === expectedH, `resized height = ${expectedH}px exact (got ${hgt})`);
  }
}
