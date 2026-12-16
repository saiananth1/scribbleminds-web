import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();

  const heading = await t.heading();
  t.assert(/placeholder image generator/i.test(heading || ''), `heading is Placeholder Image Generator (got: ${heading})`);
  t.note(`heading: ${heading}`);

  const bodyText = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/Width \(px\)/.test(bodyText), 'Width (px) control label visible');
  t.assert(/Height \(px\)/.test(bodyText), 'Height (px) control label visible');
  t.assert(/Overlay label/.test(bodyText), 'Overlay label control visible');
  t.assert(/Fill color/.test(bodyText), 'Fill color control visible');
  const generateCount = await t.page.getByRole('button', { name: 'Generate PNG' }).count();
  t.assert(generateCount > 0, 'Generate PNG primary button present');

  // Custom realistic customer input: a 640x360 product-hero placeholder
  await t.fill('width', '640');
  await t.fill('height', '360');
  await t.fill('label', 'Product Hero');
  await t.fill('background', '#2251ff');
  await t.fill('foreground', '#ffffff');

  const vals = await t.page.evaluate(() => {
    const get = (n) => document.querySelector(`input[name="${n}"]`)?.value || '';
    return {
      width: get('width'),
      height: get('height'),
      label: get('label'),
      background: get('background'),
      foreground: get('foreground'),
    };
  });
  t.note(`custom values: ${JSON.stringify(vals)}`);
  t.assert(vals.width === '640', `width set to 640 (got ${vals.width})`);
  t.assert(vals.height === '360', `height set to 360 (got ${vals.height})`);
  t.assert(vals.label === 'Product Hero', `label set to Product Hero (got ${vals.label})`);
  t.assert(vals.background.toLowerCase() === '#2251ff', `background set to #2251ff (got ${vals.background})`);
  t.assert(vals.foreground.toLowerCase() === '#ffffff', `foreground set to #ffffff (got ${vals.foreground})`);

  // Run the way a customer would
  await t.clickButton('Generate PNG');

  // Wait specifically for the custom-sized download link to appear/update
  let customLinkVisible = false;
  try {
    await t.page.getByRole('link', { name: /Download placeholder-640x360\.png/i }).first().waitFor({ state: 'visible', timeout: 15000 });
    customLinkVisible = true;
  } catch (e) {
    t.note(`waiting for custom download link failed: ${String(e).slice(0, 300)}`);
  }
  t.assert(customLinkVisible, 'download link for placeholder-640x360.png appears after Generate PNG');

  const settled = await t.waitSettled(5000);
  t.note(`settled: ${settled.kind} output=${(settled.output || '').slice(0, 200)}`);
  const outputText = await t.page.evaluate(() => {
    const out = document.querySelector('[data-wb-output]');
    return out ? (out.textContent || '').trim() : '';
  }).catch(() => '');
  t.note(`outputText: ${outputText.slice(0, 300)}`);
  t.assert(/640\s*×\s*360/.test(outputText) || /640x360|640 × 360/.test(bodyText) || customLinkVisible, 'output/meta reflects custom 640 × 360 size');

  // Preview image dimensions, if present in output
  const previewDims = await t.page.evaluate(() => {
    const imgs = [...document.querySelectorAll('[data-wb-output] img')];
    return imgs.map((im) => ({ naturalWidth: im.naturalWidth, naturalHeight: im.naturalHeight, srcKind: (im.getAttribute('src') || '').slice(0, 30) }));
  }).catch(() => []);
  t.note(`preview dims: ${JSON.stringify(previewDims)}`);
  if (previewDims.length) {
    t.assert(previewDims.some((d) => d.naturalWidth === 640 && d.naturalHeight === 360), 'preview image is 640×360');
  }

  const clicked = await t.clickDownloadLink(/Download placeholder-640x360\.png/i);
  t.assert(clicked, 'clicked Download placeholder-640x360.png link');

  const saved = await t.saveDownloads();
  t.note(`saved downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, 'at least one download captured');
  const match = saved.find((d) => /640x360/.test(d.name || '')) || saved[saved.length - 1];
  t.assert(!!match, 'download entry exists');
  if (match) {
    t.assert(match.bytes > 0, `download non-empty (${match.name}, ${match.bytes} bytes)`);
    t.assert(match.magic === 'png', `download magic is png (got ${match.magic})`);
    t.assert(/placeholder-640x360\.png/i.test(match.name || ''), `filename is placeholder-640x360.png (got ${match.name})`);

    // Semantic PNG check: parse IHDR width/height from the saved file
    try {
      const filePath = path.join(process.cwd(), '.scratch', 'downloads', 'placeholder-image', match.name);
      const buf = fs.readFileSync(filePath);
      const isPngSig = buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
      const ihdrW = buf.readUInt32BE(16);
      const ihdrH = buf.readUInt32BE(20);
      const ihdrType = buf.subarray(12, 16).toString();
      t.note(`PNG sig=${isPngSig} IHDR=${ihdrType} ${ihdrW}x${ihdrH} bytes=${buf.length}`);
      t.assert(isPngSig && ihdrType === 'IHDR', 'saved file has PNG signature and IHDR chunk');
      t.assert(ihdrW === 640 && ihdrH === 360, `PNG IHDR dimensions are 640x360 (got ${ihdrW}x${ihdrH})`);
    } catch (e) {
      t.note(`IHDR check error: ${String(e).slice(0, 300)}`);
      t.assert(false, `could read saved PNG for IHDR check: ${String(e).slice(0, 200)}`);
    }
  }
}
