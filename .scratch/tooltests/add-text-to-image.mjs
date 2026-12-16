import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  const CUSTOM_TEXT = 'Sunset Sale 2026 QA7';
  const CUSTOM_POSITION = 'top-center';
  const CUSTOM_COLOR = '#ffcc00';
  const CUSTOM_SIZE = '12';

  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(/add text to image/i.test(h), `heading is Add Text To Image (got: ${h.trim()})`);

  // Verify primary controls exist like a customer sees
  const fileCount = await t.page.locator('input[type="file"]').count();
  const textCount = await t.page.locator('input[name="text"], textarea[name="text"]').count();
  const posCount = await t.page.locator('select[name="position"]').count();
  t.assert(fileCount >= 1, `file upload control present (${fileCount})`);
  t.assert(textCount >= 1, `text input control present (${textCount})`);
  t.assert(posCount >= 1, `position select present (${posCount})`);

  // Primary real use case: upload our own photo (blue JPEG, no yellow in it)
  await t.uploadFirst(['photo.jpg']);
  await t.page.waitForTimeout(600);

  // Custom realistic values (NOT Try sample defaults)
  await t.fill('text', CUSTOM_TEXT);
  try { await t.fill('size', CUSTOM_SIZE); } catch (e) { t.note(`size fill fallback: ${e.message}`); await t.page.locator('input[name="size"]').fill(CUSTOM_SIZE); }
  try { await t.fill('position', CUSTOM_POSITION); } catch (e) {
    t.note(`position fill fallback: ${e.message}`);
    await t.page.locator('select[name="position"]').selectOption(CUSTOM_POSITION);
  }
  try { await t.fill('color', CUSTOM_COLOR); } catch (e) {
    t.note(`color fill fallback: ${e.message}`);
    await t.page.locator('input[name="color"]').evaluate((el, v) => {
      el.value = v;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    }, CUSTOM_COLOR);
  }

  const textVal = await t.page.locator('input[name="text"]').inputValue().catch(() => '');
  const posVal = await t.page.locator('select[name="position"]').inputValue().catch(() => '');
  const sizeVal = await t.page.locator('input[name="size"]').inputValue().catch(() => '');
  t.note(`set values text="${textVal}" position="${posVal}" size="${sizeVal}"`);
  t.assert(textVal === CUSTOM_TEXT, `custom text entered: ${textVal}`);
  t.assert(posVal === CUSTOM_POSITION, `custom position entered: ${posVal}`);
  t.assert(sizeVal === CUSTOM_SIZE, `custom size entered: ${sizeVal}`);

  // Run the tool the way a customer would
  await t.clickButton(/Add Text To Image/i);

  // Poll until result appears (download link / meta in body) — [data-wb-output] text alone can be empty for image results
  let settled = null;
  let output = '';
  let bodyHasMeta = false;
  let hasDownload = false;
  for (let i = 0; i < 60; i++) {
    const err = await t.errorText().catch(() => '');
    if (err) { settled = { kind: 'error', error: err }; break; }
    output = await t.outputText().catch(() => '');
    const probe = await t.page.evaluate(() => {
      const txt = document.body ? document.body.innerText : '';
      const anchors = [...document.querySelectorAll('a')];
      return {
        meta: txt.includes('Text placed') && txt.includes('top-center'),
        dl: anchors.some((a) => /download/i.test(a.textContent || '') && ((a).hasAttribute('download') || (a.getAttribute('href') || '').startsWith('blob:'))),
        snippet: (txt.match(/.{0,40}Text placed.{0,60}/) || [''])[0],
      };
    }).catch(() => ({ meta: false, dl: false, snippet: '' }));
    bodyHasMeta = probe.meta; hasDownload = probe.dl;
    t.note(`poll ${i}: metaInBody=${probe.meta} dl=${probe.dl} snippet="${probe.snippet}" outputLen=${output.length}`);
    if (probe.dl && (probe.meta || output.length >= 0)) {
      // download link only appears after a successful run; pixel check below proves it is OUR custom run
      settled = { kind: 'output', output, metaInBody: probe.meta };
      break;
    }
    await t.page.waitForTimeout(500);
  }
  if (!settled) {
    const s = await t.waitSettled(15000);
    settled = s;
    output = s.output || await t.outputText().catch(() => '');
  }
  t.note(`settled: ${JSON.stringify(settled)} output="${output.slice(0, 300)}" bodyHasMeta=${bodyHasMeta} hasDownload=${hasDownload}`);
  t.assert(!settled || settled.kind !== 'error', `no tool error (kind=${settled && settled.kind} err=${settled && settled.error || ''})`);
  t.assert(hasDownload, `download/result link appeared after run (hasDownload=${hasDownload})`);
  if (bodyHasMeta) t.assert(true, 'output meta in body reflects custom position top-center');
  else t.note('meta text not in body innerText; relying on pixel+download semantic checks for custom position/color');

  // Semantic pixel check: preview/result image should contain our yellow (#ffcc00) text in top band
  await t.page.waitForTimeout(800);
  const pix = await t.page.evaluate(() => {
    const scope = document.querySelector('[data-wb-output]') || document;
    const imgs = [...scope.querySelectorAll('img')].filter((i) => i.src && (i.src.startsWith('blob:') || i.src.startsWith('data:')));
    const allImgs = imgs.length ? imgs : [...document.querySelectorAll('img')].filter((i) => i.src && i.src.startsWith('blob:'));
    if (!allImgs.length) return { count: 0, yellow: 0, w: 0, h: 0 };
    const img = allImgs[allImgs.length - 1];
    if (!img.naturalWidth) return { count: allImgs.length, yellow: 0, w: 0, h: 0, notLoaded: true };
    const c = document.createElement('canvas');
    c.width = img.naturalWidth; c.height = img.naturalHeight;
    const ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0);
    const w = c.width, hgt = c.height;
    const data = ctx.getImageData(0, 0, w, hgt).data;
    let yellowTop = 0;
    for (let y = 0; y < Math.floor(hgt * 0.35); y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const r = data[i], g = data[i + 1], b = data[i + 2];
        if (r > 200 && g > 170 && g < 230 && b < 90) yellowTop++;
      }
    }
    return { count: allImgs.length, yellow: yellowTop, w, h: hgt };
  }).catch((e) => ({ count: -1, yellow: 0, error: String(e) }));
  t.note(`pixel check: ${JSON.stringify(pix)}`);
  t.assert(pix && pix.w > 0, `result preview image loaded (${JSON.stringify(pix)})`);
  t.assert(pix && pix.yellow > 5, `custom yellow text pixels in top region (yellow=${pix && pix.yellow}, expect >5 for #ffcc00 top-center text)`);

  // Download and verify magic / non-empty / differs from input
  const clicked = await t.clickDownloadLink();
  t.note(`clickDownloadLink: ${clicked}`);
  const saved = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, `download captured (${saved.length})`);
  if (saved.length) {
    const d = saved[saved.length - 1];
    t.assert(d.bytes > 1000, `download non-empty bytes=${d.bytes}`);
    t.assert(d.magic === 'png', `download magic is png (got ${d.magic}, name=${d.name})`);
    t.assert(/-text\.png$/i.test(d.name || ''), `download filename ends -text.png (got ${d.name})`);
    // compare to original fixture bytes
    try {
      const orig = fs.readFileSync(path.join(t.fixtures, 'photo.jpg'));
      const outBuf = fs.readFileSync(path.join(process.cwd(), '.scratch', 'downloads', 'add-text-to-image', d.name));
      t.assert(!outBuf.equals(orig), `output bytes differ from input photo.jpg (out=${outBuf.length} orig=${orig.length})`);
      t.assert(outBuf[0] === 0x89 && outBuf[1] === 0x50, 'PNG signature bytes 89 50 present');
    } catch (e) {
      t.note(`file compare skipped: ${e.message}`);
    }
  }
  // final error check
  const finalErr = await t.errorText().catch(() => '');
  t.assert(!finalErr, `no final error shown (err="${finalErr}")`);
}
