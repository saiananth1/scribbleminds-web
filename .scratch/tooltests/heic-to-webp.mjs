export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || "";
  t.note(`heading: ${h}`);
  t.assert(/Convert HEIC to WebP/i.test(h), `heading is Convert HEIC to WebP: ${h}`);

  const controls = await t.page.evaluate(() => {
    const file = document.querySelector('input[type="file"]');
    const fields = [...document.querySelectorAll('input[name="width"], input[name="height"], input[name="quality"]')].map((el) => el.name);
    const buttons = [...document.querySelectorAll('button')].map((b) => (b.textContent || '').trim()).filter(Boolean);
    return {
      accept: file ? file.getAttribute('accept') || '' : '',
      fields,
      buttons,
    };
  });
  t.note(`controls: ${JSON.stringify(controls)}`);
  t.assert(/heic/i.test(controls.accept), `file input accepts HEIC: ${controls.accept}`);
  t.assert(controls.fields.includes('width') && controls.fields.includes('height') && controls.fields.includes('quality'), `width/height/quality fields present: ${controls.fields.join(',')}`);
  t.assert(controls.buttons.some((b) => /Convert HEIC to WebP/i.test(b)), `primary Convert button present: ${controls.buttons.join(' | ')}`);

  // Realistic customer input: a full-size 4032x3024 iPhone HEIC photo from the repo fixtures.
  const heicPath = '/Users/sai/Documents/Scribbleminds/tests/fixtures/image-tools/phone-size.heic';
  await t.uploadFirst([heicPath]);
  await t.page.waitForTimeout(800);
  // The app consumes the File and may clear the input; verify via UI state instead:
  // preview meta naming the file / Convert button becoming enabled.
  const selected = await t.page.evaluate(() => {
    const f = document.querySelector('input[type="file"]');
    const meta = document.querySelector('[data-generic-meta], [data-converter-meta]');
    const runBtn = document.querySelector('button[data-run]');
    return {
      inputName: f && f.files && f.files[0] ? f.files[0].name : '',
      meta: meta ? (meta.textContent || '').trim() : '',
      runDisabled: runBtn ? runBtn.disabled : null,
      bodyHasName: (document.body.innerText || '').includes('phone-size.heic'),
    };
  });
  t.note(`selected state: ${JSON.stringify(selected)}`);
  t.assert(selected.inputName === 'phone-size.heic' || selected.bodyHasName || /phone-size\.heic/.test(selected.meta) || selected.runDisabled === false, `uploaded phone-size.heic accepted by UI: ${JSON.stringify(selected)}`);

  // Custom customer choice: resize to fit 800x600 at WebP quality 80 (source is 4032x3024, 4:3).
  await t.fill('width', '800');
  await t.fill('height', '600');
  await t.fill('quality', '80');
  const fieldValues = await t.page.evaluate(() => ({
    width: document.querySelector('input[name="width"]')?.value || '',
    height: document.querySelector('input[name="height"]')?.value || '',
    quality: document.querySelector('input[name="quality"]')?.value || '',
  }));
  t.note(`field values: ${JSON.stringify(fieldValues)}`);
  t.assert(fieldValues.width === '800' && fieldValues.height === '600' && fieldValues.quality === '80', `custom size/quality set: ${JSON.stringify(fieldValues)}`);

  await t.clickButton(/Convert HEIC to WebP/i);

  // Poll until a real download link reflecting OUR input appears (not placeholder output).
  let dims = null;
  let err = '';
  let output = '';
  const started = Date.now();
  while (Date.now() - started < 120000) {
    err = await t.errorText();
    if (err) break;
    output = await t.outputText();
    const state = await t.page.evaluate(async () => {
      const anchors = [...document.querySelectorAll('a')];
      const link = anchors.find((a) => /download/i.test(a.textContent || '') && ((a).hasAttribute('download') || (a.getAttribute('href') || '').startsWith('blob:')));
      if (!link) return { ready: false };
      const href = link.getAttribute('href') || '';
      const name = link.getAttribute('download') || (link.textContent || '').trim();
      try {
        const res = await fetch(href);
        const blob = await res.blob();
        const bmp = await createImageBitmap(blob);
        return { ready: true, name, width: bmp.width, height: bmp.height, type: blob.type, size: blob.size };
      } catch (e) {
        return { ready: true, name, decodeError: String(e) };
      }
    }).catch((e) => ({ ready: false, evalError: String(e) }));
    if (state && state.ready) {
      dims = state;
      t.note(`result link state: ${JSON.stringify(state)} output=${output}`);
      break;
    }
    await t.page.waitForTimeout(1000);
  }
  t.note(`error after poll: ${err} | output: ${output}`);
  t.assert(!err, `no tool error after conversion${err ? `: ${err}` : ''}`);
  t.assert(!!dims, 'download link/blob produced');
  if (dims) {
    t.assert(dims.width === 800 && dims.height === 600, `downloaded WebP dimensions are custom 800x600 (got ${dims.width}x${dims.height})`);
    t.assert(/webp/i.test(dims.name || '') || /webp/i.test(dims.type || ''), `result is WebP (${dims.name} / ${dims.type})`);
    t.assert((dims.size || 0) > 0, `result blob non-empty (${dims.size} bytes)`);
  }
  t.assert(/ready to download/i.test(output) || !!dims, `success output shown: ${output}`);

  if (dims) {
    await t.clickDownloadLink();
    await t.page.waitForTimeout(800);
    const saved = await t.saveDownloads();
    t.note(`saved downloads: ${JSON.stringify(saved)}`);
    t.assert(saved.length > 0, 'a download was captured');
    if (saved.length) {
      t.assert(saved.some((d) => d.bytes > 0), `download non-empty: ${JSON.stringify(saved)}`);
      t.assert(saved.some((d) => d.magic === 'webp'), `download magic is webp (RIFF/WEBP): ${JSON.stringify(saved)}`);
      t.assert(saved.some((d) => /\.webp$/i.test(d.name)), `download filename ends .webp: ${saved.map((d) => d.name).join(',')}`);
    }
  }
}
