import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const h = await t.heading();
  t.note(`heading: ${h}`);
  t.assert(/barcode/i.test(h || ''), `heading mentions barcode: ${h}`);

  const body0 = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/Barcode text/i.test(body0), 'page shows Barcode text field label');
  t.assert(/Generate Barcode/i.test(body0), 'page shows Generate Barcode action');

  const custom = 'WIDGET-SKU-8842-X';
  // Primary real use case: encode our own SKU label (not just Try sample)
  try {
    await t.fill('input', custom);
  } catch (e) {
    t.note(`fill(input) failed, falling back: ${e.message}`);
    await t.fillFirstInput(custom);
  }
  // Verify the field actually holds our value before running
  const fieldVal = await t.page.evaluate(() => {
    const el = document.querySelector('input[name="input"], textarea[name="input"], input[type="text"]');
    return el ? el.value : '';
  }).catch(() => '');
  t.assert(fieldVal === custom, `input field holds custom value "${custom}" (got "${fieldVal}")`);

  await t.clickButton(/Generate Barcode/i);

  // Poll until output reflects OUR custom input (avoid placeholder/default false-positive)
  let output = '';
  let found = false;
  for (let i = 0; i < 40; i++) {
    output = await t.page.evaluate(() => {
      const out = document.querySelector('[data-wb-output]');
      return out ? (out.textContent || '') : document.body.innerText || '';
    }).catch(() => '');
    // Also check any svg/text in output area and meta
    if (output.includes(custom)) { found = true; break; }
    const err = await t.errorText().catch(() => '');
    if (err && i > 4) { t.note(`error seen: ${err}`); break; }
    await t.page.waitForTimeout(500);
  }
  t.note(`output snippet: ${String(output).slice(0, 400)}`);
  t.assert(found, `output reflects custom input ${custom}`);
  t.assert(/Code 128/i.test(output) || /<svg/i.test(output) || output.includes(custom), 'output is Code128/SVG barcode for custom text');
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
    t.assert(dl.some((d) => /barcode-generator.*\.svg$/i.test(d.name) || /\.svg$/i.test(d.name)), `download is SVG barcode file: ${dl.map(d=>d.name).join(',')}`);
    // Read saved file and verify it contains our custom label and svg header
    try {
      const dir = path.join(process.cwd(), '.scratch', 'downloads', 'barcode-generator');
      const files = fs.readdirSync(dir);
      t.note(`files in download dir: ${files.join(',')}`);
      const svgFile = files.find((f) => f.endsWith('.svg'));
      t.assert(!!svgFile, 'saved .svg file present on disk');
      if (svgFile) {
        const content = fs.readFileSync(path.join(dir, svgFile), 'utf8');
        t.assert(content.trim().startsWith('<svg') || content.includes('<svg'), 'saved file is SVG markup');
        t.assert(content.includes(custom), `saved SVG contains custom label ${custom}`);
        t.assert(content.includes('<rect'), 'saved SVG contains barcode bars (rects)');
        t.assert(content.length > 200, `saved SVG non-trivial length (${content.length})`);
      }
    } catch (e) {
      t.note(`fs check failed: ${e.message}`);
      t.assert(false, `could read saved download: ${e.message}`);
    }
  }
}
