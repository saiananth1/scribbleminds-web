import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();

  const heading = ((await t.heading()) || '').trim();
  t.note(`heading=${heading}`);
  t.assert(/contact\s*sheet/i.test(heading), `heading is Contact Sheet: "${heading}"`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, `file input present (count=${fileCount})`);
  const multiple = await t.page.locator('input[type="file"]').first().evaluate((el) => !!el.multiple).catch(() => false);
  t.assert(multiple === true, `file input allows multiple selection (multiple=${multiple})`);

  // Enumerate form controls for a robust fill (names may be id-based)
  const controlInfo = await t.page.evaluate(() => {
    return [...document.querySelectorAll('input, select, textarea')].map((el) => ({
      tag: el.tagName, type: el.getAttribute('type') || '', name: el.getAttribute('name') || '', id: el.id || '', value: el.value || '',
      labels: el.getAttribute('aria-label') || '',
    })).slice(0, 30);
  }).catch(() => []);
  t.note(`controls=${JSON.stringify(controlInfo)}`);

  const bodyBefore = await t.page.evaluate(() => document.body.innerText || '').catch(() => '');
  t.note(`bodyBefore=${bodyBefore.slice(0, 1200).replace(/\n/g, ' | ')}`);
  t.assert(/contact\s*sheet/i.test(bodyBefore), 'page body mentions Contact Sheet');
  t.assert(/column/i.test(bodyBefore), 'columns control label visible');
  t.assert(/cell/i.test(bodyBefore), 'cell width control label visible');

  const runText = await t.page.locator('button[data-run], [data-wb-run]').first().textContent().catch(() => '');
  t.note(`run button text=${(runText || '').trim()}`);
  t.assert(/contact\s*sheet/i.test(runText || ''), `primary Contact Sheet button present (got "${(runText || '').trim()}")`);

  // Verify fixtures are real images (own realistic inputs, not Try sample)
  for (const name of ['sample.png', 'sample2.png', 'photo.jpg']) {
    try {
      const buf = fs.readFileSync(path.join(t.fixtures, name));
      t.note(`${name}: bytes=${buf.length} magic=${buf.subarray(0, 2).toString('hex')}`);
      t.assert(buf.length > 1000, `${name} non-empty fixture (${buf.length} bytes)`);
      if (name.endsWith('.png')) {
        t.assert(buf[0] === 0x89 && buf[1] === 0x50, `${name} PNG magic`);
        t.note(`${name} dims=${buf.readUInt32BE(16)}x${buf.readUInt32BE(20)}`);
      } else {
        t.assert(buf[0] === 0xff && buf[1] === 0xd8, `${name} JPEG magic`);
      }
    } catch (e) {
      t.assert(false, `fixture ${name} readable: ${String(e).slice(0, 120)}`);
    }
  }

  // PRIMARY real use case: upload MY 3 images (sample.png, sample2.png, photo.jpg)
  // and set CUSTOM columns=2, cellWidth=200 (defaults are 3 / 320).
  // Expected implementation math (images-extras.ts contact-sheet):
  //   cols=2, rows=ceil(3/2)=2, cellW=200, cellH=200+28=228
  //   canvas = (2*200+20) x (2*228+20) = 420 x 476
  //   meta = "Contact sheet of 3 images (2 columns)."
  await t.uploadFirst(['sample.png', 'sample2.png', 'photo.jpg']);
  await t.page.waitForTimeout(700);

  const fileVal = await t.page.locator('input[type="file"]').first().evaluate((el) => {
    return Array.from(el.files || []).map((f) => `${f.name}:${f.size}`).join(',');
  }).catch(() => '');
  t.note(`selected files=${fileVal}`);
  t.assert(/sample\.png/.test(fileVal) && /sample2\.png/.test(fileVal) && /photo\.jpg/.test(fileVal),
    `three custom fixture files selected: ${fileVal}`);

  async function fillField(kind, value) {
    // Try harness fill-by-name first only if that selector exists (avoids long timeouts)
    const byName = t.page.locator(`[name="${kind === 'columns' ? 'columns' : 'cellWidth'}"]`).first();
    const byNameCount = await byName.count().catch(() => 0);
    if (byNameCount) {
      try { await byName.fill(String(value), { timeout: 5000 }); return `name:${kind}`; }
      catch (e) { t.note(`fill byName ${kind} failed ${String(e).slice(0, 120)}`); }
    }
    // Label-based
    const labelRe = kind === 'columns' ? /columns/i : /cell\s*width/i;
    try {
      const byLabel = t.page.getByLabel(labelRe).first();
      if (await byLabel.count()) { await byLabel.fill(String(value), { timeout: 5000 }); return `label:${kind}`; }
    } catch (e) { t.note(`fill byLabel ${kind} failed ${String(e).slice(0, 120)}`); }
    // Number-input order fallback: columns is first number input, cellWidth second
    const nums = t.page.locator('input[type="number"]');
    const ncount = await nums.count().catch(() => 0);
    const idx = kind === 'columns' ? 0 : 1;
    if (ncount > idx) { await nums.nth(idx).fill(String(value), { timeout: 5000 }); return `number[${idx}]`; }
    // Any input matching id-ish
    const byId = t.page.locator(kind === 'columns' ? '#columns, [id*="column" i]' : '#cellWidth, [id*="cell" i]').first();
    if (await byId.count()) { await byId.fill(String(value), { timeout: 5000 }); return `id:${kind}`; }
    throw new Error(`could not fill ${kind}`);
  }

  let howCols = '', howCell = '';
  try { howCols = await fillField('columns', '2'); } catch (e) { t.note(`columns fill failed: ${String(e).slice(0, 200)}`); }
  try { howCell = await fillField('cellWidth', '200'); } catch (e) { t.note(`cellWidth fill failed: ${String(e).slice(0, 200)}`); }
  t.note(`filled via columns=${howCols} cellWidth=${howCell}`);
  await t.page.waitForTimeout(400);

  const valsAfter = await t.page.evaluate(() => {
    return [...document.querySelectorAll('input')].map((el) => ({
      name: el.getAttribute('name') || '', id: el.id || '', type: el.getAttribute('type') || '', value: el.value || '',
    }));
  }).catch(() => []);
  t.note(`input values after fill=${JSON.stringify(valsAfter)}`);
  const allVals = valsAfter.map((v) => String(v.value));
  t.assert(allVals.includes('2'), `columns field holds custom value 2 (values=${allVals.join('|')})`);
  t.assert(allVals.includes('200'), `cellWidth field holds custom value 200 (values=${allVals.join('|')})`);

  // Run the way a customer would
  try {
    await t.clickButton(/contact\s*sheet/i);
  } catch (e) {
    t.note(`normal click blocked (${String(e).slice(0, 160)}), force-clicking primary run button`);
    await t.page.locator('button[data-run], [data-wb-run]').first().click({ force: true, timeout: 10000 });
  }

  // Poll ourselves: waitSettled() can false-positive on placeholder output.
  // Wait until meta reflects MY custom input (3 images, 2 columns) or error/timeout.
  let settledKind = 'timeout';
  let settledError = '';
  let lastMeta = '';
  for (let i = 0; i < 60; i++) {
    const errNow = await t.errorText().catch(() => '');
    if (errNow) { settledKind = 'error'; settledError = errNow; break; }
    const snap = await t.page.evaluate(() => {
      const meta = (document.querySelector('[data-wb-meta]')?.textContent || '').trim();
      const out = (document.querySelector('[data-wb-output]')?.textContent || '').trim();
      const hasImg = !!document.querySelector('[data-wb-output] img');
      const hasDl = [...document.querySelectorAll('a')].some((a) => /download/i.test(a.textContent || '') && (a.hasAttribute('download') || (a.getAttribute('href') || '').startsWith('blob:')));
      return { meta, out, hasImg, hasDl };
    }).catch(() => ({ meta: '', out: '', hasImg: false, hasDl: false }));
    lastMeta = snap.meta || '';
    if (/contact sheet of 3 images \(2 columns\)/i.test(`${snap.meta} ${snap.out}`) && (snap.hasDl || snap.hasImg)) {
      settledKind = 'output';
      break;
    }
    // intermediate ready signal (meta present) also acceptable to break later checks will verify
    if (snap.hasDl && /3 images/i.test(snap.meta || '')) { settledKind = 'output'; break; }
    await t.page.waitForTimeout(500);
  }
  t.note(`settled(polled): ${settledKind} error=${settledError} meta=${lastMeta}`);
  if (settledKind === 'error') {
    t.assert(false, `tool error: ${settledError}`);
    return;
  }
  t.assert(settledKind === 'output', 'contact-sheet run produced output reflecting custom 3-image/2-column input');

  // Also call harness waitSettled briefly for notes (output should already exist)
  const settled = await t.waitSettled(5000).catch(() => ({ kind: 'unknown', output: '' }));
  t.note(`harness waitSettled kind=${settled.kind} output=${(settled.output || '').slice(0, 300)}`);

  const meta = await t.page.locator('[data-wb-meta]').first().textContent().catch(() => '');
  const outputText = await t.outputText().catch(() => '');
  const combined = `${meta || ''} ${outputText || ''}`;
  t.note(`meta=${meta || ''} | outputText=${(outputText || '').slice(0, 300)}`);
  t.assert(/contact sheet of 3 images \(2 columns\)/i.test(combined),
    `meta reports "Contact sheet of 3 images (2 columns)" for custom input (got "${(combined || '').trim().slice(0, 200)}")`);

  const previewCount = await t.page.locator('[data-wb-output] img').count().catch(() => 0);
  t.note(`preview img count=${previewCount}`);
  t.assert(previewCount > 0, 'preview image rendered in output');

  // Semantic preview-dimension check: expected 420 x 476
  const previewDims = await t.page.evaluate(async () => {
    const imgs = [...document.querySelectorAll('[data-wb-output] img')];
    const img = imgs[imgs.length - 1];
    if (!img) return { ok: false, reason: 'no preview img' };
    if (!img.complete || !img.naturalWidth) await new Promise((r) => { img.onload = r; img.onerror = r; setTimeout(r, 3000); });
    return { ok: !!img.naturalWidth, w: img.naturalWidth, h: img.naturalHeight };
  }).catch((e) => ({ ok: false, reason: String(e).slice(0, 200) }));
  t.note(`preview dims=${JSON.stringify(previewDims)}`);
  if (previewDims.ok) {
    t.assert(previewDims.w === 420 && previewDims.h === 476,
      `preview dimensions 420x476 = 2 cols*200+20 x 2 rows*(200+28)+20 (got ${previewDims.w}x${previewDims.h})`);
  } else {
    t.note(`preview dims unavailable: ${previewDims.reason || ''} (download IHDR will be authoritative)`);
  }

  // Download verification
  const clicked = await t.clickDownloadLink().catch(() => false);
  t.note(`downloadLinkClicked=${clicked}`);
  t.assert(clicked, 'download link clicked');
  await t.page.waitForTimeout(800);
  const saved = await t.saveDownloads();
  t.note(`savedDownloads=${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, `download captured via clickDownloadLink+saveDownloads (count=${saved.length})`);

  if (saved.length) {
    const d = saved[0];
    t.assert(d.bytes > 1000, `download non-empty (>1k: ${d.bytes} bytes, name=${d.name})`);
    t.assert(d.magic === 'png', `download magic is png (got ${d.magic})`);
    t.assert(/contact-sheet\.png$/i.test(d.name || ''), `download filename is contact-sheet.png (got ${d.name})`);
    try {
      const dest = path.join(process.cwd(), '.scratch', 'downloads', 'contact-sheet', d.name);
      const buf = fs.readFileSync(dest);
      t.assert(buf.subarray(0, 8).toString('hex') === '89504e470d0a1a0a', 'download has PNG signature');
      const w = buf.readUInt32BE(16);
      const h = buf.readUInt32BE(20);
      t.note(`download IHDR ${w}x${h} bytes=${buf.length} path=${dest}`);
      t.assert(w === 420 && h === 476, `download PNG dimensions 420x476 for 2 cols/200px/3 images (got ${w}x${h})`);
    } catch (e) {
      t.note(`read download failed: ${String(e).slice(0, 200)}`);
      t.assert(false, `could read saved download for IHDR check: ${String(e).slice(0, 120)}`);
    }
  }

  const err = await t.errorText().catch(() => '');
  t.assert(!err, `no tool error shown${err ? `: ${err}` : ''}`);

  await t.screenshot().catch(() => {});
}
