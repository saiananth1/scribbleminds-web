export default async function run(t) {
  await t.goto();
  const h = await t.heading();
  t.note(`heading: ${h}`);
  t.assert(/image converter/i.test(h || ''), `heading is Image Converter: ${h}`);

  // Discover controls (for evidence / picking the right selectors)
  const controls = await t.page.evaluate(() => {
    const btns = [...document.querySelectorAll('button')].map((b) => (b.textContent || '').trim()).filter(Boolean);
    const selects = [...document.querySelectorAll('select')].map((s) => ({
      name: s.getAttribute('name') || '', id: s.id || '',
      options: [...s.options].map((o) => `${o.value}:${o.textContent.trim()}`),
      value: s.value,
    }));
    const inputs = [...document.querySelectorAll('input')].map((i) => ({
      type: i.type, name: i.getAttribute('name') || '', id: i.id || '',
      accept: i.getAttribute('accept') || '', value: i.value,
    }));
    const labels = [...document.querySelectorAll('label')].map((l) => (l.textContent || '').trim()).filter(Boolean).slice(0, 20);
    return { btns, selects, inputs, labels };
  }).catch((e) => ({ error: String(e) }));
  t.note(`controls: ${JSON.stringify(controls).slice(0, 1500)}`);
  t.assert((controls.inputs || []).some((i) => i.type === 'file'), 'file upload input present');

  // PRIMARY custom use case: upload our sample.png and convert PNG -> JPG at quality 75
  await t.uploadFirst(['sample.png']);
  await t.page.waitForTimeout(800);

  // Show the uploaded file is recognized before converting
  const afterUpload = await t.page.evaluate(() => document.body.innerText.slice(0, 2000)).catch(() => '');
  t.note(`after upload body snippet: ${afterUpload.slice(0, 600)}`);

  // Set target format to JPG (non-default; default is png) — try harness fill first, then raw select, then segmented buttons
  let formatSet = false;
  try {
    await t.fill('format', 'jpg');
    formatSet = true;
    t.note('format set via t.fill(format,jpg)');
  } catch (e) {
    t.note(`t.fill(format) failed: ${String(e).slice(0, 200)}`);
  }
  if (!formatSet) {
    try {
      const sel = t.page.locator('select').first();
      if (await sel.count()) { await sel.selectOption('jpg'); formatSet = true; t.note('format set via first select selectOption(jpg)'); }
    } catch (e) { t.note(`selectOption failed: ${String(e).slice(0, 200)}`); }
  }
  if (!formatSet) {
    try {
      await t.page.getByRole('button', { name: /^(jpg|jpeg)$/i }).first().click({ timeout: 3000 });
      formatSet = true; t.note('format set via JPG button');
    } catch (e) { t.note(`JPG button failed: ${String(e).slice(0, 200)}`); }
  }
  // Verify the select value if a select exists; segmented buttons are verified by output below
  const fmtCheck = await t.page.evaluate(() => {
    const sels = [...document.querySelectorAll('select')].map((s) => s.value);
    const pressed = [...document.querySelectorAll('button[aria-pressed="true"], button[data-active="true"], button[aria-selected="true"]')].map((b) => b.textContent.trim());
    return { sels, pressed };
  }).catch(() => ({}));
  t.note(`format check: ${JSON.stringify(fmtCheck)} formatSet=${formatSet}`);

  // Set quality to 75 (realistic custom value, non-default 85) if a quality field exists
  try {
    await t.fill('quality', '75');
    t.note('quality set to 75 via t.fill');
  } catch (e) {
    try {
      const q = t.page.locator('input[name="quality"], input[id*="quality"]').first();
      if (await q.count()) { await q.fill('75'); t.note('quality set via locator'); }
      else t.note('no quality field found; proceeding with default');
    } catch (e2) { t.note(`quality fallback failed: ${String(e2).slice(0, 150)}`); }
  }

  // Click the primary action button (Convert / Image Converter), avoiding Download/Try sample
  let clicked = '';
  const candidates = [/^convert/i, /convert images/i, /image converter/i, /^run/i];
  for (const re of candidates) {
    try {
      const btn = t.page.getByRole('button', { name: re }).first();
      if (await btn.count()) { await btn.click({ timeout: 4000 }); clicked = String(re); break; }
    } catch (e) { t.note(`click ${re} failed: ${String(e).slice(0, 150)}`); }
  }
  t.note(`primary button clicked via: ${clicked}`);
  t.assert(!!clicked, 'clicked primary convert button');

  // Poll until output reflects OUR conversion (JPG), not placeholder/default output
  let settled = null;
  for (let i = 0; i < 40; i++) {
    const err = await t.errorText().catch(() => '');
    const out = await t.outputText().catch(() => '');
    const hasDl = await t.page.evaluate(() => {
      const a = [...document.querySelectorAll('a')].find((x) => /download/i.test(x.textContent || ''));
      return a ? { text: (a.textContent || '').trim(), href: (a.getAttribute('href') || '').slice(0, 80), download: a.getAttribute('download') || '' } : null;
    }).catch(() => null);
    if (err) { settled = { kind: 'error', error: err, out, hasDl }; break; }
    if (hasDl || /jpg|jpeg|converted/i.test(out)) { settled = { kind: 'output', out, hasDl }; break; }
    await t.page.waitForTimeout(500);
  }
  t.note(`settled: ${JSON.stringify(settled)}`);
  t.assert(settled && settled.kind === 'output', `produced output (kind=${settled && settled.kind})`);
  if (settled && settled.kind === 'error') { t.assert(false, `tool error: ${settled.error}`); return; }

  const outText = (settled && settled.out) || (await t.outputText().catch(() => ''));
  t.assert(/converted[^.]*jpg|jpg/i.test(outText || '') || !!(settled && settled.hasDl), `output mentions JPG conversion or download present: "${(outText || '').slice(0, 200)}"`);

  // Capture the download like a customer
  const dlClicked = await t.clickDownloadLink().catch(() => false);
  t.note(`download link clicked: ${dlClicked}`);
  await t.page.waitForTimeout(1000);
  const saved = await t.saveDownloads();
  t.note(`saved downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, `download captured (${saved.length})`);
  if (saved.length) {
    t.assert(saved.every((d) => d.bytes > 0), 'download(s) non-empty');
    t.assert(saved.some((d) => d.magic === 'jpeg'), `download is JPEG magic (got ${saved.map((d) => d.magic).join(',')})`);
    t.assert(saved.some((d) => /\.jpe?g$/i.test(d.name)), `download filename ends .jpg/.jpeg (got ${saved.map((d) => d.name).join(',')})`);
  }
}
