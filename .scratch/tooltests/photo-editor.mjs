import fs from 'node:fs';
import path from 'node:path';

function pngDimensions(buf) {
  if (!buf || buf.length < 24) return null;
  if (!(buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47)) return null;
  return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
}

export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading: ${h.trim()}`);
  t.assert(!!h.trim(), 'page heading present');
  t.assert(/photo|edit/i.test(h), `heading mentions photo editing (got: ${h.trim()})`);

  // Controls present as a customer would see them
  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, 'image file picker present');
  const runText = await t.page.locator('button[data-run]').first().textContent().catch(() => '');
  t.assert(/edit photo/i.test(runText || ''), `primary "Edit photo" button present (got: ${(runText || '').trim()})`);
  for (const name of ['brightness', 'contrast', 'saturation', 'text', 'position', 'text-color', 'text-size']) {
    const c = await t.page.locator(`[name="${name}"]`).count();
    t.assert(c > 0, `field "${name}" present`);
  }

  // PRIMARY real use case with OWN input: upload photo.jpg fixture (not Try sample),
  // then customise brightness +35, contrast +20, saturation 160%, caption "Golden Hour Vibes".
  await t.uploadFirst(['photo.jpg']);
  await t.page.waitForTimeout(1200);
  const chosenName = await t.page.evaluate(() => {
    const inp = document.querySelector('input[type="file"]');
    return inp && inp.files && inp.files[0] ? inp.files[0].name : '';
  }).catch(() => '');
  const bodyAfterUpload = await t.page.evaluate(() => document.body.innerText.slice(0, 4000)).catch(() => '');
  t.note(`after upload: input file=${chosenName} body mentions photo.jpg=${/photo\.jpg/i.test(bodyAfterUpload)}`);
  t.assert(/photo\.jpg/i.test(chosenName) || /photo\.jpg/i.test(bodyAfterUpload), 'uploaded photo.jpg recognised by the editor');

  await t.fill('brightness', '35');
  await t.fill('contrast', '20');
  await t.fill('saturation', '160');
  await t.fill('text', 'Golden Hour Vibes');
  await t.fill('position', 'bottom');
  await t.fill('text-color', 'white');
  await t.fill('text-size', '14');

  const readback = await t.page.evaluate(() => {
    const v = (n) => { const el = document.querySelector(`[name="${n}"]`); return el ? el.value : ''; };
    return { brightness: v('brightness'), contrast: v('contrast'), saturation: v('saturation'), text: v('text'), position: v('position'), textColor: v('text-color'), textSize: v('text-size') };
  }).catch(() => ({}));
  t.note(`field readback: ${JSON.stringify(readback)}`);
  t.assert(readback.brightness === '35' && readback.contrast === '20' && readback.saturation === '160',
    `custom tone values entered (brightness=${readback.brightness}, contrast=${readback.contrast}, saturation=${readback.saturation})`);
  t.assert(readback.text === 'Golden Hour Vibes', `custom caption entered (got: ${readback.text})`);

  // Wait until the primary button is enabled (file chosen), as a customer would see it activate
  let enabled = false;
  for (let i = 0; i < 16 && !enabled; i++) {
    enabled = await t.page.evaluate(() => {
      const b = document.querySelector('button[data-run]');
      return !!b && !b.disabled;
    }).catch(() => false);
    if (!enabled) await t.page.waitForTimeout(500);
  }
  t.note(`Edit photo button enabled after upload: ${enabled}`);
  t.assert(enabled, '"Edit photo" button enabled after choosing a photo');

  // Run the tool the way a customer would
  await t.clickButton(/edit photo/i);
  const settled = await t.waitSettled(45000);
  t.note(`settled: ${settled.kind} output=${(settled.output || '').slice(0, 300)}`);
  if (settled.kind === 'error') {
    t.assert(false, `tool error: ${settled.error}`);
    return;
  }
  t.assert(settled.kind === 'output', 'edit produced a result preview/download');

  const errText = await t.page.evaluate(() => {
    const el = document.querySelector('#tool-form-error, [data-wb-error], [role="alert"]');
    return el ? (el.textContent || '').trim() : '';
  }).catch(() => '');
  t.note(`inline error text: ${errText.slice(0, 200)}`);
  t.assert(!errText, 'no inline tool error after running');

  const outText = await t.page.evaluate(() => {
    const out = document.querySelector('[data-wb-output]');
    return out ? (out.textContent || '').trim() : '';
  }).catch(() => '');
  t.note(`outputText: ${outText.slice(0, 300)}`);

  // Preview image should be showing the edited result
  const previewInfo = await t.page.evaluate(() => {
    const imgs = [...document.querySelectorAll('img')].map((im) => ({ src: (im.getAttribute('src') || '').slice(0, 30), nw: im.naturalWidth, nh: im.naturalHeight }));
    return imgs;
  }).catch(() => []);
  t.note(`preview imgs: ${JSON.stringify(previewInfo).slice(0, 500)}`);
  t.assert(previewInfo.some((im) => im.nw > 0 && im.nh > 0), 'result preview image rendered with natural dimensions');

  // Download and verify semantically: PNG magic, non-empty, original 320x200 dimensions preserved
  const clicked = await t.clickDownloadLink();
  t.assert(clicked, 'download link clicked');
  const dl = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(dl)}`);
  t.assert(dl.length > 0, 'download captured via clickDownloadLink+saveDownloads');
  if (dl.length) {
    const d = dl[0];
    t.assert(d.bytes > 1000, `download non-empty (${d.bytes} bytes)`);
    t.assert(d.magic === 'png', `download magic is png (got ${d.magic}, name=${d.name})`);
    t.assert(/\.png$/i.test(d.name || ''), `download filename ends .png (got ${d.name})`);

    const dlPath = path.join(process.cwd(), '.scratch', 'downloads', 'photo-editor', d.name);
    try {
      const buf = fs.readFileSync(dlPath);
      const dims = pngDimensions(buf);
      t.note(`png dimensions: ${JSON.stringify(dims)}`);
      t.assert(!!dims, 'PNG IHDR dimensions parseable');
      if (dims) t.assert(dims.w === 320 && dims.h === 200, `output preserved original 320x200 dimensions (got ${dims.w}x${dims.h})`);

      // Semantic pixel check: brightened + captioned output must differ from the source photo.
      // Decode both in-page on canvas and compare mean luminance; +35 brightness should raise it.
      const inBuf = fs.readFileSync(path.join(t.fixtures, 'photo.jpg'));
      const meanDiff = await t.page.evaluate(async ([inB64, outB64]) => {
        const load = async (b64, mime) => {
          const img = new Image();
          img.src = `data:${mime};base64,${b64}`;
          await img.decode();
          const c = document.createElement('canvas');
          c.width = img.naturalWidth; c.height = img.naturalHeight;
          const ctx = c.getContext('2d');
          ctx.drawImage(img, 0, 0);
          const data = ctx.getImageData(0, 0, c.width, c.height).data;
          let sum = 0, n = 0;
          for (let i = 0; i < data.length; i += 4) { sum += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]; n++; }
          return sum / Math.max(1, n);
        };
        const mi = await load(inB64, 'image/jpeg');
        const mo = await load(outB64, 'image/png');
        return { input: mi, output: mo, diff: mo - mi };
      }, [inBuf.toString('base64'), buf.toString('base64')]).catch((e) => ({ error: String(e).slice(0, 200) }));
      t.note(`mean luminance: ${JSON.stringify(meanDiff)}`);
      if (meanDiff && typeof meanDiff.diff === 'number') {
        t.assert(Math.abs(meanDiff.diff) > 3, `edited pixels differ from source (mean luminance input=${meanDiff.input?.toFixed(1)} output=${meanDiff.output?.toFixed(1)} diff=${meanDiff.diff?.toFixed(1)})`);
      } else {
        t.note(`pixel comparison unavailable: ${JSON.stringify(meanDiff)}`);
      }
    } catch (e) {
      t.note(`download semantic check read failed: ${String(e).slice(0, 300)}`);
      t.assert(false, `could not verify downloaded PNG (${String(e).slice(0, 200)})`);
    }
  }
}
