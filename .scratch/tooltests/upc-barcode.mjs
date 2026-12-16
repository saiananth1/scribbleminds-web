import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const h = await t.heading();
  t.note(`heading: ${h}`);
  t.assert(/UPC/i.test(h || ''), `heading mentions UPC: ${h}`);
  t.assert(/UPC-A Barcode/i.test(h || ''), `heading is UPC-A Barcode: ${h}`);

  const body0 = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/First 11 digits/i.test(body0), 'page shows First 11 digits field label');
  t.assert(/Generate UPC-A/i.test(body0), 'page shows Generate UPC-A action');

  // Own realistic input: 11-digit base (not the default 03600029145, not Try sample alone)
  const base = '85023910471';
  // UPC-A check digit per spec/code: odd positions (0-indexed even) x3, even x1
  let sum = 0;
  for (let i = 0; i < 11; i++) sum += Number(base[i]) * (i % 2 === 0 ? 3 : 1);
  const check = (10 - (sum % 10)) % 10;
  const expectedFull = `${base}${check}`;
  t.note(`base=${base} sum=${sum} check=${check} expectedFull=${expectedFull}`);
  t.assert(expectedFull === '850239104716', `precomputed expected full UPC is 850239104716 (got ${expectedFull})`);
  t.assert(base.length === 11, 'custom base is 11 digits');

  try {
    await t.fill('input', base);
  } catch (e) {
    t.note(`fill(input) failed, falling back: ${e.message}`);
    await t.fillFirstInput(base);
  }
  const fieldVal = await t.page.evaluate(() => {
    const el = document.querySelector('input[name="input"], textarea[name="input"], input[type="text"]');
    return el ? el.value : '';
  }).catch(() => '');
  t.assert(fieldVal === base, `input field holds custom value "${base}" (got "${fieldVal}")`);

  await t.clickButton(/Generate UPC-A/i);

  // Poll until output reflects OUR custom input (avoid placeholder/default 036000291452 false-positive)
  let output = '';
  let found = false;
  for (let i = 0; i < 40; i++) {
    output = await t.page.evaluate(() => {
      const out = document.querySelector('[data-wb-output]');
      return out ? (out.textContent || '') : '';
    }).catch(() => '');
    if (output.includes(expectedFull)) { found = true; break; }
    const err = await t.errorText().catch(() => '');
    if (err && i > 4) { t.note(`error seen: ${err}`); break; }
    await t.page.waitForTimeout(500);
  }
  t.note(`output snippet: ${String(output).slice(0, 500)}`);
  t.assert(found, `output reflects custom full UPC ${expectedFull} (with auto check digit)`);
  t.assert(!output.includes('036000291452') || output.includes(expectedFull), 'output is not just the default sample UPC');
  t.assert(/<svg/i.test(output) || /rect/i.test(output), 'output contains SVG barcode markup');

  const errText = await t.errorText().catch(() => '');
  t.assert(!errText, `no tool error (got: ${errText})`);

  // Download the SVG and verify semantically
  const clicked = await t.clickDownloadLink();
  t.note(`download link clicked: ${clicked}`);
  await t.page.waitForTimeout(800);
  const dl = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(dl)}`);
  t.assert(dl.length > 0, 'download captured via clickDownloadLink/saveDownloads');
  if (dl.length > 0) {
    t.assert(dl.every((d) => d.bytes > 0), 'download(s) non-empty');
    t.assert(dl.some((d) => /upc-barcode/i.test(d.name) && d.name.includes(expectedFull)), `download filename contains expected UPC ${expectedFull}: ${dl.map(d=>d.name).join(',')}`);
    t.assert(dl.some((d) => /\.svg$/i.test(d.name)), `download is SVG file: ${dl.map(d=>d.name).join(',')}`);
    try {
      const dir = path.join(process.cwd(), '.scratch', 'downloads', 'upc-barcode');
      const files = fs.readdirSync(dir);
      t.note(`files in download dir: ${files.join(',')}`);
      const svgFile = files.find((f) => f.endsWith('.svg') && f.includes(expectedFull)) || files.find((f) => f.endsWith('.svg'));
      t.assert(!!svgFile, 'saved .svg file present on disk');
      if (svgFile) {
        const content = fs.readFileSync(path.join(dir, svgFile), 'utf8');
        const head = Buffer.from(content.slice(0, 20));
        t.note(`svg head magic-ish: ${content.slice(0, 60)}`);
        t.assert(content.includes('<svg'), 'saved file is SVG markup');
        t.assert(content.includes(expectedFull), `saved SVG contains expected full UPC ${expectedFull}`);
        t.assert(content.includes('<rect'), 'saved SVG contains barcode bars (rects)');
        t.assert(content.length > 200, `saved SVG non-trivial length (${content.length})`);
        t.assert(head.length > 0, 'saved SVG non-empty bytes');
      }
    } catch (e) {
      t.note(`fs check failed: ${e.message}`);
      t.assert(false, `could read saved download: ${e.message}`);
    }
  }
}
