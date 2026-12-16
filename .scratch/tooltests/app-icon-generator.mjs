import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(/App Icon Generator/i.test(h), `heading is App Icon Generator: ${h}`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, `file upload control present (count=${fileCount})`);

  const accept = await t.page.locator('input[type="file"]').first().getAttribute('accept').catch(() => '');
  t.note(`accept: ${accept}`);
  t.assert(/\.png/i.test(accept || '') && /\.jpg/i.test(accept || ''), `file input accepts png/jpg: ${accept}`);

  const primaryBtn = t.page.getByRole('button', { name: /^App Icon Generator$/i });
  t.assert(await primaryBtn.count() > 0, 'primary "App Icon Generator" button present');

  const bodyText = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/iOS|Android|launcher/i.test(bodyText), 'page mentions iOS/Android launcher icons');

  // PRIMARY real use case: OWN upload (sample2.png, NOT Try sample sample.png)
  await t.uploadFirst(['sample2.png']);
  // Poll until the workbench registered our file (avoid acting on placeholder)
  let registered = '';
  try {
    await t.page.waitForFunction(() => {
      const inp = document.querySelector('input[type="file"]');
      return inp && inp.files && inp.files.length > 0 && inp.files[0].name === 'sample2.png';
    }, null, { timeout: 10000 });
    registered = await t.page.evaluate(() => document.querySelector('input[type="file"]')?.files?.[0]?.name || '');
  } catch { registered = ''; }
  t.note(`registered file: ${registered}`);
  t.assert(registered === 'sample2.png', `custom file sample2.png registered (got "${registered}")`);

  await t.page.waitForTimeout(400);
  await t.clickButton(/^App Icon Generator$/i);

  // [data-wb-output] starts with placeholder; poll for REAL result reflecting our run
  let hasDownload = false;
  let metaText = '';
  try {
    await t.page.waitForFunction(() => {
      const anchors = [...document.querySelectorAll('a')];
      const hasDl = anchors.some((a) => /download/i.test(a.textContent || '') && ((a).hasAttribute('download') || (a.getAttribute('href') || '').startsWith('blob:')));
      const body = document.body ? document.body.innerText : '';
      return hasDl && /Generated 12 app-icon/i.test(body);
    }, null, { timeout: 30000 });
    hasDownload = true;
  } catch { hasDownload = false; }
  const bodyAfter = await t.page.locator('body').innerText().catch(() => '');
  const outText = await t.outputText().catch(() => '');
  metaText = outText || bodyAfter;
  t.note(`hasDownload=${hasDownload} output=${(outText || '').slice(0, 300)}`);
  t.note(`bodyHasGenerated12=${/Generated 12 app-icon/i.test(bodyAfter)}`);
  t.assert(hasDownload, 'tool produced download link with "Generated 12 app-icon sizes" meta after run');
  t.assert(/Generated 12 app-icon sizes as ZIP/i.test(bodyAfter) || /Generated 12/i.test(outText), 'result text says Generated 12 app-icon sizes as ZIP');

  const err = await t.errorText();
  t.assert(!err, `no tool error${err ? `: ${err}` : ''}`);

  const clicked = await t.clickDownloadLink();
  t.note(`clickDownloadLink: ${clicked}`);
  const saved = await t.saveDownloads();
  t.note(`saved downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, 'download captured via clickDownloadLink+saveDownloads');
  if (!saved.length) return;

  const dl = saved[0];
  t.assert(dl.bytes > 1000, `download non-empty (${dl.bytes} bytes)`);
  t.assert(dl.magic === 'zip', `download magic is zip (got ${dl.magic})`);
  t.assert(/app-icons\.zip$/i.test(dl.name), `download filename is app-icons.zip: ${dl.name}`);

  // Semantic ZIP verification (stored entries): parse local headers in Node
  const dlPath = path.join(process.cwd(), '.scratch', 'downloads', 'app-icon-generator', dl.name);
  const buf = fs.readFileSync(dlPath);
  t.assert(buf.subarray(0, 2).toString() === 'PK', 'zip starts with PK signature');

  const entries = [];
  let off = 0;
  while (off + 30 <= buf.length && buf.readUInt32LE(off) === 0x04034b50) {
    const nameLen = buf.readUInt16LE(off + 26);
    const extraLen = buf.readUInt16LE(off + 28);
    const compSize = buf.readUInt32LE(off + 18);
    const method = buf.readUInt16LE(off + 8);
    const name = buf.subarray(off + 30, off + 30 + nameLen).toString();
    const dataStart = off + 30 + nameLen + extraLen;
    const data = buf.subarray(dataStart, dataStart + compSize);
    entries.push({ name, method, data });
    off = dataStart + compSize;
  }
  t.note(`zip entries: ${entries.map((e) => `${e.name}:${e.data.length}`).join(', ')}`);
  t.assert(entries.length === 12, `zip contains exactly 12 icons (got ${entries.length})`);

  const expectedSizes = [1024, 512, 192, 180, 167, 152, 144, 128, 120, 96, 72, 48];
  const expectedNames = expectedSizes.map((s) => `icon-${s}.png`);
  t.assert(expectedNames.every((n) => entries.some((e) => e.name === n)),
    `zip entry names match expected set: ${expectedNames.join(',')}`);

  let allPngSquare = true;
  let dimDetail = '';
  for (const e of entries) {
    const m = /^icon-(\d+)\.png$/.exec(e.name);
    if (!m) { allPngSquare = false; dimDetail += `${e.name}:badname;`; continue; }
    const size = Number(m[1]);
    const isPng = e.data[0] === 0x89 && e.data[1] === 0x50 && e.data[2] === 0x4e && e.data[3] === 0x47;
    // PNG IHDR: width/height big-endian at bytes 16..24
    const w = isPng ? e.data.readUInt32BE(16) : -1;
    const hgt = isPng ? e.data.readUInt32BE(20) : -1;
    if (!isPng || w !== size || hgt !== size) { allPngSquare = false; dimDetail += `${e.name}:png=${isPng},${w}x${hgt}!=${size};`; }
  }
  t.note(`png square check detail: ${dimDetail || 'all ok'}`);
  t.assert(allPngSquare, 'every entry is a PNG whose IHDR is square at its filename size (1024..48)');

  // Semantic pixel check: icons derive from OUR sample2.png (orange->red gradient),
  // not the blue Try-sample image. Sample icon-512 top-left / bottom-right in browser.
  const icon512 = entries.find((e) => e.name === 'icon-512.png');
  t.assert(!!icon512, 'icon-512.png present for pixel check');
  if (icon512) {
    const b64 = icon512.data.toString('base64');
    const px = await t.page.evaluate(async (b64) => {
      const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      const blob = new Blob([bytes], { type: 'image/png' });
      const bmp = await createImageBitmap(blob);
      const canvas = document.createElement('canvas');
      canvas.width = bmp.width; canvas.height = bmp.height;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(bmp, 0, 0);
      const tl = ctx.getImageData(4, 4, 1, 1).data;
      const br = ctx.getImageData(bmp.width - 5, bmp.height - 5, 1, 1).data;
      return { w: bmp.width, h: bmp.height, tl: [tl[0], tl[1], tl[2]], br: [br[0], br[1], br[2]] };
    }, b64);
    t.note(`icon-512 pixels: ${JSON.stringify(px)}`);
    t.assert(px.w === 512 && px.h === 512, `icon-512 bitmap is 512x512 (got ${px.w}x${px.h})`);
    // sample2.png gradient #f59e0b (245,158,11) -> #ef4444 (239,68,68): warm, R high & >> B
    t.assert(px.tl[0] > 180 && px.tl[0] > px.tl[2] + 80 && px.tl[2] < 120,
      `top-left pixel is warm orange from sample2.png (got rgb ${px.tl.join(',')})`);
    t.assert(px.br[0] > 160 && px.br[0] > px.br[2] + 60,
      `bottom-right pixel is warm red from sample2.png (got rgb ${px.br.join(',')})`);
  }
}
