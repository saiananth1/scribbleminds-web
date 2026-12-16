import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();

  const heading = ((await t.heading()) || '').trim();
  t.assert(/combine images/i.test(heading), `heading is Combine Images...: "${heading}"`);
  t.note(`heading=${heading}`);

  // Controls present
  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, `file input present (count=${fileCount})`);
  const multiple = await t.page.locator('input[type="file"]').first().evaluate((el) => !!el.multiple).catch(() => false);
  t.assert(multiple === true, `file input allows multiple selection (multiple=${multiple})`);

  const directionCount = await t.page.locator('[name="direction"]').count();
  const gapCount = await t.page.locator('[name="gap"]').count();
  t.assert(directionCount > 0, `direction field present (count=${directionCount})`);
  t.assert(gapCount > 0, `gap field present (count=${gapCount})`);

  const btnCount = await t.page.getByRole('button', { name: /combine images/i }).count();
  t.assert(btnCount > 0, `Combine Images primary button present (count=${btnCount})`);

  const bodyBefore = await t.page.evaluate(() => document.body.innerText || '');
  t.assert(/Images to stitch/i.test(bodyBefore), 'Images to stitch label visible');
  t.assert(/Direction/i.test(bodyBefore), 'Direction label visible');
  t.assert(/Gap/i.test(bodyBefore), 'Gap label visible');

  // Fixtures: sample.png 480x300, sample2.png 300x220 (verified from PNG IHDR)
  for (const name of ['sample.png', 'sample2.png']) {
    const buf = fs.readFileSync(path.join(t.fixtures, name));
    const w = buf.readUInt32BE(16);
    const h = buf.readUInt32BE(20);
    t.note(`${name}: bytes=${buf.length} magic=${buf.subarray(0, 4).toString('hex')} ${w}x${h}`);
    t.assert(buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47, `${name} has PNG magic`);
  }
  // Expected custom result: horizontal, gap=20 -> width 480+300+20=800, height max(300,220)=300

  // PRIMARY real use case with OWN realistic input (not Try sample):
  // upload two own fixture screenshots/photos and choose horizontal row + 20px gap
  await t.uploadFirst(['sample.png', 'sample2.png']);
  await t.page.waitForTimeout(600);

  // Show chosen filenames somewhere in UI if listed
  const afterUpload = await t.page.evaluate(() => document.body.innerText || '');
  t.note(`afterUpload snippet=${afterUpload.slice(0, 600).replace(/\n/g, ' | ')}`);

  // Set direction=horizontal (select) and gap=20 via harness fill-by-name
  try {
    await t.fill('direction', 'horizontal');
  } catch (e) {
    t.note(`fill direction failed: ${String(e).slice(0, 200)}`);
    // fallback: select by visible label text
    const sel = t.page.locator('select[name="direction"]').first();
    if (await sel.count()) await sel.selectOption({ label: /horizontal/i }).catch(async () => { await sel.selectOption('horizontal'); });
    else {
      // radio / button style fallback
      await t.page.getByRole('radio', { name: /horizontal/i }).first().click().catch(async () => {
        await t.page.getByText(/Horizontal row/i).first().click();
      });
    }
  }
  try {
    await t.fill('gap', '20');
  } catch (e) {
    t.note(`fill gap failed: ${String(e).slice(0, 200)}`);
    await t.page.locator('input[name="gap"]').first().fill('20');
  }
  await t.page.waitForTimeout(300);

  // Verify fields hold our values
  const dirVal = await t.page.evaluate(() => {
    const el = document.querySelector('[name="direction"]');
    if (!el) return '';
    // for select, read selected option text+value; for input/radio, value/checked
    if (el.tagName === 'SELECT') {
      const opt = el.options[el.selectedIndex];
      return `${el.value}|${opt ? opt.textContent.trim() : ''}`;
    }
    return String(el.value || '');
  }).catch(() => '');
  t.note(`direction value=${dirVal}`);
  t.assert(/horizontal/i.test(dirVal), `direction field holds horizontal (got "${dirVal}")`);

  const gapVal = await t.page.locator('input[name="gap"]').first().inputValue().catch(() => {
    return t.page.evaluate(() => document.querySelector('[name="gap"]')?.value || '');
  });
  t.note(`gap value=${gapVal}`);
  t.assert(String(gapVal) === '20', `gap field holds 20 (got "${gapVal}")`);

  const fileVal = await t.page.locator('input[type="file"]').first().evaluate((el) => {
    return Array.from(el.files || []).map((f) => `${f.name}:${f.size}`).join(',');
  }).catch(() => '');
  t.note(`selected files=${fileVal}`);
  t.assert(/sample\.png/.test(fileVal) && /sample2\.png/.test(fileVal), `two fixture files selected: ${fileVal}`);

  // Run the way a customer would
  await t.clickButton(/combine images/i);
  await t.page.waitForTimeout(800);

  const settled = await t.waitSettled(30000);
  t.note(`settled kind=${settled.kind} error=${settled.error || ''} output=${(settled.output || '').slice(0, 500)}`);

  const err = await t.errorText();
  t.assert(!err, `no tool error shown${err ? `: ${err}` : ''}`);
  t.assert(settled.kind === 'output', `tool produced output/download (kind=${settled.kind})`);

  const body = await t.page.evaluate(() => document.body.innerText || '');
  const out = `${settled.output || ''}\n${body}`;
  t.note(`body snippet: ${body.slice(0, 1500).replace(/\n/g, ' | ')}`);

  // Semantic verification: meta text from tool implementation
  // Joined 2 images (800 × 300 px).  Accept either × char or x.
  const hasJoined = /Joined\s+2\s+images/i.test(out);
  const hasDims = /800\s*[×x]\s*300/i.test(out);
  t.assert(hasJoined, 'output meta says Joined 2 images');
  t.assert(hasDims, 'output meta says 800 x 300 px (480 + 300 + 20 gap, max height 300)');

  // Download verification: PNG magic, non-empty, combined.png, and IHDR dims 800x300
  const dlClicked = await t.clickDownloadLink().catch(() => false);
  t.note(`downloadLinkClicked=${dlClicked}`);
  await t.page.waitForTimeout(800);
  const saved = await t.saveDownloads();
  t.note(`savedDownloads=${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, `download captured via clickDownloadLink+saveDownloads (count=${saved.length}, clicked=${dlClicked})`);

  if (saved.length) {
    const d = saved[0];
    t.assert(d.bytes > 1000, `download non-empty (>1k: ${d.bytes} bytes, name=${d.name})`);
    t.assert(d.magic === 'png', `download magic is png (got ${d.magic})`);
    t.assert(/combined\.png/i.test(d.name || ''), `download filename is combined.png (got ${d.name})`);

    // Read saved file PNG IHDR for exact dimensions
    const dest = path.join(process.cwd(), '.scratch', 'downloads', 'image-combine', d.name);
    try {
      const buf = fs.readFileSync(dest);
      const w = buf.readUInt32BE(16);
      const h = buf.readUInt32BE(20);
      t.note(`download IHDR ${w}x${h} bytes=${buf.length} path=${dest}`);
      t.assert(w === 800 && h === 300, `download PNG dimensions are 800x300 (got ${w}x${h})`);
    } catch (e) {
      t.note(`read download failed: ${String(e).slice(0, 200)} (dest=${dest})`);
      t.assert(false, `could read saved download to verify dims: ${String(e).slice(0, 120)}`);
    }
  }

  await t.screenshot().catch(() => {});
}
