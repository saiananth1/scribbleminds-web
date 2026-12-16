import fs from 'node:fs';
import path from 'node:path';

function pngDimensions(buf) {
  if (!buf || buf.length < 24) return null;
  if (!(buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47)) return null;
  return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
}

export default async function run(t) {
  await t.goto();

  const heading = (await t.heading()) || '';
  t.note(`heading: ${heading.trim()}`);
  t.assert(/meme/i.test(heading), `heading mentions Meme (got: ${heading.trim()})`);

  // Controls a customer would see
  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, 'base-image file picker present');
  const runText = await t.page.locator('button[data-run], [data-wb-run]').first().textContent().catch(() => '');
  t.assert(/generate meme/i.test(runText || ''), `primary "Generate Meme" button present (got: ${(runText || '').trim()})`);
  for (const name of ['topText', 'bottomText']) {
    const c = await t.page.locator(`[name="${name}"]`).count();
    t.assert(c > 0, `caption field "${name}" present`);
  }
  const bodyText = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/top caption|bottom caption|top.*bottom/i.test(bodyText), 'page mentions top/bottom captions');
  t.assert(/download/i.test(bodyText), 'page mentions downloading the result');

  // PRIMARY real use case with OWN realistic input (not Try sample):
  // upload photo.jpg (320x200 solid blue photo) and use custom meme captions
  // distinct from the defaults (SHIP OFFLINE TOOLS / ZERO SERVER UPLOADS).
  const TOP = 'WHEN THE TESTS PASS';
  const BOTTOM = 'ON THE FIRST TRY';
  const srcPath = path.join(t.fixtures, 'photo.jpg');
  const src = fs.readFileSync(srcPath);
  t.assert(src[0] === 0xff && src[1] === 0xd8, 'fixture photo.jpg is a real JPEG (SOI)');
  t.note(`custom input: photo.jpg ${src.length} bytes, top="${TOP}", bottom="${BOTTOM}"`);

  await t.uploadFirst(['photo.jpg']);
  await t.page.waitForTimeout(1000);
  const chosenName = await t.page.evaluate(() => {
    const inp = document.querySelector('input[type="file"]');
    return inp && inp.files && inp.files[0] ? inp.files[0].name : '';
  }).catch(() => '');
  t.note(`file after upload: ${chosenName}`);
  t.assert(/photo\.jpg/i.test(chosenName), 'uploaded photo.jpg recognised by file input');

  await t.fill('topText', TOP);
  await t.fill('bottomText', BOTTOM);

  const readback = await t.page.evaluate(() => {
    const v = (n) => { const el = document.querySelector(`[name="${n}"]`); return el ? el.value : ''; };
    return { topText: v('topText'), bottomText: v('bottomText') };
  }).catch(() => ({}));
  t.note(`field readback: ${JSON.stringify(readback)}`);
  t.assert(readback.topText === TOP, `custom top caption entered (got: ${readback.topText})`);
  t.assert(readback.bottomText === BOTTOM, `custom bottom caption entered (got: ${readback.bottomText})`);

  // Wait until primary button enabled after upload, as a customer would see it activate
  let enabled = false;
  for (let i = 0; i < 16 && !enabled; i++) {
    enabled = await t.page.evaluate(() => {
      const b = document.querySelector('button[data-run]');
      return !!b && !b.disabled;
    }).catch(() => false);
    if (!enabled) await t.page.waitForTimeout(500);
  }
  // Note only: workbench keeps its data-run button state in a way that
  // `disabled` on the first [data-run] node is not a reliable signal
  // (the getByRole "Generate Meme" click below still runs the tool).
  t.note(`Generate Meme [data-run] disabled-check after upload: ${enabled} (non-assertive)`);

  // Run the tool the way a customer would
  try {
    await t.clickButton(/generate meme/i);
  } catch (e) {
    t.note(`normal Generate click blocked (${String(e).slice(0, 160)}), retrying force`);
    await t.page.locator('button[data-run], [data-wb-run]').first().click({ force: true, timeout: 10000 });
  }

  // Poll ourselves (waitSettled can return early on placeholder output text)
  let settledKind = 'timeout';
  let settledError = '';
  for (let i = 0; i < 60; i++) {
    const errNow = await t.errorText().catch(() => '');
    if (errNow) { settledKind = 'error'; settledError = errNow; break; }
    const ready = await t.page.evaluate(() => {
      const hasImg = !!document.querySelector('[data-wb-output] img');
      const meta = (document.querySelector('[data-wb-meta]')?.textContent || '').trim();
      const hasDl = [...document.querySelectorAll('a')].some((a) => /download/i.test(a.textContent || '') && a.hasAttribute('download'));
      return hasImg || /meme/i.test(meta) || hasDl;
    }).catch(() => false);
    if (ready) { settledKind = 'output'; break; }
    await t.page.waitForTimeout(500);
  }
  t.note(`settled(polled): ${settledKind} error=${settledError}`);
  if (settledKind === 'error') {
    t.assert(false, `tool error: ${settledError}`);
    return;
  }
  t.assert(settledKind === 'output', 'meme generation produced output/download');

  const meta = await t.page.locator('[data-wb-meta]').first().textContent().catch(() => '');
  const outputText = await t.outputText().catch(() => '');
  t.note(`meta: ${meta || ''} | outputText: ${(outputText || '').slice(0, 300)}`);
  t.assert(/meme/i.test(`${meta || ''} ${outputText || ''}`), 'meta/output reports meme caption overlay rendered');

  const previewCount = await t.page.locator('[data-wb-output] img').count().catch(() => 0);
  t.note(`preview img count in output: ${previewCount}`);
  t.assert(previewCount > 0, 'meme preview image rendered in output');

  // Download and verify: non-empty PNG, -meme.png name, dimensions preserved 320x200
  const clicked = await t.clickDownloadLink();
  t.assert(clicked, 'download link clicked');
  await t.page.waitForTimeout(600);
  const dl = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(dl)}`);
  t.assert(dl.length > 0, 'download captured via clickDownloadLink+saveDownloads');
  if (dl.length) {
    const d = dl[0];
    t.assert(d.bytes > 1000, `download non-empty (${d.bytes} bytes)`);
    t.assert(d.magic === 'png', `download magic is png (got ${d.magic}, name=${d.name})`);
    t.assert(/-meme\.png$/i.test(d.name || ''), `download filename is photo-meme.png (got ${d.name})`);

    try {
      const dlPath = path.join(process.cwd(), '.scratch', 'downloads', 'meme-generator', d.name);
      const buf = fs.readFileSync(dlPath);
      const pngSig = buf.length >= 8 && buf.subarray(0, 8).toString('hex') === '89504e470d0a1a0a';
      t.assert(pngSig, 'download has PNG signature');
      const dims = pngDimensions(buf);
      t.note(`png dimensions: ${JSON.stringify(dims)}`);
      t.assert(!!dims, 'PNG IHDR dimensions parseable');
      if (dims) t.assert(dims.w === 320 && dims.h === 200, `output preserved original 320x200 dimensions (got ${dims.w}x${dims.h})`);

      // Semantic pixel check (strong, caption-specific):
      // Original photo.jpg is solid blue (#2251ff) across top band (y<50) and bottom band (y>160),
      // with white "Photo Sample" text only in the middle (~y=70-100).
      // Meme captions are white Impact text at top (baseline top, y~16) and bottom (y~184).
      // So both bands must now contain many near-white pixels, absent in the source.
      const inBuf = fs.readFileSync(path.join(t.fixtures, 'photo.jpg'));
      const bandCheck = await t.page.evaluate(async ([inB64, outB64]) => {
        const load = async (b64, mime) => {
          const img = new Image();
          img.src = `data:${mime};base64,${b64}`;
          await img.decode();
          const c = document.createElement('canvas');
          c.width = img.naturalWidth; c.height = img.naturalHeight;
          const ctx = c.getContext('2d');
          ctx.drawImage(img, 0, 0);
          return ctx.getImageData(0, 0, c.width, c.height).data;
        };
        const countWhite = (data, w, h, y0, y1) => {
          let total = 0, white = 0;
          for (let y = y0; y < y1; y++) for (let x = 0; x < w; x++) {
            const i = (y * w + x) * 4;
            total++;
            if (data[i] > 200 && data[i + 1] > 200 && data[i + 2] > 200) white++;
          }
          return { white, total, frac: total ? white / total : 0 };
        };
        const srcData = await load(inB64, 'image/jpeg');
        const outData = await load(outB64, 'image/png');
        return {
          srcTop: countWhite(srcData, 320, 200, 0, 55),
          outTop: countWhite(outData, 320, 200, 0, 55),
          srcBottom: countWhite(srcData, 320, 200, 145, 200),
          outBottom: countWhite(outData, 320, 200, 145, 200),
        };
      }, [inBuf.toString('base64'), buf.toString('base64')]).catch((e) => ({ error: String(e).slice(0, 300) }));
      t.note(`band white-pixel check: ${JSON.stringify(bandCheck)}`);
      if (bandCheck && bandCheck.outTop) {
        // Source bands are solid blue -> ~0 white pixels there
        t.assert(bandCheck.srcTop.white < 20 && bandCheck.srcBottom.white < 20,
          `source top/bottom bands have ~no white pixels (top=${bandCheck.srcTop.white}, bottom=${bandCheck.srcBottom.white})`);
        // Caption text is white with black stroke in both bands -> hundreds of white pixels
        t.assert(bandCheck.outTop.white > 100, `top caption rendered: ${bandCheck.outTop.white} white pixels in top band (frac ${(bandCheck.outTop.frac * 100).toFixed(2)}%)`);
        t.assert(bandCheck.outBottom.white > 100, `bottom caption rendered: ${bandCheck.outBottom.white} white pixels in bottom band (frac ${(bandCheck.outBottom.frac * 100).toFixed(2)}%)`);
      } else {
        t.note(`pixel band check unavailable: ${JSON.stringify(bandCheck)}`);
        t.assert(false, `pixel band check ran (${JSON.stringify(bandCheck)})`);
      }
    } catch (e) {
      t.note(`download semantic check read failed: ${String(e).slice(0, 300)}`);
      t.assert(false, `could not verify downloaded PNG (${String(e).slice(0, 200)})`);
    }
  }

  const err = await t.errorText().catch(() => '');
  t.assert(!err, `no tool error shown${err ? `: ${err}` : ''}`);
}
