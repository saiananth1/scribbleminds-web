import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(/remove white background/i.test(h), `heading is Remove White Background: ${h}`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, `file upload control present (count=${fileCount})`);

  const tolLoc = t.page.locator('input[name="tolerance"]').first();
  t.assert(await tolLoc.count() > 0, 'tolerance input present (name=tolerance)');

  const actionBtn = t.page.getByRole('button', { name: /Remove White Background/i });
  t.assert(await actionBtn.count() > 0, 'primary Remove White Background button present');

  const bodyText = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/tolerance/i.test(bodyText), 'page labels Tolerance control');

  // PRIMARY real use case: MY OWN logo on a white background (not Try sample).
  // 320x200: white bg, blue rect (80,55,160x90), red circle centre (160,100,r28),
  // black square (20,160,30x30), light-grey patch #f0f0f0 (260,150,40x30).
  const pngB64 = await t.page.evaluate(async () => {
    const c = document.createElement('canvas');
    c.width = 320; c.height = 200;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, 320, 200);
    ctx.fillStyle = '#2251ff'; ctx.fillRect(80, 55, 160, 90);
    ctx.fillStyle = '#ef4444'; ctx.beginPath(); ctx.arc(160, 100, 28, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#111111'; ctx.fillRect(20, 160, 30, 30);
    ctx.fillStyle = '#f0f0f0'; ctx.fillRect(260, 150, 40, 30);
    ctx.fillStyle = '#111111'; ctx.font = '700 16px sans-serif'; ctx.fillText('ACME', 262, 40);
    const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
    return await new Promise((res) => { const r2 = new FileReader(); r2.onload = () => res(String(r2.result).split(',')[1]); r2.readAsDataURL(blob); });
  });
  t.assert(typeof pngB64 === 'string' && pngB64.length > 500, `custom logo PNG generated (${pngB64 ? pngB64.length : 0} b64 chars)`);
  const buf = Buffer.from(pngB64, 'base64');
  await t.page.locator('input[type="file"]').first().setInputFiles({
    name: 'acme-logo-white.png', mimeType: 'image/png', buffer: buf,
  });
  await t.page.waitForTimeout(500);

  // Custom tolerance (default 28) -> 40, so #f0f0f0 grey (whiteness 240) should be
  // partially transparent: alpha = 255*(1-(240-(255-40))/40) ~= 96
  await t.fill('tolerance', '40');
  const tolVal = await tolLoc.inputValue().catch(() => '');
  t.note(`tolerance after fill: ${tolVal}`);
  t.assert(tolVal === '40', `custom tolerance 40 set (got "${tolVal}")`);

  await t.clickButton(/Remove White Background/i);

  // Poll until output reflects MY file (not placeholder/default sample output)
  let hasDownload = false;
  let hasMyMeta = false;
  try {
    await t.page.waitForFunction(() => {
      const txt = document.body ? document.body.innerText : '';
      const anchors = [...document.querySelectorAll('a')];
      const hasDl = anchors.some((a) => /download/i.test(a.textContent || '') && (a.hasAttribute('download') || (a.getAttribute('href') || '').startsWith('blob:')));
      return hasDl && txt.includes('acme-logo-white-transparent.png');
    }, null, { timeout: 20000 });
    hasDownload = true; hasMyMeta = true;
  } catch { hasDownload = false; }
  if (!hasMyMeta) {
    // secondary check in case meta wording differs but a download link exists
    hasDownload = await t.page.evaluate(() => {
      const anchors = [...document.querySelectorAll('a')];
      return anchors.some((a) => /download/i.test(a.textContent || '') && (a.getAttribute('href') || '').startsWith('blob:'));
    }).catch(() => false);
  }
  const settled = await t.waitSettled(5000);
  t.note(`settled: ${settled.kind} hasDownload=${hasDownload} hasMyMeta=${hasMyMeta} output=${(settled.output || '').slice(0, 300)}`);
  t.assert(hasDownload, 'tool produced a download result link after Remove White Background');
  t.assert(hasMyMeta, 'output meta names my file: acme-logo-white-transparent.png (320 x 200)');
  const err = await t.errorText();
  t.assert(!err, `no tool error${err ? `: ${err}` : ''}`);
  const outText = await t.outputText().catch(() => '');
  const bodyAfter = await t.page.locator('body').innerText().catch(() => '');
  const shown = outText || bodyAfter;
  t.assert(/acme-logo-white-transparent\.png/.test(shown) && /320\s*×\s*200|320x200|320 × 200/.test(shown),
    `output text reflects custom input (got: ${shown.slice(0, 300).replace(/\n/g, ' ')})`);

  const clicked = await t.clickDownloadLink();
  t.note(`clickDownloadLink: ${clicked}`);
  const saved = await t.saveDownloads();
  t.note(`saved downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, 'download captured via clickDownloadLink+saveDownloads');
  if (!saved.length) return;

  const dl = saved[0];
  t.assert(dl.bytes > 500, `download non-empty (${dl.bytes} bytes)`);
  t.assert(dl.magic === 'png', `download magic is png (got ${dl.magic})`);
  t.assert(dl.name === 'acme-logo-white-transparent.png', `download filename is acme-logo-white-transparent.png (got ${dl.name})`);

  // Semantic verification: decode downloaded PNG in-browser and check alpha per known pixel
  const dlPath = path.join(process.cwd(), '.scratch', 'downloads', 'remove-white-background', dl.name);
  const outB64 = fs.readFileSync(dlPath).toString('base64');
  const metrics = await t.page.evaluate(async (b64) => {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const blob = new Blob([bytes], { type: 'image/png' });
    const bmp = await createImageBitmap(blob);
    const canvas = document.createElement('canvas');
    canvas.width = bmp.width; canvas.height = bmp.height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(bmp, 0, 0);
    const data = ctx.getImageData(0, 0, bmp.width, bmp.height).data;
    const px = (x, y) => { const i = (y * bmp.width + x) * 4; return [data[i], data[i + 1], data[i + 2], data[i + 3]]; };
    let transparent = 0, opaque = 0;
    for (let i = 0; i < data.length; i += 4) { if (data[i + 3] < 10) transparent++; else if (data[i + 3] > 245) opaque++; }
    return {
      w: bmp.width, h: bmp.height, transparent, opaque, total: bmp.width * bmp.height,
      corner: px(4, 4), topEdge: px(160, 5), blue: px(100, 70), redCentre: px(160, 100),
      black: px(30, 170), grey: px(280, 165),
    };
  }, outB64);
  t.note(`metrics: ${JSON.stringify(metrics)}`);

  t.assert(metrics.w === 320 && metrics.h === 200, `dimensions preserved 320x200 (got ${metrics.w}x${metrics.h})`);
  t.assert(metrics.corner[3] === 0, `white corner (4,4) fully transparent alpha=0 (got ${metrics.corner})`);
  t.assert(metrics.topEdge[3] === 0, `white top edge (160,5) fully transparent alpha=0 (got ${metrics.topEdge})`);
  t.assert(metrics.blue[3] === 255 && Math.abs(metrics.blue[2] - 255) < 5 && Math.abs(metrics.blue[0] - 34) < 10,
    `blue rect (100,70) stays opaque blue (got ${metrics.blue})`);
  t.assert(metrics.redCentre[3] === 255 && Math.abs(metrics.redCentre[0] - 239) < 10 && Math.abs(metrics.redCentre[1] - 68) < 15,
    `red circle centre (160,100) stays opaque red (got ${metrics.redCentre})`);
  t.assert(metrics.black[3] === 255, `black square (30,170) stays opaque (got ${metrics.black})`);
  t.assert(metrics.grey[3] > 40 && metrics.grey[3] < 170,
    `light-grey #f0f0f0 patch (280,165) partially transparent at tolerance 40, alpha~96 (got ${metrics.grey[3]})`);
  t.assert(metrics.transparent / metrics.total > 0.5,
    `majority of formerly-white pixels transparent (${metrics.transparent}/${metrics.total})`);
  t.assert(metrics.opaque > 5000, `coloured logo pixels remain opaque (opaque=${metrics.opaque})`);
}
