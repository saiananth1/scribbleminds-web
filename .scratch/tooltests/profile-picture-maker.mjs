import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const h = await t.heading();
  t.note(`heading: ${h}`);
  t.assert(/profile picture/i.test(h || ''), `heading mentions profile picture: ${h}`);

  const pageText = await t.page.evaluate(() => document.body.innerText || '');
  t.assert(/choose photo/i.test(pageText), 'Choose photo control label visible');
  t.assert(/frame shape/i.test(pageText), 'Frame shape control visible');
  t.assert(/output size/i.test(pageText), 'Output size control visible');

  const controls = await t.page.evaluate(() => {
    const file = document.querySelector('input[type="file"]');
    const shape = document.querySelector('select[name="shape"]');
    const size = document.querySelector('input[name="size"]');
    return {
      fileAccept: file ? file.getAttribute('accept') || '' : '',
      hasFile: !!file,
      shapeOptions: shape ? [...shape.options].map(o => o.value) : [],
      sizeType: size ? size.getAttribute('type') || '' : '',
      sizeValue: size ? size.value : '',
      runButton: [...document.querySelectorAll('button')].some(b => /create avatar/i.test(b.textContent || '')),
    };
  });
  t.note(`controls: ${JSON.stringify(controls)}`);
  t.assert(controls.hasFile, 'file input present');
  t.assert(/image/.test(controls.fileAccept), `file input accepts images: ${controls.fileAccept}`);
  t.assert(controls.shapeOptions.includes('circle') && controls.shapeOptions.includes('square'), `shape options circle/square: ${controls.shapeOptions.join(',')}`);
  t.assert(controls.runButton, '"Create Avatar" primary button present');

  // Custom real use case: my own photo.jpg (not Try sample), square 256px avatar.
  // Set options before upload so the tool's live-run does not first render the
  // default 512px circle and race the check below.
  await t.fill('shape', 'square');
  await t.fill('size', '256');
  await t.uploadFirst(['photo.jpg']);
  await t.page.waitForTimeout(300);
  let fileLabel = await t.page.evaluate(() => {
    const el = document.querySelector('[data-wb-file-label]');
    return el ? el.textContent || '' : '';
  });
  t.note(`fileLabel after upload: ${fileLabel}`);
  t.assert(/photo\.jpg/.test(fileLabel), 'uploaded photo.jpg shown in file label');
  const shapeVal = await t.page.evaluate(() => document.querySelector('select[name="shape"]')?.value || '');
  const sizeVal = await t.page.evaluate(() => document.querySelector('input[name="size"]')?.value || '');
  t.assert(shapeVal === 'square', `shape set to square (got ${shapeVal})`);
  t.assert(sizeVal === '256', `size set to 256 (got ${sizeVal})`);

  // Run the way a customer would: primary action button.
  await t.clickButton('Create Avatar');
  // Tool live-reruns on input; wait for the 256px square result specifically
  // rather than the first (possibly intermediate) output.
  await t.page.waitForFunction(() => {
    const meta = document.querySelector('[data-wb-meta]')?.textContent || '';
    const hasLink = [...document.querySelectorAll('a')].some(a => /avatar-256px\.png/i.test(a.textContent || ''));
    return /256\s*×\s*256\s+square/i.test(meta) && hasLink;
  }, null, { timeout: 20000 }).catch(() => t.note('waitForFunction 256-square timed out'));
  const settled = await t.waitSettled(5000);
  t.note(`settled: ${JSON.stringify(settled)}`);
  const err = await t.errorText();
  t.assert(!err, `no tool error${err ? ': ' + err : ''}`);

  const meta = await t.page.evaluate(() => document.querySelector('[data-wb-meta]')?.textContent?.trim() || '');
  t.note(`meta: ${meta}`);
  t.assert(/256\s*×\s*256\s+square\s+avatar/i.test(meta), `meta confirms 256x256 square avatar: ${meta}`);

  const out = await t.page.evaluate(() => {
    const stage = document.querySelector('[data-wb-output]');
    const img = stage ? stage.querySelector('img') : null;
    const links = [...document.querySelectorAll('a')].filter(a => /download/i.test(a.textContent || '')).map(a => a.textContent.trim());
    return {
      hasImg: !!img,
      imgAlt: img ? img.getAttribute('alt') || '' : '',
      naturalWidth: img ? img.naturalWidth : 0,
      naturalHeight: img ? img.naturalHeight : 0,
      links,
    };
  });
  t.note(`output: ${JSON.stringify(out)}`);
  t.assert(out.hasImg, 'avatar preview image rendered in output');
  t.assert(out.links.some(l => /avatar-256px\.png/i.test(l)), `download link is avatar-256px.png: ${out.links.join(' | ')}`);

  const clicked = await t.clickDownloadLink(/avatar-256px\.png/i);
  t.assert(clicked, 'download link clicked');
  const saved = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, 'download captured via Playwright');
  const dl = saved.find(d => /avatar-256px\.png/i.test(d.name));
  t.assert(!!dl, `download filename avatar-256px.png: ${saved.map(d => d.name).join(',')}`);
  if (dl) {
    t.assert(dl.bytes > 0, `download non-empty (${dl.bytes} bytes)`);
    t.assert(dl.magic === 'png', `download magic is png (got ${dl.magic})`);

    // Semantic dimension check: PNG IHDR width/height at bytes 16..24 (big-endian).
    const dest = path.join(process.cwd(), '.scratch', 'downloads', 'profile-picture-maker', dl.name);
    if (fs.existsSync(dest)) {
      const buf = fs.readFileSync(dest);
      const w = buf.readUInt32BE(16);
      const hgt = buf.readUInt32BE(20);
      t.note(`PNG IHDR: ${w}x${hgt}, bytes=${buf.length}`);
      t.assert(w === 256 && hgt === 256, `PNG dimensions are 256x256 (got ${w}x${hgt})`);
    } else {
      t.assert(false, `downloaded file not found at ${dest}`);
    }
  }
}
