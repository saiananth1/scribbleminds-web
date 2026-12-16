import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const h = await t.heading();
  t.note(`heading: ${h}`);
  t.assert(h && /Instagram Story Image/i.test(h), `heading is Instagram Story Image: "${h}"`);

  const controls = await t.page.evaluate(() => {
    const fileInputs = [...document.querySelectorAll('input[type="file"]')].map((e) => ({
      name: e.getAttribute('name'), id: e.id, accept: e.getAttribute('accept') || '',
    }));
    const selects = [...document.querySelectorAll('select')].map((e) => ({
      name: e.getAttribute('name'), id: e.id,
      options: [...e.options].map((o) => o.value), value: e.value,
    }));
    const colors = [...document.querySelectorAll('input[type="color"]')].map((e) => ({
      name: e.getAttribute('name'), value: e.value,
    }));
    const buttons = [...document.querySelectorAll('button')].map((b) => (b.textContent || '').trim()).filter(Boolean);
    return { fileInputs, selects, colors, buttons };
  });
  t.note(`controls: ${JSON.stringify(controls)}`);
  t.assert(controls.fileInputs.length > 0, 'file input present');
  t.assert(controls.fileInputs.some((f) => /png|jpg|jpeg/i.test(f.accept)), `file input accepts images: ${JSON.stringify(controls.fileInputs)}`);
  t.assert(controls.selects.some((s) => s.name === 'mode' && s.options.includes('cover') && s.options.includes('fit')), `mode select offers cover+fit: ${JSON.stringify(controls.selects)}`);
  t.assert(controls.buttons.some((b) => /Instagram Story Image/i.test(b)), `primary button present: ${controls.buttons.join(' | ')}`);
  t.assert(controls.colors.some((c) => c.name === 'background'), `background color input present: ${JSON.stringify(controls.colors)}`);

  // Primary custom use-case (not Try sample): upload my own photo.jpg (320x200 fixture)
  // and choose NON-default mode=fit with a custom background colour.
  await t.uploadFirst(['photo.jpg']);
  await t.page.waitForTimeout(800);
  const afterUpload = await t.page.locator('body').innerText().catch(() => '');
  t.note(`after-upload has photo.jpg=${afterUpload.includes('photo.jpg')}`);
  t.assert(/photo\.jpg/i.test(afterUpload), 'uploaded photo.jpg shown in UI');

  let modeSet = false;
  try {
    await t.fill('mode', 'fit');
    modeSet = true;
  } catch (e) {
    t.note(`t.fill mode failed: ${e.message}`);
  }
  if (!modeSet) {
    await t.page.locator('select[name="mode"]').first().selectOption('fit');
  }
  // custom background for fit mode
  try {
    await t.page.locator('input[name="background"], input[type="color"]').first().fill('#112244');
    t.note('set background #112244 via color input fill');
  } catch (e) {
    t.note(`background fill failed (non-fatal if default): ${e.message}`);
  }
  const settingsNow = await t.page.evaluate(() => ({
    mode: document.querySelector('select[name="mode"]')?.value || '',
    background: document.querySelector('input[type="color"]')?.value || '',
  }));
  t.note(`settings now: ${JSON.stringify(settingsNow)}`);
  t.assert(settingsNow.mode === 'fit', `mode set to custom fit (got ${settingsNow.mode})`);

  // Run like a customer
  await t.clickButton(/Instagram Story Image/i);
  t.note('clicked Instagram Story Image');

  // Poll until output reflects OUR custom input: photo.jpg 320x200 -> 1080x1920 (fit)
  let out = '';
  let err = '';
  let bodyAfter = '';
  const started = Date.now();
  while (Date.now() - started < 45000) {
    out = await t.outputText().catch(() => '');
    err = await t.errorText().catch(() => '');
    bodyAfter = await t.page.locator('body').innerText().catch(() => '');
    if (err) break;
    if (/1080\s*[×x]\s*1920/.test(out) && /\(fit\)/.test(out)) break;
    if (/Instagram story.*320.*1080.*1920.*fit/i.test(bodyAfter) && /Download/i.test(bodyAfter)) {
      // require output hook also eventually? keep polling a bit for out, but body match is strong
      if (out) break;
    }
    await t.page.waitForTimeout(500);
  }
  t.note(`outputHook: ${out.slice(0, 600)}`);
  t.note(`error: ${err}`);
  const combined = `${out}\n${bodyAfter}`;
  t.assert(!err, `no tool error (err=${err})`);
  t.assert(/1080\s*[×x]\s*1920/.test(combined), `output mentions target 1080x1920`);
  t.assert(/\(fit\)/.test(combined), `output mentions custom mode (fit)`);
  t.assert(/320\s*[×x]\s*200/.test(combined), `output mentions source 320x200 from photo.jpg`);
  t.assert(/Instagram story/i.test(combined), 'output labels Instagram story');

  const clicked = await t.clickDownloadLink(/Download/i);
  t.note(`clickDownloadLink: ${clicked}`);
  t.assert(clicked, 'download link present and clickable');

  for (let i = 0; i < 20 && (!t.downloads || t.downloads.length === 0); i++) {
    await t.page.waitForTimeout(500);
  }
  const dl = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(dl)}`);
  t.assert(dl.length > 0, `download captured: ${JSON.stringify(dl)}`);
  t.assert(dl.some((d) => d.bytes > 1000), `download non-empty >1000 bytes: ${JSON.stringify(dl)}`);
  t.assert(dl.some((d) => d.magic === 'png'), `download magic png: ${JSON.stringify(dl.map((d) => d.magic))}`);
  t.assert(dl.some((d) => /1080x1920\.png$/i.test(d.name)), `download filename ends 1080x1920.png: ${JSON.stringify(dl.map((d) => d.name))}`);
  t.assert(dl.some((d) => /photo-1080x1920\.png$/i.test(d.name)), `download is photo-1080x1920.png (custom stem): ${JSON.stringify(dl.map((d) => d.name))}`);

  // Semantic PNG check: IHDR width/height must be exactly 1080x1920
  const targetName = dl.find((d) => /photo-1080x1920\.png$/i.test(d.name))?.name || dl[0]?.name;
  const dlPath = path.join(process.cwd(), '.scratch', 'downloads', 'instagram-story-image', targetName || '');
  try {
    const buf = fs.readFileSync(dlPath);
    const isPng = buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
    t.assert(isPng, `file has PNG magic at ${dlPath} bytes=${buf.length}`);
    // IHDR is first chunk after 8-byte signature: length(4) type(4) width(4 BE) height(4 BE)
    const ihdrType = buf.subarray(12, 16).toString('ascii');
    const w = buf.readUInt32BE(16);
    const hgt = buf.readUInt32BE(20);
    t.note(`png ihdr type=${ihdrType} w=${w} h=${hgt} bytes=${buf.length}`);
    t.assert(ihdrType === 'IHDR', `first chunk IHDR (got ${ihdrType})`);
    t.assert(w === 1080, `PNG width ==1080 (got ${w})`);
    t.assert(hgt === 1920, `PNG height ==1920 (got ${hgt})`);
  } catch (e) {
    t.note(`png read failed ${dlPath}: ${e.message}`);
    t.assert(false, `could read downloaded PNG at ${dlPath}: ${e.message}`);
  }
}
