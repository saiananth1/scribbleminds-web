import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();

  const heading = ((await t.heading()) || '').trim();
  t.note(`heading: ${heading}`);
  t.assert(/extract dominant colors/i.test(heading), `heading is "Extract Dominant Colors from Image" (got: "${heading}")`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, `image file picker present (count=${fileCount})`);

  const runCount = await t.page.getByRole('button', { name: /extract colors/i }).count();
  t.assert(runCount > 0, `"Extract Colors" primary button present (count=${runCount})`);

  const bodyText0 = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/choose image/i.test(bodyText0), 'Choose image label visible');
  t.assert(/quantized hex|dominant/i.test(bodyText0), 'page explains dominant/quantized hex palette');
  t.assert(/100% local|zero bytes uploaded|no uploads/i.test(bodyText0), 'local processing disclosure visible');

  const getResult = () =>
    t.page.evaluate(() => {
      const meta = (document.querySelector('[data-wb-meta]')?.textContent || '').trim();
      const status = (document.querySelector('[data-wb-status]')?.textContent || '').trim();
      const rows = [...document.querySelectorAll('[data-wb-output] table tr')].map((tr) =>
        [...tr.querySelectorAll('th,td')].map((c) => (c.textContent || '').trim()),
      );
      const pre = document.querySelector('[data-wb-output] pre')?.textContent || '';
      const swatch = document.querySelector('[data-wb-output] .wb-swatch');
      const swatchBg = swatch ? swatch.style.background || swatch.getAttribute('style') || '' : '';
      return { meta, status, rows, pre, swatchBg, hasSwatch: !!swatch };
    }).catch(() => ({ meta: '', status: '', rows: [], pre: '', swatchBg: '', hasSwatch: false }));

  async function waitForResult(re, timeoutMs = 30000) {
    const start = Date.now();
    let last = null;
    while (Date.now() - start < timeoutMs) {
      const err = await t.errorText().catch(() => '');
      if (err) return { result: await getResult(), error: err };
      last = await getResult();
      if (re.test(last.meta) && last.rows.length > 1) return { result: last, error: '' };
      await t.page.waitForTimeout(500);
    }
    return { result: last, error: '' };
  }

  const QUANTIZED = new Set([0x00, 0x20, 0x40, 0x60, 0x80, 0xa0, 0xc0, 0xe0, 0xff]);
  const parseHex = (hex) => {
    const m = /^#([0-9A-F]{2})([0-9A-F]{2})([0-9A-F]{2})$/i.exec(hex || '');
    if (!m) return null;
    return { r: parseInt(m[1], 16), g: parseInt(m[2], 16), b: parseInt(m[3], 16) };
  };
  function checkPalette(result, fixtureName) {
    t.note(`meta(${fixtureName}): ${result.meta} | status: ${result.status}`);
    t.note(`rows: ${JSON.stringify(result.rows)}`);
    t.note(`pre: ${JSON.stringify(result.pre)}`);
    t.note(`swatchBg: ${result.swatchBg}`);
    t.assert(result.rows.length >= 3, `palette table has header + >=2 colors for ${fixtureName} (rows=${result.rows.length})`);
    if (!result.rows.length) return null;
    t.assert(result.rows[0][0] === 'HEX' && result.rows[0][1] === 'Share', `table header is HEX|Share (got ${JSON.stringify(result.rows[0])})`);
    const data = result.rows.slice(1);
    const shares = data.map((r) => parseFloat(r[1]));
    const hexes = data.map((r) => r[0]);
    for (const hex of hexes) {
      const c = parseHex(hex);
      t.assert(!!c, `row is a valid uppercase hex color: ${hex}`);
      if (c) {
        t.assert(QUANTIZED.has(c.r) && QUANTIZED.has(c.g) && QUANTIZED.has(c.b), `${hex} channels are quantized to 32-steps (r=${c.r} g=${c.g} b=${c.b})`);
      }
    }
    // shares descending, sum approx 100% of the top-N (tool normalises over top 8 only)
    const descending = shares.every((v, i) => i === 0 || v <= shares[i - 1] + 0.001);
    t.assert(descending, `shares are in descending order (${shares.join(', ')})`);
    const sum = shares.reduce((a, b) => a + b, 0);
    t.assert(sum > 90 && sum <= 100.5, `shares sum to ~100% over top colors (got ${sum.toFixed(1)}%)`);
    // <pre> text export must match the table hex order exactly
    const preLines = result.pre.split('\n').map((s) => s.trim()).filter(Boolean);
    t.assert(JSON.stringify(preLines) === JSON.stringify(hexes), `pre text lines match table HEX order (${preLines.join(',')} vs ${hexes.join(',')})`);
    t.assert(result.hasSwatch && result.swatchBg.length > 0, 'palette swatch gradient rendered');
    if (result.hasSwatch && data.length && parseHex(data[0][0])) {
      const c = parseHex(data[0][0]);
      const rgbStr = `rgb(${c.r}, ${c.g}, ${c.b})`;
      const hexStr = data[0][0].toLowerCase();
      t.assert(result.swatchBg.toLowerCase().includes(hexStr) || result.swatchBg.includes(rgbStr), `swatch gradient starts with top color ${data[0][0]} (bg=${result.swatchBg.slice(0, 140)})`);
    }
    return { hexes, shares, top: parseHex(hexes[0]), topHex: hexes[0] };
  }

  // ---- PRIMARY custom use case 1: photo.jpg (solid blue #2251FF bg, white text, 320x200) ----
  const srcPath = path.join(t.fixtures, 'photo.jpg');
  const src = fs.readFileSync(srcPath);
  t.assert(src[0] === 0xff && src[1] === 0xd8, 'fixture photo.jpg is a real JPEG (SOI magic)');
  t.note(`custom input 1: photo.jpg ${src.length} bytes (solid #2251FF blue, NOT Try sample)`);
  await t.uploadFirst(['photo.jpg']);
  await t.page.waitForTimeout(800);
  const label1 = await t.page.locator('[data-wb-file-label]').first().textContent().catch(() => '');
  t.note(`file label after photo.jpg upload: ${label1}`);

  await t.clickButton(/extract colors/i);
  const first = await waitForResult(/quantized colors from photo\.jpg/i);
  if (first.error) t.assert(false, `tool error on photo.jpg: ${first.error}`);
  t.assert(/Top \d+ quantized colors from photo\.jpg/.test(first.result?.meta || ''), `meta reports palette extracted from photo.jpg (got: "${first.result?.meta}")`);
  const pal1 = checkPalette(first.result, 'photo.jpg');
  if (pal1 && pal1.top) {
    t.note(`photo.jpg top: ${pal1.topHex} rgb=${pal1.top.r},${pal1.top.g},${pal1.top.b} share=${pal1.shares[0]}%`);
    // Quantizing #2251FF to 32-steps: R 0x22->0x20(32), G 0x51->0x60(96) (or 0x40 at edges), B 0xFF->0xFF(255)
    t.assert(pal1.top.b === 255, `top color of blue photo is fully blue (B=255, got ${pal1.topHex})`);
    t.assert(pal1.top.r <= 32, `top color red channel low like #2251FF (R=${pal1.top.r}, got ${pal1.topHex})`);
    t.assert(pal1.top.g >= 64 && pal1.top.g <= 96, `top color green channel near #2251FF quantized (G=${pal1.top.g}, got ${pal1.topHex})`);
    t.assert(pal1.topHex === '#2060FF' || pal1.topHex === '#2040FF', `top hex is the expected quantized #2251FF (got ${pal1.topHex})`);
    t.assert(pal1.shares[0] >= 50, `dominant blue is majority of palette (share=${pal1.shares[0]}%)`);
  }

  // ---- PRIMARY custom use case 2: sample2.png (warm orange->red gradient, 300x220) proves input-driven ----
  const src2 = fs.readFileSync(path.join(t.fixtures, 'sample2.png'));
  t.assert(src2[0] === 0x89 && src2[1] === 0x50, 'fixture sample2.png is a real PNG');
  t.note(`custom input 2: sample2.png ${src2.length} bytes (warm gradient, NOT Try sample)`);
  await t.uploadFirst(['sample2.png']);
  await t.page.waitForTimeout(800);
  const label2 = await t.page.locator('[data-wb-file-label]').first().textContent().catch(() => '');
  t.note(`file label after sample2.png upload: ${label2}`);
  await t.clickButton(/extract colors/i);
  const second = await waitForResult(/quantized colors from sample2\.png/i);
  if (second.error) t.assert(false, `tool error on sample2.png: ${second.error}`);
  t.assert(/Top \d+ quantized colors from sample2\.png/.test(second.result?.meta || ''), `meta reports palette extracted from sample2.png (got: "${second.result?.meta}")`);
  const pal2 = checkPalette(second.result, 'sample2.png');
  if (pal1 && pal2 && pal2.top) {
    t.note(`sample2.png top: ${pal2.topHex} rgb=${pal2.top.r},${pal2.top.g},${pal2.top.b} share=${pal2.shares[0]}%`);
    t.assert(pal2.topHex !== pal1.topHex, `palette changes with input (photo top ${pal1.topHex} -> sample2 top ${pal2.topHex})`);
    t.assert(pal2.top.r > pal2.top.b, `warm gradient top is red-dominant R>B (got ${pal2.topHex} R=${pal2.top.r} B=${pal2.top.b})`);
    t.assert(pal2.top.r >= 160, `warm gradient top red channel high (R=${pal2.top.r}, got ${pal2.topHex})`);
  }

  const err = await t.errorText().catch(() => '');
  t.assert(!err, `no tool error shown at end${err ? `: ${err}` : ''}`);
}
