import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  // (1) Page loads with right heading/controls
  await t.goto();
  const h = ((await t.heading()) || '').trim();
  t.note(`heading: ${h}`);
  t.assert(/convert ico to avif/i.test(h), `heading is "Convert ICO to AVIF" (got: ${h})`);

  const controls = await t.page.evaluate(() => {
    const btns = [...document.querySelectorAll('button')].map((b) => (b.textContent || '').trim()).filter(Boolean);
    const inputs = [...document.querySelectorAll('input')].map((i) => ({
      type: i.type, name: i.getAttribute('name') || '', id: i.id || '',
      accept: i.getAttribute('accept') || '',
    }));
    const body = document.body.innerText || '';
    return {
      btns, inputs,
      hasIcoHint: /ICO \(\.ico\)/.test(body),
      hasQuality: /AVIF quality/.test(body),
      hasWidth: /Width \(px\)/.test(body),
      hasHeight: /Height \(px\)/.test(body),
      hasTrySample: btns.some((b) => /try sample/i.test(b)),
    };
  }).catch((e) => ({ error: String(e) }));
  t.note(`controls: ${JSON.stringify(controls).slice(0, 1800)}`);
  t.assert((controls.inputs || []).some((i) => i.type === 'file' && /\.ico/i.test(i.accept || '')), 'ICO file upload input present');
  t.assert(controls.hasIcoHint, 'page shows ICO (.ico) source hint');
  t.assert((controls.btns || []).some((b) => /convert ico to avif/i.test(b)), 'Convert ICO to AVIF button present');
  // Fields are present by name (width/height/quality inputs in controls list); body-regex form varies with rendering.
  const hasNamed = ['width', 'height', 'quality'].every((n) => (controls.inputs || []).some((i) => i.name === n));
  t.assert(hasNamed, `width/height/AVIF quality fields present by name (got ${JSON.stringify((controls.inputs || []).map((i) => i.name))})`);

  // (2) PRIMARY real use case with OWN realistic input: real ICO fixture from repo tests
  const icoPath = '/Users/sai/Documents/Scribbleminds/tests/fixtures/image-tools/red-and-transparent.ico';
  t.assert(fs.existsSync(icoPath), `real ICO fixture exists at ${icoPath}`);
  if (!fs.existsSync(icoPath)) return;
  const icoBuf = fs.readFileSync(icoPath);
  // ICO header: reserved 00 00, type 01 00, count 01 00; first entry width byte 48, height 24
  const icoCount = icoBuf.readUInt16LE ? icoBuf.readUInt16LE(4) : -1;
  const icoW = icoBuf.length > 6 ? icoBuf[6] : -1;
  const icoH = icoBuf.length > 7 ? icoBuf[7] : -1;
  t.note(`ICO bytes=${icoBuf.length} magic=${icoBuf.subarray(0, 4).toString('hex')} count=${icoCount} firstEntry=${icoW}x${icoH}`);
  t.assert(icoBuf.length > 1000, `real ICO non-trivial size (${icoBuf.length} bytes)`);
  t.assert(icoBuf[0] === 0 && icoBuf[1] === 0 && icoBuf[2] === 1 && icoBuf[3] === 0, 'ICO magic 00 00 01 00 present');
  t.assert(icoCount === 1 && icoW === 48 && icoH === 24, `ICO header describes 48x24 single icon (count=${icoCount}, ${icoW}x${icoH})`);

  await t.uploadFirst([icoPath]);
  await t.page.waitForTimeout(800);

  let recognized = false;
  for (let i = 0; i < 20; i++) {
    const state = await t.page.evaluate(() => {
      const txt = document.body.innerText || '';
      const btn = [...document.querySelectorAll('button')].find((b) => /convert ico to avif/i.test(b.textContent || ''));
      return { hasName: txt.includes('red-and-transparent.ico'), btnDisabled: btn ? btn.disabled : null, mentions48: /48/.test(txt) };
    }).catch(() => null);
    t.note(`after-upload poll ${i}: ${JSON.stringify(state)}`);
    if (state && state.hasName) { recognized = true; break; }
    await t.page.waitForTimeout(500);
  }
  t.assert(recognized, 'uploaded red-and-transparent.ico filename is shown/recognized');

  // Custom action (not sample-only, not defaults): resize to 24x12 (half of 48x24, preserves aspect) + quality 70 (default 85)
  await t.fill('width', '24');
  await t.fill('height', '12');
  await t.fill('quality', '70');
  const wVal = await t.page.locator('input[name="width"]').first().inputValue().catch(() => '');
  const hVal = await t.page.locator('input[name="height"]').first().inputValue().catch(() => '');
  const qVal = await t.page.locator('input[name="quality"]').first().inputValue().catch(() => '');
  t.note(`custom fields width=${wVal} height=${hVal} quality=${qVal}`);
  t.assert(wVal === '24', `width set to 24 (got "${wVal}")`);
  t.assert(hVal === '12', `height set to 12 (got "${hVal}")`);
  t.assert(qVal === '70', `quality set to 70 (got "${qVal}")`);

  // (3) Run tool like a customer: click primary action button
  let clicked = false;
  try {
    const btn = t.page.getByRole('button', { name: /convert ico to avif/i }).first();
    await btn.waitFor({ state: 'visible', timeout: 10000 });
    for (let i = 0; i < 20; i++) { if (await btn.isEnabled().catch(() => false)) break; await t.page.waitForTimeout(400); }
    await btn.click({ timeout: 5000 });
    clicked = true;
  } catch (e) {
    t.note(`primary click failed: ${String(e).slice(0, 300)}`);
  }
  t.note(`primary Convert ICO to AVIF clicked: ${clicked}`);
  t.assert(clicked, 'clicked primary Convert ICO to AVIF button');

  // (4) Poll until output reflects OUR custom input (24x12 / red-and-transparent.avif), not placeholder/default
  let settled = null;
  for (let i = 0; i < 120; i++) {
    const err = await t.errorText().catch(() => '');
    const out = await t.outputText().catch(() => '');
    const info = await t.page.evaluate(() => {
      const a = [...document.querySelectorAll('a')].find((x) => /download/i.test(x.textContent || ''));
      const txt = document.body.innerText || '';
      return {
        dl: a ? { text: (a.textContent || '').trim().slice(0, 160), href: (a.getAttribute('href') || '').slice(0, 60), download: a.getAttribute('download') || '' } : null,
        mentionsAvif: /\.avif/i.test(txt),
        mentionsCustomBase: /red-and-transparent\.avif/i.test(txt),
        mentions24x12: /24\s*[x×]\s*12/.test(txt),
      };
    }).catch(() => null);
    if (err) { settled = { kind: 'error', error: err, out, info }; break; }
    if (info && info.dl && info.mentionsAvif) { settled = { kind: 'output', out, info }; break; }
    if (t.downloads && t.downloads.length) { settled = { kind: 'output', out, info }; break; }
    await t.page.waitForTimeout(500);
  }
  t.note(`settled: ${JSON.stringify(settled)}`);
  if (settled && settled.kind === 'error') {
    t.assert(false, `tool error: ${settled.error}`);
    return;
  }
  t.assert(settled && settled.kind === 'output', `produced output for custom ICO (kind=${settled && settled.kind})`);
  const outText = (settled && settled.out) || '';
  t.note(`outputText: ${outText.slice(0, 600)}`);
  // Note (not hard assert) whether page text itself spells the custom dims/name — file bytes below are authoritative.
  t.note(`settled info mentionsCustomBase=${settled && settled.info && settled.info.mentionsCustomBase} mentions24x12=${settled && settled.info && settled.info.mentions24x12}`);

  // Capture download via harness helpers
  let dlClicked = false;
  for (let i = 0; i < 20 && !dlClicked; i++) {
    dlClicked = await t.clickDownloadLink().catch(() => false);
    if (!dlClicked) await t.page.waitForTimeout(800);
  }
  t.note(`download link clicked: ${dlClicked}`);
  await t.page.waitForTimeout(1200);
  for (let i = 0; i < 20 && (!t.downloads || t.downloads.length === 0); i++) await t.page.waitForTimeout(500);
  const saved = await t.saveDownloads();
  t.note(`saved downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, `download captured (${saved.length})`);
  t.assert(dlClicked || saved.length > 0, 'download link was clickable / download captured');

  if (saved.length) {
    t.assert(saved.every((d) => d.bytes > 0), 'download(s) non-empty');
    t.assert(saved.some((d) => /\.avif$/i.test(d.name)), `download filename ends .avif (got ${saved.map((d) => d.name).join(',')})`);
    const dlDir = path.join(process.cwd(), '.scratch', 'downloads', 'ico-to-avif');
    const avifEntry = saved.find((d) => /\.avif$/i.test(d.name)) || saved[0];
    const fpath = path.join(dlDir, avifEntry.name);
    t.assert(fs.existsSync(fpath), `downloaded file readable at ${fpath}`);
    if (fs.existsSync(fpath)) {
      const buf = fs.readFileSync(fpath);
      const ftyp = buf.length >= 12 ? buf.subarray(4, 8).toString() : '';
      const brand = buf.length >= 12 ? buf.subarray(8, 12).toString() : '';
      t.note(`avif header: ftyp="${ftyp}" brand="${brand}" bytes=${buf.length} hex=${buf.subarray(0, 20).toString('hex')}`);
      t.assert(ftyp === 'ftyp', `AVIF ISOBMFF ftyp box present (got "${ftyp}")`);
      t.assert(/avif|avis|mif1|msf1|miaf/i.test(brand), `AVIF brand present (got "${brand}")`);
      t.assert(buf.length > 100, `AVIF download >100 bytes (got ${buf.length})`);
      // Semantic dims: ispe box must be our custom 24x12 (half of source 48x24), proving resize applied to OUR file
      const idx = buf.indexOf(Buffer.from('ispe'));
      let dims = null;
      if (idx >= 0 && buf.length >= idx + 16) {
        dims = { w: buf.readUInt32BE(idx + 8), h: buf.readUInt32BE(idx + 12) };
      }
      t.note(`ispe dims: ${JSON.stringify(dims)}`);
      t.assert(dims && dims.w === 24 && dims.h === 12, `AVIF dimensions match custom resize 24x12 from 48x24 ICO (got ${dims ? dims.w + 'x' + dims.h : 'none'})`);
    }
  }
}
