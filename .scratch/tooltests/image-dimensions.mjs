import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();

  const heading = (await t.heading()) || '';
  t.assert(/image dimensions/i.test(heading), `heading is Image Dimensions: "${heading.trim()}"`);
  t.note(`heading=${heading.trim()}`);

  // Controls present like a customer would see them
  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount >= 1, `file input present (count=${fileCount})`);
  const runBtn = t.page.getByRole('button', { name: /image dimensions/i }).first();
  const runCount = await runBtn.count();
  t.assert(runCount >= 1, `primary Image Dimensions button present (count=${runCount})`);

  // OWN realistic custom input: generate a 800x450 (16:9 hero/banner) PNG in-browser,
  // distinct from any fixture, with known dimensions.
  const b64 = await t.page.evaluate(async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 800;
    canvas.height = 450;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 800, 450);
    grad.addColorStop(0, '#2251ff');
    grad.addColorStop(1, '#00a9f4');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 800, 450);
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 42px sans-serif';
    ctx.fillText('Customer hero banner', 40, 110);
    ctx.font = '400 24px sans-serif';
    ctx.fillText('width 800 height 450', 40, 160);
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.arc(720, 380, 36, 0, Math.PI * 2);
    ctx.fill();
    const blob = await new Promise((r) => canvas.toBlob(r, 'image/png'));
    if (!blob) return '';
    return await new Promise((res) => {
      const r = new FileReader();
      r.onload = () => res(String(r.result).split(',')[1]);
      r.readAsDataURL(blob);
    });
  });
  t.assert(!!b64 && b64.length > 100, 'generated custom 800x450 PNG in browser');
  const customPath = path.join(t.fixtures, 'customer-hero-800x450.png');
  fs.writeFileSync(customPath, Buffer.from(b64, 'base64'));
  t.note(`custom file written bytes=${fs.statSync(customPath).size} path=${customPath}`);

  // Upload custom image + a second realistic differing-size image (photo.jpg 320x200)
  await t.uploadFirst([customPath, 'photo.jpg']);
  await t.page.waitForTimeout(600);

  // File label should reflect chosen files before running
  const label = await t.page.evaluate(() => {
    const el = document.querySelector('[data-wb-file-label]');
    return el ? (el.textContent || '').trim() : '';
  }).catch(() => '');
  t.note(`fileLabel=${label}`);
  t.assert(/customer-hero-800x450\.png|2 files/.test(label), `file label shows uploaded file(s): "${label}"`);

  // Run the way a customer would: click primary action (liveRun=false, so required)
  await t.clickButton(/image dimensions/i);

  // Poll until output reflects OUR custom input (not placeholder/default)
  let output = '';
  let meta = '';
  const deadline = Date.now() + 30000;
  while (Date.now() < deadline) {
    output = await t.outputText();
    meta = await t.page.locator('[data-wb-meta]').first().textContent().catch(() => '');
    if (output.includes('800') && output.includes('450') && output.includes('photo.jpg')) break;
    // also bail on error visible
    const err = await t.errorText().catch(() => '');
    if (err && output.length > 0 && !output.includes('Run the tool')) break;
    await t.page.waitForTimeout(500);
  }
  t.note(`meta=${(meta || '').trim()} output=${output.slice(0, 600)}`);

  const errText = await t.errorText().catch(() => '');
  t.assert(!errText, `no tool error shown: "${errText}"`);

  // Semantic checks for custom 800x450: 800*450/1e6=0.36 MP, gcd 50 => 16:9
  t.assert(output.includes('customer-hero-800x450.png'), 'output row names custom file customer-hero-800x450.png');
  t.assert(output.includes('800 px'), 'custom width reported as 800 px');
  t.assert(output.includes('450 px'), 'custom height reported as 450 px');
  t.assert(output.includes('0.36 MP'), 'custom megapixels 0.36 MP (800*450/1e6)');
  t.assert(output.includes('16:9'), 'custom aspect ratio 16:9');

  // Semantic checks for second uploaded photo.jpg 320x200: 0.064=>0.06 MP, gcd 40 => 8:5
  t.assert(output.includes('photo.jpg'), 'output row names photo.jpg');
  t.assert(output.includes('320 px'), 'photo.jpg width 320 px');
  t.assert(output.includes('200 px'), 'photo.jpg height 200 px');
  t.assert(output.includes('0.06 MP'), 'photo.jpg megapixels 0.06 MP');
  t.assert(output.includes('8:5'), 'photo.jpg aspect ratio 8:5');

  t.assert(/2 image\(s\) measured/.test(meta || ''), `meta says 2 image(s) measured: "${(meta || '').trim()}"`);

  // Headers present in output table
  t.assert(/Width/.test(output) && /Height/.test(output) && /Megapixels/.test(output) && /Aspect ratio/.test(output), 'output table has Width/Height/Megapixels/Aspect ratio headers');
}
