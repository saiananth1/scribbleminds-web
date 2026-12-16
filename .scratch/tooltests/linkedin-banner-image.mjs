import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const heading = await t.heading();
  t.note(`heading: ${heading}`);
  t.assert(/linkedin.*banner/i.test(heading || ''), `heading mentions LinkedIn banner: ${heading}`);

  // Controls present
  const hasFile = await t.page.locator('input[type="file"]').count();
  t.assert(hasFile > 0, 'file input present');
  const modeCount = await t.page.locator('select[name="mode"]').count();
  t.assert(modeCount > 0, 'mode select present');
  const bodyText = await t.page.evaluate(() => document.body.innerText.slice(0, 4000)).catch(() => '');
  t.note(`body snippet: ${bodyText.slice(0, 500).replace(/\s+/g, ' ')}`);
  t.assert(/1584/.test(bodyText) && /396/.test(bodyText), 'page mentions 1584x396 banner size');

  // PRIMARY real use case with OWN input: photo.jpg (320x200 fixture), fit mode, dark LinkedIn background
  await t.uploadFirst(['photo.jpg']);
  await t.page.waitForTimeout(800);

  // Select fit mode (distinct from default cover)
  try {
    await t.fill('mode', 'fit');
    const modeVal = await t.page.locator('select[name="mode"]').first().inputValue().catch(() => '');
    t.note(`mode after fill: ${modeVal}`);
    t.assert(modeVal === 'fit', `mode set to fit: ${modeVal}`);
  } catch (e) {
    t.note(`fill mode failed: ${e.message}`);
    // fallback via evaluate
    await t.page.evaluate(() => {
      const s = document.querySelector('select[name="mode"]');
      if (s) { s.value = 'fit'; s.dispatchEvent(new Event('input', { bubbles: true })); s.dispatchEvent(new Event('change', { bubbles: true })); }
    });
  }

  // Background color for fit padding (LinkedIn dark blue)
  let bgOk = false;
  try {
    await t.fill('background', '#051c2c');
    bgOk = true;
  } catch (e) {
    try {
      await t.page.evaluate(() => {
        const el = document.querySelector('input[name="background"]');
        if (el) { el.value = '#051c2c'; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }
      });
      bgOk = true;
    } catch {}
    t.note(`background fill fallback: ${e.message}`);
  }
  const bgVal = await t.page.evaluate(() => {
    const el = document.querySelector('input[name="background"]');
    return el ? el.value : '(none)';
  }).catch(() => '?');
  t.note(`background value: ${bgVal} bgOk=${bgOk}`);
  // Not fatal if color control differs, but note it
  t.assert(/background/i.test(bodyText) || bgVal === '#051c2c', `background control/value checked: ${bgVal}`);

  // Run primary action like a customer
  await t.clickButton(/Linkedin Banner Image/i);
  await t.page.waitForTimeout(500);

  // Poll until output reflects OUR custom input (photo 320x200, fit, 1584x396) - avoid waitSettled placeholder false positive
  let out = '';
  let err = '';
  const start = Date.now();
  while (Date.now() - start < 30000) {
    out = await t.page.evaluate(() => {
      const o = document.querySelector('[data-wb-output]');
      const m = document.querySelector('[data-wb-meta]');
      const ot = o ? (o.textContent || '').trim() : '';
      const mt = m ? (m.textContent || '').trim() : '';
      // meta (resized ... ) is in [data-wb-meta], preview/download in [data-wb-output]
      return (mt + ' ' + ot + ' ' + document.body.innerText.slice(0,3000)).trim();
    }).catch(() => '');
    err = await t.errorText().catch(() => '');
    if (err) break;
    if (/1584/.test(out) && /396/.test(out) && /320/.test(out) && /fit/.test(out)) break;
    // also check download link presence as progress
    await t.page.waitForTimeout(600);
  }
  t.note(`output after run: ${out.slice(0, 800)}`);
  t.note(`errorText: ${err}`);

  const metaOnly = await t.page.evaluate(() => {
    const m = document.querySelector('[data-wb-meta]');
    return m ? (m.textContent || '').trim() : '';
  }).catch(() => '');
  t.note(`metaOnly: ${metaOnly}`);
  const combined = metaOnly || out;
  t.assert(!err, `no tool error: ${err || '(none)'}`);
  t.assert(/LinkedIn banner/i.test(combined), `output labels LinkedIn banner: ${combined.slice(0,200)}`);
  t.assert(/320×200/.test(combined) || /320x200/.test(combined) || (/320/.test(combined) && /200/.test(combined)), `output shows source 320x200: ${combined.slice(0,200)}`);
  t.assert(/1584×396/.test(combined) || /1584x396/.test(combined) || (/1584/.test(combined) && /396/.test(combined)), `output shows target 1584x396: ${combined.slice(0,200)}`);
  t.assert(/\(fit\)/.test(combined), `output shows fit mode: ${combined.slice(0,200)}`);

  // Download verification
  const clicked = await t.clickDownloadLink();
  t.note(`clickDownloadLink: ${clicked}`);
  t.assert(clicked, 'download link present and clicked');

  // give download a moment then save
  await t.page.waitForTimeout(1000);
  const saved = await t.saveDownloads();
  t.note(`saved downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, `download captured: ${JSON.stringify(saved)}`);
  if (saved.length) {
    t.assert(saved.every(d => d.bytes > 0), 'download(s) non-empty');
    t.assert(saved.some(d => d.magic === 'png'), `download is PNG magic: ${saved.map(d=>d.magic).join(',')}`);
    t.assert(saved.some(d => /1584x396/.test(d.name)), `download filename contains 1584x396: ${saved.map(d=>d.name).join(',')}`);
    t.assert(saved.some(d => /photo/i.test(d.name)), `download filename derived from photo.jpg: ${saved.map(d=>d.name).join(',')}`);

    // Semantic dimension check: parse PNG IHDR from saved file on disk
    try {
      const dlDir = path.join(process.cwd(), '.scratch', 'downloads', 'linkedin-banner-image');
      const pngName = saved.find(d => d.magic === 'png')?.name;
      if (pngName) {
        const buf = fs.readFileSync(path.join(dlDir, pngName));
        t.assert(buf.length > 24 && buf[0] === 0x89 && buf[1] === 0x50, `png header bytes in saved file (${buf.length} bytes)`);
        const w = buf.readUInt32BE(16);
        const h = buf.readUInt32BE(20);
        t.note(`PNG dimensions: ${w}x${h}`);
        t.assert(w === 1584 && h === 396, `PNG dimensions exactly 1584x396: ${w}x${h}`);
      }
    } catch (e) {
      t.note(`PNG dimension parse error: ${e.message}`);
      t.assert(false, `PNG dimension parse failed: ${e.message}`);
    }
  }
}
