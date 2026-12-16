import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const h = await t.heading();
  t.note(`heading: ${h}`);
  t.assert(/Batch Compress/i.test(h || ''), `heading is Batch Compress: ${h}`);

  const controls = await t.page.evaluate(() => {
    const fileInputs = [...document.querySelectorAll('input[type="file"]')].map((e) => ({
      name: e.getAttribute('name'), id: e.id, multiple: e.multiple, accept: e.getAttribute('accept') || '',
    }));
    const selects = [...document.querySelectorAll('select')].map((e) => ({
      name: e.getAttribute('name'), id: e.id,
      options: [...e.options].map((o) => o.value),
      value: e.value,
    }));
    const numbers = [...document.querySelectorAll('input[type="number"]')].map((e) => ({
      name: e.getAttribute('name'), id: e.id, value: e.value,
      label: (e.closest('label')?.textContent || e.getAttribute('aria-label') || '').trim().slice(0, 80),
    }));
    const buttons = [...document.querySelectorAll('button')].map((b) => (b.textContent || '').trim()).filter(Boolean);
    return { fileInputs, selects, numbers, buttons };
  });
  t.note(`controls: ${JSON.stringify(controls)}`);
  t.assert(controls.fileInputs.length > 0, 'file input present');
  t.assert(controls.fileInputs.some((f) => f.multiple), 'file input allows multiple files');
  t.assert(controls.buttons.some((b) => /Batch Compress/i.test(b)), `primary Batch Compress button present: ${controls.buttons.join(' | ')}`);
  t.assert(controls.selects.length > 0, 'format select present');

  // PRIMARY custom use case: upload two of my own fixture images (not Try sample)
  await t.uploadFirst(['sample.png', 'sample2.png']);
  await t.page.waitForTimeout(1000);
  const afterUpload = await t.page.evaluate(() => document.body.innerText.slice(0, 4000));
  t.note(`after upload body excerpt: ${afterUpload.replace(/\s+/g, ' ').slice(0, 600)}`);
  // File names may or may not be echoed; do not hard-fail on that alone, note it
  t.note(`uploaded names visible: sample.png=${afterUpload.includes('sample.png')} sample2.png=${afterUpload.includes('sample2.png')}`);

  // Set custom (non-default) settings: WebP at quality 55 (defaults are jpg/70)
  let formatSet = false;
  try {
    await t.fill('format', 'webp');
    formatSet = true;
    t.note('set format via t.fill(format, webp)');
  } catch (e) {
    t.note(`t.fill format failed: ${String(e).slice(0, 200)}`);
  }
  if (!formatSet) {
    await t.page.locator('select').first().selectOption('webp');
    formatSet = true;
    t.note('set format via first select selectOption(webp)');
  }
  let qualitySet = false;
  try {
    await t.fill('quality', '55');
    qualitySet = true;
    t.note('set quality via t.fill(quality, 55)');
  } catch (e) {
    t.note(`t.fill quality failed: ${String(e).slice(0, 200)}`);
  }
  if (!qualitySet) {
    const num = t.page.locator('input[type="number"]').first();
    await num.fill('55');
    qualitySet = true;
    t.note('set quality via first number input');
  }
  const settingsNow = await t.page.evaluate(() => ({
    selects: [...document.querySelectorAll('select')].map((e) => e.value),
    numbers: [...document.querySelectorAll('input[type="number"]')].map((e) => e.value),
  }));
  t.note(`settings now: ${JSON.stringify(settingsNow)}`);
  t.assert(settingsNow.selects.includes('webp'), `format set to webp (got ${settingsNow.selects.join(',')})`);
  t.assert(settingsNow.numbers.includes('55'), `quality set to 55 (got ${settingsNow.numbers.join(',')})`);

  // Run the way a customer would
  await t.clickButton(/Batch Compress/i);

  // Poll until output reflects OUR custom input (Converted 2 ... WEBP), not placeholder/default JPG
  let output = '';
  let err = '';
  const started = Date.now();
  while (Date.now() - started < 45000) {
    output = await t.outputText();
    err = await t.errorText();
    const body = await t.page.evaluate(() => document.body.innerText).catch(() => '');
    if (/Converted 2 image\(s\) to WEBP/i.test(output) || /Converted 2 image\(s\) to WEBP/i.test(body)) break;
    if (err) break;
    await t.page.waitForTimeout(500);
  }
  t.note(`output: ${output.slice(0, 500)}`);
  t.note(`error: ${err}`);
  t.assert(!err, `no tool error (err=${err})`);
  const fullText = `${output} ${await t.page.evaluate(() => document.body.innerText).catch(() => '')}`;
  t.assert(/Converted 2 image\(s\) to WEBP/i.test(fullText), 'output says Converted 2 image(s) to WEBP');

  const clicked = await t.clickDownloadLink();
  t.note(`clickDownloadLink: ${clicked}`);
  t.assert(clicked, 'download link clicked');

  const saved = await t.saveDownloads();
  t.note(`saved downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, 'at least one download captured');
  t.assert(saved.length > 0 && saved.every((d) => d.bytes > 0), 'download(s) non-empty');
  t.assert(saved.length > 0 && saved[0].magic === 'zip', `download magic is zip (got ${saved[0]?.magic})`);
  t.assert(saved.length > 0 && /zip/i.test(saved[0].name), `download is a zip archive: ${saved[0]?.name}`);

  // Semantic check inside the (stored) ZIP: entries should be the two webp files with RIFF/WEBP inner data
  if (saved.length > 0) {
    const dlPath = path.join(process.cwd(), '.scratch', 'downloads', 'batch-compress', saved[0].name);
    try {
      const buf = fs.readFileSync(dlPath);
      const latin = buf.toString('latin1');
      t.note(`zip bytes=${buf.length} contains sample.webp=${latin.includes('sample.webp')} sample2.webp=${latin.includes('sample2.webp')} RIFF=${latin.includes('RIFF')} WEBP=${latin.includes('WEBP')}`);
      t.assert(latin.includes('sample.webp'), 'zip contains sample.webp entry');
      t.assert(latin.includes('sample2.webp'), 'zip contains sample2.webp entry');
      t.assert(latin.includes('RIFF') && latin.includes('WEBP'), 'zip entries are WEBP (RIFF/WEBP signature)');
    } catch (e) {
      t.assert(false, `could not read saved zip at ${dlPath}: ${String(e).slice(0, 200)}`);
    }
  }
}
