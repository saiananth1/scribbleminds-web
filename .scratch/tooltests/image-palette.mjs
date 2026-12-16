import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();

  const heading = ((await t.heading()) || '').trim();
  t.note(`heading: ${heading}`);
  t.assert(/image palette/i.test(heading), `heading is "Image Palette" (got: "${heading}")`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, `image file picker present (count=${fileCount})`);

  // Primary action button is labelled "Image Palette" (registry action)
  const btnCount = await t.page.getByRole('button', { name: /image palette/i }).count();
  t.assert(btnCount > 0, `"Image Palette" primary button present (count=${btnCount})`);

  const trySample = await t.page.getByRole('button', { name: 'Try sample' }).count().catch(() => 0);
  t.note(`Try sample button count: ${trySample} (not relied on; custom uploads below)`);

  const bodyText0 = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/palette/i.test(bodyText0), 'page copy mentions palette');
  t.assert(/choose|upload|image file/i.test(bodyText0), 'page prompts to choose/upload an image');

  const getResult = () =>
    t.page.evaluate(() => {
      const metaEl = document.querySelector('[data-wb-meta]');
      const meta = (metaEl?.textContent || '').trim();
      const status = (document.querySelector('[data-wb-status]')?.textContent || '').trim();
      const out = document.querySelector('[data-wb-output]');
      const outText = (out?.textContent || '').trim();
      const pre = out?.querySelector('pre')?.textContent || '';
      const rows = [...(out?.querySelectorAll('table tr') || [])].map((tr) =>
        [...tr.querySelectorAll('th,td')].map((c) => (c.textContent || '').trim()),
      );
      const swatch = out?.querySelector('.wb-swatch');
      const swatchBg = swatch ? swatch.style.background || swatch.getAttribute('style') || '' : '';
      return { meta, status, outText, pre, rows, swatchBg, hasSwatch: !!swatch };
    }).catch(() => ({ meta: '', status: '', outText: '', pre: '', rows: [], swatchBg: '', hasSwatch: false }));

  const parseHex = (hex) => {
    const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec((hex || '').trim());
    if (!m) return null;
    return { r: parseInt(m[1], 16), g: parseInt(m[2], 16), b: parseInt(m[3], 16) };
  };

  function paletteFrom(result) {
    // Preferred: CSS vars in <pre> like --palette-1: #2251ff;
    const fromPre = [...result.pre.matchAll(/--palette-(\d+):\s*(#[0-9a-fA-F]{6})\s*;/gi)].map((m) => m[2].toLowerCase());
    // Fallback: HEX column of table (header Color|HEX|RGB)
    const fromRows = result.rows.slice(1).map((r) => (r[1] || '').trim().toLowerCase()).filter((h) => /^#[0-9a-f]{6}$/i.test(h));
    return fromPre.length ? fromPre : fromRows;
  }

  async function waitForPalette(pred, timeoutMs = 30000) {
    const start = Date.now();
    let last = null;
    while (Date.now() - start < timeoutMs) {
      const err = await t.errorText().catch(() => '');
      last = await getResult();
      if (err) return { result: last, error: err };
      const hexes = paletteFrom(last);
      if (hexes.length >= 1 && pred(hexes, last)) return { result: last, error: '' };
      await t.page.waitForTimeout(500);
    }
    return { result: last, error: '' };
  }

  function checkCommon(result, hexes, label) {
    t.note(`${label} meta: ${result.meta} | status: ${result.status}`);
    t.note(`${label} pre: ${JSON.stringify(result.pre.slice(0, 400))}`);
    t.note(`${label} rows: ${JSON.stringify(result.rows).slice(0, 500)}`);
    t.note(`${label} swatchBg: ${result.swatchBg.slice(0, 200)}`);
    t.assert(/dominant palette/i.test(result.meta || ''), `${label}: meta reports "Dominant palette" (got "${result.meta}")`);
    t.assert(hexes.length >= 2, `${label}: palette has >=2 colors (got ${hexes.length}: ${hexes.join(',')})`);
    t.assert(hexes.length <= 8, `${label}: palette has <=8 colors (got ${hexes.length})`);
    for (const h of hexes) t.assert(!!parseHex(h), `${label}: valid hex color ${h}`);
    // CSS var text must be present and match table hex order when both rendered
    t.assert(/--palette-1:/.test(result.pre), `${label}: CSS vars text has --palette-1`);
    t.assert(/--palette-2:/.test(result.pre), `${label}: CSS vars text has --palette-2`);
    const rowHexes = result.rows.slice(1).map((r) => (r[1] || '').trim().toLowerCase()).filter((h) => /^#[0-9a-f]{6}$/i.test(h));
    if (rowHexes.length) {
      t.assert(JSON.stringify(rowHexes) === JSON.stringify(hexes), `${label}: table HEX order matches CSS vars (${rowHexes.join(',')} vs ${hexes.join(',')})`);
      t.assert(result.rows[0].join('|').toLowerCase().includes('hex'), `${label}: table header mentions HEX (got ${JSON.stringify(result.rows[0])})`);
      // RGB column for first row should agree with hex
      const c0 = parseHex(hexes[0]);
      const rgbCell = (result.rows[1] || [])[2] || '';
      if (c0 && rgbCell) {
        t.assert(rgbCell.replace(/\s/g, '') === `${c0.r},${c0.g},${c0.b}`, `${label}: first RGB cell ${rgbCell} matches top hex ${hexes[0]}`);
      }
    }
    if (result.hasSwatch) {
      t.assert(result.swatchBg.length > 0, `${label}: swatch gradient rendered with background`);
    }
  }

  // ---- PRIMARY custom use case 1: photo.jpg (solid #2251ff blue, white text, 320x200) ----
  const src1 = fs.readFileSync(path.join(t.fixtures, 'photo.jpg'));
  t.assert(src1[0] === 0xff && src1[1] === 0xd8, 'fixture photo.jpg is a real JPEG (SOI magic)');
  t.note(`custom input 1: photo.jpg ${src1.length} bytes (solid #2251ff, NOT Try sample)`);
  await t.uploadFirst(['photo.jpg']);
  await t.page.waitForTimeout(800);
  const label1 = await t.page.locator('[data-wb-file-label]').first().textContent().catch(() => '');
  t.note(`file label after photo.jpg upload: ${label1}`);
  t.assert(/photo\.jpg/.test(label1 || ''), `file label shows photo.jpg after upload (${label1})`);

  await t.clickButton(/image palette/i);
  // Poll until output reflects THIS blue input (not placeholder/default)
  const first = await waitForPalette((hexes) => {
    const c = parseHex(hexes[0]);
    return c && c.b >= 200 && c.r < 100; // blue-dominant
  });
  if (first.error) t.assert(false, `tool error on photo.jpg: ${first.error}`);
  const hexes1 = paletteFrom(first.result || { pre: '', rows: [] });
  checkCommon(first.result, hexes1, 'photo.jpg');
  const top1 = parseHex(hexes1[0]);
  if (top1) {
    t.note(`photo.jpg top: ${hexes1[0]} rgb=${top1.r},${top1.g},${top1.b}`);
    // Source #2251ff = (34,81,255); JPEG artifacts may shift a few units, bucket averaging keeps it close.
    t.assert(top1.b >= 240, `photo.jpg top is strongly blue B>=240 (got ${hexes1[0]})`);
    t.assert(top1.r >= 10 && top1.r <= 60, `photo.jpg top red near #22's 34 (got R=${top1.r})`);
    t.assert(top1.g >= 55 && top1.g <= 110, `photo.jpg top green near #51's 81 (got G=${top1.g})`);
    t.assert(top1.b > top1.r + 150 && top1.b > top1.g + 100, `photo.jpg top is blue-dominant (got ${hexes1[0]})`);
  }

  // ---- PRIMARY custom use case 2: sample2.png (warm #f59e0b -> #ef4444 gradient) proves input-driven ----
  const src2 = fs.readFileSync(path.join(t.fixtures, 'sample2.png'));
  t.assert(src2[0] === 0x89 && src2[1] === 0x50, 'fixture sample2.png is a real PNG');
  t.note(`custom input 2: sample2.png ${src2.length} bytes (warm orange-red gradient, NOT Try sample)`);
  await t.uploadFirst(['sample2.png']);
  await t.page.waitForTimeout(800);
  const label2 = await t.page.locator('[data-wb-file-label]').first().textContent().catch(() => '');
  t.note(`file label after sample2.png upload: ${label2}`);
  t.assert(/sample2\.png/.test(label2 || ''), `file label shows sample2.png after upload (${label2})`);

  await t.clickButton(/image palette/i);
  const second = await waitForPalette((hexes) => {
    const c = parseHex(hexes[0]);
    return c && c.r >= 160 && c.r > c.b + 80 && hexes[0] !== (hexes1[0] || '');
  });
  if (second.error) t.assert(false, `tool error on sample2.png: ${second.error}`);
  const hexes2 = paletteFrom(second.result || { pre: '', rows: [] });
  checkCommon(second.result, hexes2, 'sample2.png');
  const top2 = parseHex(hexes2[0]);
  if (top2) {
    t.note(`sample2.png top: ${hexes2[0]} rgb=${top2.r},${top2.g},${top2.b}`);
    t.assert(hexes2[0] !== hexes1[0], `palette changes with input (photo top ${hexes1[0]} -> sample2 top ${hexes2[0]})`);
    t.assert(top2.r >= 170, `warm gradient top red high R>=170 (got ${hexes2[0]} R=${top2.r})`);
    t.assert(top2.r > top2.b + 80, `warm gradient top is red-dominant R>B+80 (got ${hexes2[0]})`);
    t.assert(top2.r > top2.g, `warm gradient top R>G (got ${hexes2[0]})`);
    // At least one color in the warm palette should be near the #ef4444/#f59e0b ends: high R, low-mid G/B
    const warmish = hexes2.some((h) => { const c = parseHex(h); return c && c.r >= 170 && c.g <= 180 && c.b <= 130; });
    t.assert(warmish, `sample2 palette contains a warm orange/red color (got ${hexes2.join(',')})`);
  }

  // Output text (data-wb-output) must be non-empty and contain CSS vars for the LAST input
  const outText = second.result?.outText || (await t.outputText().catch(() => ''));
  t.assert(outText.length > 20 && /--palette-1:/.test(outText), `final output text contains CSS palette vars (len=${outText.length})`);

  const err = await t.errorText().catch(() => '');
  t.assert(!err, `no tool error shown at end${err ? `: ${err}` : ''}`);
}
