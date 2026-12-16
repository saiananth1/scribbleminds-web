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
  t.assert(/Letter \/ Emoji Favicon/i.test(h), `heading is Letter / Emoji Favicon (got: ${h})`);

  const bodyText = async () => {
    try { return await t.page.locator('body').innerText(); } catch { return ''; }
  };
  const body0 = await bodyText();
  t.assert(/Background color/i.test(body0), 'Background color label present');
  t.assert(/Foreground/i.test(body0), 'Foreground label present');
  t.assert(/\bText\b/.test(body0), 'Text label present');

  const textCount = await t.page.locator('input[name="text"]').count().catch(() => 0);
  t.assert(textCount > 0, `text input present (count=${textCount})`);
  const bgCount = await t.page.locator('input[name="background"][type="color"]').count().catch(() => 0);
  const fgCount = await t.page.locator('input[name="foreground"][type="color"]').count().catch(() => 0);
  t.assert(bgCount > 0, `background color input present (count=${bgCount})`);
  t.assert(fgCount > 0, `foreground color input present (count=${fgCount})`);
  const btnCount = await t.page.getByRole('button', { name: /Letter \/ Emoji Favicon/i }).count().catch(() => 0);
  t.assert(btnCount > 0, `primary action button present (count=${btnCount})`);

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

  // PRIMARY real use case with OWN realistic input (not Try sample, not default S/#2251ff/#ffffff):
  // "Northwind" initials NW, teal background #0f766e, pale-yellow foreground #fef08a
  await t.fill('text', 'NW');
  const textVal = await t.page.locator('input[name="text"]').first().inputValue().catch(() => '');
  t.assert(textVal === 'NW', `custom text set to NW (got ${textVal})`);

  const bgVal = await setColor('background', '#0f766e');
  t.assert((bgVal || '').toLowerCase() === '#0f766e', `background set to #0f766e (got ${bgVal})`);
  const fgVal = await setColor('foreground', '#fef08a');
  t.assert((fgVal || '').toLowerCase() === '#fef08a', `foreground set to #fef08a (got ${fgVal})`);

  // Run the tool the way a customer would: click the primary action button
  try {
    await t.clickButton(/Letter \/ Emoji Favicon/i);
    t.note('clicked primary action Letter / Emoji Favicon');
  } catch (e) {
    t.note(`primary button click failed (liveRun may already be running): ${String(e).slice(0, 200)}`);
  }

  // Poll until output reflects OUR custom input (NW) — default/S output would false-positive waitSettled
  let meta = '';
  let body1 = '';
  const deadline = Date.now() + 30000;
  while (Date.now() < deadline) {
    meta = (await t.page.locator('[data-wb-meta]').textContent().catch(() => '')) || '';
    body1 = await bodyText();
    if (/NW/.test(meta) && /Download favicon\.ico/i.test(body1) && /Download favicon-64\.png/i.test(body1)) break;
    const err0 = await t.errorText().catch(() => '');
    if (err0) { t.note(`error while polling: ${err0}`); break; }
    await t.page.waitForTimeout(500);
  }
  t.note(`meta after custom run: ${meta}`);
  t.assert(/NW/.test(meta || ''), `meta reflects custom text NW (got: ${meta})`);
  t.assert(/Favicon for/i.test(meta || '') && /multi-size \.ico \+ 64px PNG/i.test(meta || ''), 'meta says multi-size .ico + 64px PNG');

  const err = await t.errorText().catch(() => '');
  t.assert(!err, `no tool error displayed${err ? `: ${err}` : ''}`);

  body1 = await bodyText();
  t.assert(/Download favicon\.ico/i.test(body1), 'output has Download favicon.ico link');
  t.assert(/Download favicon-64\.png/i.test(body1), 'output has Download favicon-64.png link');

  // Semantic pixel check on the 64px PNG preview: corner = bg #0f766e, letter pixels = fg #fef08a
  const pixels = await t.page.evaluate(() => {
    const img = document.querySelector('img[alt="Preview of favicon-64.png"]');
    if (!img || !img.naturalWidth) return null;
    const c = document.createElement('canvas');
    c.width = img.naturalWidth; c.height = img.naturalHeight;
    const ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0);
    const corner = ctx.getImageData(1, 1, 1, 1).data;
    const all = ctx.getImageData(0, 0, c.width, c.height).data;
    let fgCount = 0;
    for (let i = 0; i < all.length; i += 4) {
      if (Math.abs(all[i] - 254) < 12 && Math.abs(all[i + 1] - 240) < 12 && Math.abs(all[i + 2] - 138) < 12) fgCount++;
    }
    return { w: img.naturalWidth, h: img.naturalHeight, corner: [corner[0], corner[1], corner[2]], fgCount };
  }).catch((e) => { t.note(`pixel eval failed: ${String(e).slice(0, 200)}`); return null; });
  t.note(`preview pixels: ${JSON.stringify(pixels)}`);
  t.assert(!!pixels && pixels.w === 64 && pixels.h === 64, `64px PNG preview is 64x64 (got ${pixels ? pixels.w + 'x' + pixels.h : 'none'})`);
  t.assert(!!pixels && pixels.corner[0] === 15 && pixels.corner[1] === 118 && pixels.corner[2] === 110, `corner pixel is background #0f766e rgb(15,118,110) (got ${pixels ? pixels.corner.join(',') : 'none'})`);
  t.assert(!!pixels && pixels.fgCount > 20, `foreground #fef08a letter pixels present (count=${pixels ? pixels.fgCount : 'none'})`);

  // Download both files the way a customer would
  const c1 = await t.clickDownloadLink(/Download favicon\.ico/i);
  t.assert(c1, 'clicked Download favicon.ico link');
  await t.page.waitForTimeout(400);
  const c2 = await t.clickDownloadLink(/Download favicon-64\.png/i);
  t.assert(c2, 'clicked Download favicon-64.png link');
  await t.page.waitForTimeout(600);

  const dl = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(dl)}`);
  t.assert(dl.length >= 2, `2 downloads captured (got ${dl.length})`);
  if (dl.length) {
    t.assert(dl.every((d) => d.bytes > 0), `all downloads non-empty (bytes=${dl.map((d) => d.bytes).join(',')})`);
    const byName = Object.fromEntries(dl.map((d) => [d.name, d]));
    t.assert(!!byName['favicon.ico'], `includes favicon.ico (got ${dl.map((d) => d.name).join(',')})`);
    t.assert(!!byName['favicon-64.png'], `includes favicon-64.png (got ${dl.map((d) => d.name).join(',')})`);
    t.assert(byName['favicon-64.png'] && byName['favicon-64.png'].magic === 'png', `favicon-64.png magic is png (got ${byName['favicon-64.png'] && byName['favicon-64.png'].magic})`);

    // favicon.ico header: reserved(2)=0, type(2)=1, count(2)=3
    const icoPath = path.join(process.cwd(), '.scratch', 'downloads', 'text-favicon', 'favicon.ico');
    try {
      const ico = fs.readFileSync(icoPath);
      const hdr = ico.length >= 6 ? [ico.readUInt16LE(0), ico.readUInt16LE(2), ico.readUInt16LE(4)] : [];
      t.note(`ico header reserved/type/count=${hdr.join(',')} bytes=${ico.length}`);
      t.assert(ico.length > 100 && hdr[0] === 0 && hdr[1] === 1 && hdr[2] === 3, `favicon.ico is valid ICO header count=3 (got ${hdr.join(',')}, bytes=${ico.length})`);
    } catch (e) {
      t.note(`ico check failed: ${String(e).slice(0, 200)}`);
      t.assert(false, 'favicon.ico readable for header check');
    }

    const pngPath = path.join(process.cwd(), '.scratch', 'downloads', 'text-favicon', 'favicon-64.png');
    try {
      const buf = fs.readFileSync(pngPath);
      const dims = pngDimensions(buf);
      t.note(`favicon-64.png dims: ${JSON.stringify(dims)} bytes=${buf.length}`);
      t.assert(!!dims && dims.w === 64 && dims.h === 64, `favicon-64.png is 64x64 PNG (got ${dims ? dims.w + 'x' + dims.h : 'unparseable'})`);
    } catch (e) {
      t.note(`png check failed: ${String(e).slice(0, 200)}`);
      t.assert(false, 'favicon-64.png readable for dimension check');
    }
  }
  await t.screenshot().catch(() => {});
}
