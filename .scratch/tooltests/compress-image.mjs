import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading: ${h.trim()}`);
  t.assert(/compress image/i.test(h), `heading is "Compress image" (got: ${h.trim()})`);

  // Controls present as a customer would see them
  const fileCount = await t.page.locator('input[type="file"]').count().catch(() => 0);
  t.assert(fileCount > 0, `file picker present (count=${fileCount})`);

  const controls = await t.page.evaluate(() => ({
    bytes: document.querySelector('input[name="bytes"]')?.value || '',
    output: document.querySelector('select[name="output"]')?.value || '',
    outputOptions: [...(document.querySelector('select[name="output"]')?.options || [])].map((o) => o.value),
    downscale: !!document.querySelector('input[name="downscale"]'),
    runText: (document.querySelector('button[data-run]')?.textContent || '').trim(),
    buttons: [...document.querySelectorAll('button')].map((b) => (b.textContent || '').trim()).filter(Boolean),
  })).catch(() => ({}));
  t.note(`controls: ${JSON.stringify(controls)}`);
  t.assert(controls.bytes === '250000', `Maximum bytes default 250000 present (got ${controls.bytes})`);
  t.assert(controls.outputOptions?.includes('jpg') && controls.outputOptions?.includes('webp'), `Output format offers jpg/webp (got ${JSON.stringify(controls.outputOptions)})`);
  t.assert(controls.downscale === true, 'Allow smaller dimensions checkbox present');
  t.assert(/compress image/i.test(controls.runText || ''), `primary "Compress image" button present (got: ${controls.runText})`);

  // Original fixture size for semantic comparison
  const srcPath = path.join(t.fixtures, 'sample.png');
  const srcBytes = fs.statSync(srcPath).size;
  t.note(`source sample.png bytes=${srcBytes}`);
  t.assert(srcBytes > 100000, `source fixture is a large PNG (${srcBytes} bytes)`);

  // PRIMARY real use case with OWN input (not Try sample):
  // upload my own 480x300 sample.png and demand a strict 20,000-byte ceiling as WebP
  // (non-default: default is 250,000 bytes JPG), like a portal that only accepts <=20 KB.
  const CAP = 20000;
  await t.uploadFirst(['sample.png']);
  await t.page.waitForTimeout(800);
  const fileStatus = await t.page.evaluate(() => {
    const el = document.querySelector('[data-wb-file-label]');
    return el ? (el.textContent || '').trim() : document.body.innerText.slice(0, 2000);
  }).catch(() => '');
  t.note(`file status after upload: ${String(fileStatus).slice(0, 300)}`);

  await t.fill('bytes', String(CAP));
  await t.fill('output', 'webp');
  const setVals = await t.page.evaluate(() => ({
    bytes: document.querySelector('input[name="bytes"]')?.value || '',
    output: document.querySelector('select[name="output"]')?.value || '',
  })).catch(() => ({}));
  t.note(`custom settings: ${JSON.stringify(setVals)}`);
  t.assert(setVals.bytes === String(CAP), `custom Maximum bytes set to ${CAP} (got ${setVals.bytes})`);
  t.assert(setVals.output === 'webp', `custom Output format set to webp (got ${setVals.output})`);

  // Run the way a customer would
  await t.clickButton(/compress image/i);

  // Poll until output reflects OUR custom input (sample-compress.webp under the 20k cap),
  // not placeholder/default JPG output. waitSettled alone can false-positive.
  let out = '';
  let err = '';
  let meta = '';
  let body = '';
  let dlLink = '';
  const started = Date.now();
  while (Date.now() - started < 60000) {
    out = await t.outputText().catch(() => '');
    err = await t.errorText().catch(() => '');
    body = await t.page.evaluate(() => document.body.innerText).catch(() => '');
    meta = await t.page.evaluate(() => document.querySelector('[data-wb-meta]')?.textContent?.trim() || '').catch(() => '');
    dlLink = await t.page.evaluate(() => {
      const a = [...document.querySelectorAll('a')].find((x) => /download/i.test(x.textContent || '') && /sample-compress\.webp/i.test(x.textContent || ''));
      return a ? (a.textContent || '').trim() : '';
    }).catch(() => '');
    if (err) break;
    if (dlLink && /Your image is ready to download/i.test(`${out} ${body} ${meta}`)) break;
    await t.page.waitForTimeout(500);
  }
  const combined = `${out}\n${meta}\n${body}`;
  t.note(`outputText: ${(out || '').slice(0, 500)}`);
  t.note(`meta: ${meta.slice(0, 500)}`);
  t.note(`downloadLink: ${dlLink}`);
  t.note(`error: ${err}`);

  t.assert(!err, `no tool error (got: ${err || 'none'})`);
  t.assert(/Your image is ready to download/i.test(combined), 'output says "Your image is ready to download."');
  t.assert(/sample-compress\.webp/i.test(`${dlLink} ${combined}`), `result reflects custom WebP output sample-compress.webp (link=${dlLink})`);

  // Capture download and verify semantically: real WebP, within cap, smaller than source
  const clicked = await t.clickDownloadLink(/Download.*\.webp/i);
  t.note(`clickDownloadLink(webp): ${clicked}`);
  t.assert(clicked, 'download link clicked');
  await t.page.waitForTimeout(600);

  const dl = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(dl)}`);
  t.assert(dl.length > 0, 'download captured via clickDownloadLink+saveDownloads');
  if (dl.length > 0) {
    const d = dl[0];
    t.assert(d.bytes > 0, `download non-empty (${d.bytes} bytes)`);
    t.assert(d.bytes <= CAP, `download within custom ${CAP}-byte ceiling (${d.bytes} bytes)`);
    t.assert(d.bytes < srcBytes, `download smaller than source PNG (${d.bytes} < ${srcBytes})`);
    t.assert(d.magic === 'webp', `download magic is webp (got ${d.magic}, name=${d.name})`);
    t.assert(/sample-compress\.webp$/i.test(d.name || ''), `download filename is sample-compress.webp (got ${d.name})`);

    const dlPath = path.join(process.cwd(), '.scratch', 'downloads', 'compress-image', d.name);
    try {
      const buf = fs.readFileSync(dlPath);
      const riff = buf.subarray(0, 4).toString('ascii');
      const webp = buf.subarray(8, 12).toString('ascii');
      t.note(`file header RIFF=${riff} WEBP=${webp} size=${buf.length}`);
      t.assert(riff === 'RIFF' && webp === 'WEBP', `file is RIFF/WEBP (got ${riff}/${webp})`);
      t.assert(buf.length <= CAP, `saved file size <= ${CAP} (got ${buf.length})`);
    } catch (e) {
      t.assert(false, `could not read saved download at ${dlPath}: ${String(e).slice(0, 200)}`);
    }
  }
}
