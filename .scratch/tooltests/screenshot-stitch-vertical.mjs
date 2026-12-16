import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const h = await t.heading();
  t.note(`heading: ${h}`);
  t.assert(/screenshot stitch vertical/i.test(h || ''), `heading is Screenshot Stitch Vertical: ${h}`);

  const fileInputCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileInputCount >= 1, `file input present (count=${fileInputCount})`);

  const buttonsBefore = await t.page.evaluate(() =>
    [...document.querySelectorAll('button')].map((b) => (b.textContent || '').trim()).filter(Boolean)
  ).catch(() => []);
  t.note(`buttons before: ${buttonsBefore.join(' | ')}`);
  t.assert(buttonsBefore.some((b) => /try sample/i.test(b)), 'Try sample button present');
  t.assert(
    buttonsBefore.some((b) => /screenshot stitch vertical/i.test(b)),
    'primary action button present before run'
  );

  // PRIMARY real use case (custom, not Try sample): stitch three realistic images
  // sample.png 480x300 + sample2.png 300x220 + photo.jpg 320x200
  // => vertical result must be max width 480, summed height 720.
  await t.uploadFirst(['sample.png', 'sample2.png', 'photo.jpg']);
  await t.page.waitForTimeout(800);

  const fileCount = await t.page.evaluate(() => {
    const el = document.querySelector('input[type="file"]');
    return el ? el.files.length : -1;
  }).catch(() => -1);
  t.note(`files selected after upload: ${fileCount}`);
  t.assert(fileCount === 3, `3 custom files selected (got ${fileCount})`);

  const bodyAfterUpload = await t.page.evaluate(() => document.body.innerText || '').catch(() => '');
  t.note(`body mentions sample.png after upload: ${bodyAfterUpload.includes('sample.png')}`);

  // Run the tool the way a customer would.
  let clicked = false;
  try {
    await t.clickButton(/screenshot stitch vertical/i);
    clicked = true;
  } catch (e) {
    t.note(`regex click failed: ${String(e).slice(0, 200)}`);
    try {
      await t.clickButton('Screenshot Stitch Vertical');
      clicked = true;
    } catch (e2) {
      t.note(`exact click failed: ${String(e2).slice(0, 200)}`);
    }
  }
  t.assert(clicked, 'clicked primary Screenshot Stitch Vertical action button');

  // Poll until output reflects OUR custom 3-image input (avoid placeholder false-positive).
  let output = '';
  let err = '';
  let hasDownload = false;
  const deadline = Date.now() + 45000;
  while (Date.now() < deadline) {
    output = await t.page.evaluate(() => {
      const out = document.querySelector('[data-wb-output]');
      return out ? (out.textContent || '').trim() : '';
    }).catch(() => '');
    err = await t.page.evaluate(() => {
      const e = document.querySelector('#tool-form-error, [data-wb-error], [role="alert"]');
      return e ? (e.textContent || '').trim() : '';
    }).catch(() => '');
    hasDownload = await t.page.evaluate(() => {
      return [...document.querySelectorAll('a')].some(
        (a) => /download/i.test(a.textContent || '') &&
          (a.hasAttribute('download') || (a.getAttribute('href') || '').startsWith('blob:'))
      );
    }).catch(() => false);
    const body = await t.page.evaluate(() => document.body.innerText || '').catch(() => '');
    // meta text may live in output panel or body; consider either, but record output
    const combined = `${output}\n${body}`;
    if (/Stitched 3 images vertically/i.test(combined)) break;
    if (err && /choose two or more/i.test(err)) break;
    await t.page.waitForTimeout(500);
  }
  t.note(`output: ${output.slice(0, 500)}`);
  t.note(`error: ${err.slice(0, 300)}`);
  t.note(`hasDownloadLink: ${hasDownload}`);

  const bodyFinal = await t.page.evaluate(() => document.body.innerText || '').catch(() => '');
  t.assert(
    /Stitched 3 images vertically/i.test(`${output}\n${bodyFinal}`),
    'output reports Stitched 3 images vertically'
  );
  // Accept × or x separators
  t.assert(
    /480\s*[×x]\s*720/.test(`${output}\n${bodyFinal}`),
    'output reports expected vertical dimensions 480 × 720'
  );
  t.assert(hasDownload || /stitched-vertical\.png/i.test(bodyFinal), 'download link/output for stitched-vertical.png present');
  t.assert(!/choose two or more screenshots/i.test(err), `no validation error about needing images: ${err}`);

  // Download and verify semantically.
  const clickedDl = await t.clickDownloadLink();
  t.note(`clickDownloadLink: ${clickedDl}`);
  // Give download event a moment, then save via harness.
  await t.page.waitForTimeout(800);
  const saved = await t.saveDownloads();
  t.note(`saved downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, 'download captured via clickDownloadLink()+saveDownloads()');
  t.assert(
    saved.some((d) => d.magic === 'png' && d.bytes > 1000),
    `download is non-empty PNG: ${JSON.stringify(saved)}`
  );
  t.assert(
    saved.some((d) => /stitched-vertical\.png/i.test(d.name)),
    `download filename is stitched-vertical.png: ${saved.map((d) => d.name).join(',')}`
  );

  // Parse PNG IHDR dimensions from the actual downloaded file.
  const pngEntry = saved.find((d) => d.magic === 'png');
  if (pngEntry) {
    const filePath = path.join(process.cwd(), '.scratch', 'downloads', 'screenshot-stitch-vertical', pngEntry.name);
    try {
      const buf = fs.readFileSync(filePath);
      const isPng = buf.length >= 24 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
      const w = isPng ? buf.readUInt32BE(16) : -1;
      const hgt = isPng ? buf.readUInt32BE(20) : -1;
      t.note(`PNG dims from file: ${w}x${hgt}, bytes=${buf.length}, path=${filePath}`);
      t.assert(isPng, 'download has PNG signature');
      t.assert(w === 480 && hgt === 720, `download PNG dimensions are 480x720 vertical stitch (got ${w}x${hgt})`);
    } catch (e) {
      t.assert(false, `could not read downloaded PNG at ${filePath}: ${String(e).slice(0, 200)}`);
    }
  } else {
    t.assert(false, 'no PNG download entry to parse dimensions from');
  }
}
