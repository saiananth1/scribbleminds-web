import fs from 'node:fs';
import path from 'node:path';

function pngDimensions(buf) {
  if (!buf || buf.length < 24) return null;
  if (!(buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47)) return null;
  return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
}

export default async function run(t) {
  await t.goto();
  const h = ((await t.heading()) || '').trim();
  t.note(`heading: ${h}`);
  t.assert(/favicon/i.test(h), `heading mentions Favicon (got: ${h})`);

  const bodyText = async () => {
    try { return await t.page.locator('body').innerText(); } catch { return ''; }
  };
  const body0 = await bodyText();
  t.assert(/Letter or emoji/i.test(body0), 'Letter or emoji control/label present');
  t.assert(/Background color/i.test(body0), 'Background color label present');
  t.assert(/Text color/i.test(body0), 'Text color label present');

  const textCount = await t.page.locator('input[name="text"]').count().catch(() => 0);
  t.assert(textCount > 0, `letter text input present (count=${textCount})`);
  const colorCount = await t.page.locator('input[type="color"]').count().catch(() => 0);
  t.assert(colorCount >= 2, `at least 2 color inputs present (count=${colorCount})`);
  const btnCount = await t.page.getByRole('button', { name: /Generate Favicons/i }).count().catch(() => 0);
  t.assert(btnCount > 0, `Generate Favicons button present (count=${btnCount})`);

  async function setColor(name, value) {
    try { await t.fill(name, value); } catch (e) { t.note(`fill color ${name} failed: ${String(e).slice(0, 200)}`); }
    let cur = '';
    try { cur = await t.page.locator(`input[name="${name}"]`).first().inputValue(); } catch {}
    t.note(`color ${name} after fill = ${cur}`);
    if ((cur || '').toLowerCase() !== value.toLowerCase()) {
      await t.page.evaluate(([n, v]) => {
        const el = document.querySelector(`input[name="${n}"]`);
        if (el) {
          el.value = v;
          el.dispatchEvent(new Event('input', { bubbles: true }));
          el.dispatchEvent(new Event('change', { bubbles: true }));
        }
      }, [name, value]);
      try { cur = await t.page.locator(`input[name="${name}"]`).first().inputValue(); } catch {}
      t.note(`color ${name} after evaluate = ${cur}`);
    }
    return cur;
  }

  // PRIMARY real use case with OWN input (not Try sample, not defaults S/#2251ff/#ffffff):
  // letter "Z", teal background #0f766e, pale-yellow foreground #fef08a
  await t.fill('text', 'Z');
  const textVal = await t.page.locator('input[name="text"]').first().inputValue().catch(() => '');
  t.assert(textVal === 'Z', `custom letter set to Z (got ${textVal})`);

  const bgVal = await setColor('background', '#0f766e');
  t.assert((bgVal || '').toLowerCase() === '#0f766e', `background set to #0f766e (got ${bgVal})`);
  const fgVal = await setColor('foreground', '#fef08a');
  t.assert((fgVal || '').toLowerCase() === '#fef08a', `foreground set to #fef08a (got ${fgVal})`);

  await t.page.waitForTimeout(800);

  // Run the tool the way a customer would: click primary action
  await t.clickButton(/Generate Favicons/i);
  const settled = await t.waitSettled(30000).catch(() => ({ kind: 'timeout' }));
  t.note(`settled: ${settled.kind} output=${String(settled.output || settled.error || '').slice(0, 200)}`);
  await t.page.waitForTimeout(800);

  const err = await t.errorText().catch(() => '');
  t.assert(!err, `no tool error displayed${err ? `: ${err}` : ''}`);

  // Semantic output checks: meta line produced by generator
  const meta = await t.page.locator('[data-wb-meta]').textContent().catch(() => '');
  t.note(`meta: ${meta}`);
  t.assert(/Generated PNG favicon set/i.test(meta || ''), 'meta says Generated PNG favicon set');
  t.assert(/32/.test(meta || '') && /192/.test(meta || '') && /512/.test(meta || ''), 'meta lists 32/192/512 sizes');

  const body1 = await bodyText();
  t.assert(/Download favicon-32x32\.png/i.test(body1), 'output has Download favicon-32x32.png link');
  t.assert(/Download icon-192\.png/i.test(body1), 'output has Download icon-192.png link');
  t.assert(/Download icon-512\.png/i.test(body1), 'output has Download icon-512.png link');

  // Preview image should be the 512 icon
  const preview = await t.page.evaluate(() => {
    const img = document.querySelector('.wb-img-preview');
    if (!img) return null;
    return { alt: img.alt, w: img.naturalWidth, h: img.naturalHeight };
  }).catch(() => null);
  t.note(`preview: ${JSON.stringify(preview)}`);
  t.assert(!!preview && preview.w === 512 && preview.h === 512, `preview img is 512x512 (got ${preview ? preview.w + 'x' + preview.h : 'none'})`);

  // Download all three generated PNGs the way a customer would
  const c1 = await t.clickDownloadLink(/favicon-32x32\.png/i);
  t.assert(c1, 'clicked Download favicon-32x32.png link');
  await t.page.waitForTimeout(400);
  const c2 = await t.clickDownloadLink(/icon-192\.png/i);
  t.assert(c2, 'clicked Download icon-192.png link');
  await t.page.waitForTimeout(400);
  const c3 = await t.clickDownloadLink(/icon-512\.png/i);
  t.assert(c3, 'clicked Download icon-512.png link');
  await t.page.waitForTimeout(600);

  const dl = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(dl)}`);
  t.assert(dl.length >= 3, `3 downloads captured (got ${dl.length})`);
  if (dl.length) {
    t.assert(dl.every((d) => d.bytes > 0), `all downloads non-empty (bytes=${dl.map((d) => d.bytes).join(',')})`);
    t.assert(dl.every((d) => d.magic === 'png'), `all downloads magic png (got ${dl.map((d) => d.magic).join(',')})`);
    const names = dl.map((d) => d.name);
    t.assert(names.includes('favicon-32x32.png'), `includes favicon-32x32.png (got ${names.join(',')})`);
    t.assert(names.includes('icon-192.png'), `includes icon-192.png (got ${names.join(',')})`);
    t.assert(names.includes('icon-512.png'), `includes icon-512.png (got ${names.join(',')})`);

    // Parse PNG IHDR dimensions from saved files — must match advertised sizes
    const expected = { 'favicon-32x32.png': 32, 'icon-192.png': 192, 'icon-512.png': 512 };
    for (const [name, size] of Object.entries(expected)) {
      const p = path.join(process.cwd(), '.scratch', 'downloads', 'favicon-generator', name);
      try {
        const buf = fs.readFileSync(p);
        const dims = pngDimensions(buf);
        t.note(`${name} dims: ${JSON.stringify(dims)} bytes=${buf.length}`);
        t.assert(!!dims && dims.w === size && dims.h === size, `${name} is ${size}x${size} PNG (got ${dims ? dims.w + 'x' + dims.h : 'unparseable'})`);
      } catch (e) {
        t.note(`dim check ${name} failed: ${String(e).slice(0, 200)}`);
        t.assert(false, `${name} readable for dimension check`);
      }
    }
  }
  await t.screenshot().catch(() => {});
}
