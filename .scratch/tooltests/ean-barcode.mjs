import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();

  const heading = await t.heading();
  t.note(`heading: ${heading}`);
  t.assert(!!heading && /EAN-13/i.test(heading), `heading mentions EAN-13: ${heading}`);

  const inputCount = await t.page.locator('input[type="text"], input:not([type])').count();
  t.assert(inputCount > 0, `text input present (count=${inputCount})`);

  // Primary action button from registry: "Generate EAN-13"
  let buttonCount = await t.page.getByRole('button', { name: /Generate EAN-13/i }).count();
  if (buttonCount === 0) {
    buttonCount = await t.page.getByRole('button', { name: /Generate/i }).count();
  }
  t.assert(buttonCount > 0, `Generate button present (count=${buttonCount})`);

  // Realistic custom input: a standard test EAN-12 base 590123412345
  // Independently compute the EAN-13 check digit using the same rule the tool documents:
  // odd positions (1-indexed from left, i.e. i even) x1, even positions x3.
  const base12 = '590123412345';
  let sum = 0;
  for (let i = 0; i < 12; i++) sum += Number(base12[i]) * (i % 2 === 0 ? 1 : 3);
  const check = (10 - (sum % 10)) % 10;
  const expected13 = `${base12}${check}`;
  t.note(`custom base=${base12} expected full=${expected13} (computed check=${check})`);
  t.assert(expected13 === '5901234123457', `independent check-digit computation yields 5901234123457 (got ${expected13})`);

  // Fill by field name first (harness preferred), fall back to first text input
  let filled = false;
  try {
    await t.fill('input', base12);
    filled = true;
  } catch (e) {
    t.note(`fill('input') failed: ${e.message}; trying fillFirstInput`);
  }
  if (!filled) {
    await t.fillFirstInput(base12);
    filled = true;
  }
  const inputVal = await t.page.locator('input').first().inputValue().catch(() => '');
  t.assert(inputVal.includes(base12), `input holds custom value ${base12} (got "${inputVal}")`);

  // Run the tool like a customer
  try {
    await t.clickButton(/Generate EAN-13/i);
  } catch {
    await t.clickButton(/Generate/i);
  }

  // Poll until output reflects OUR custom input (default 4006381333931 may be pre-shown)
  let out = '';
  for (let i = 0; i < 24; i++) {
    out = await t.outputText();
    // Also consider full page output region text
    if (out && out.includes(expected13)) break;
    const regionText = await t.page.locator('[data-wb-output]').first().textContent().catch(() => '');
    if (regionText && regionText.includes(expected13)) { out = regionText; break; }
    await t.page.waitForTimeout(500);
  }
  t.note(`output after generate (first 300 chars): ${(out || '').slice(0, 300)}`);
  t.assert(out.includes(expected13), `output contains custom EAN-13 ${expected13}`);
  t.assert(!out.includes('4006381333931') || out.includes(expected13), 'output reflects custom input, not only default sample');

  const err = await t.errorText().catch(() => '');
  t.assert(!err, `no tool error after generate (error="${err}")`);

  // Download link should be named for our custom code
  let linkVisible = false;
  for (let i = 0; i < 12; i++) {
    const c = await t.page.getByRole('link', { name: new RegExp(expected13) }).count().catch(() => 0);
    const c2 = await t.page.getByRole('link', { name: /Download.*svg/i }).count().catch(() => 0);
    if (c > 0 || c2 > 0) { linkVisible = true; break; }
    await t.page.waitForTimeout(500);
  }
  t.assert(linkVisible, `download link for ${expected13}.svg appears`);

  const clicked = await t.clickDownloadLink(new RegExp(expected13)).catch(() => false)
    || await t.clickDownloadLink(/Download/i).catch(() => false);
  t.assert(clicked, 'clicked download link');

  const saved = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, `download captured (saved=${JSON.stringify(saved)})`);
  t.assert(saved.some((d) => d.bytes > 0), 'download non-empty');
  t.assert(saved.some((d) => d.name.includes(expected13)), `download filename contains ${expected13} (names=${saved.map((d) => d.name).join(',')})`);

  // Semantic verification of the downloaded SVG content
  let svgContent = '';
  for (const d of saved) {
    const p = path.join(process.cwd(), '.scratch', 'downloads', t.slug, d.name);
    try {
      if (fs.existsSync(p)) svgContent += fs.readFileSync(p, 'utf8') + '\n';
    } catch {}
  }
  t.note(`downloaded svg head: ${svgContent.slice(0, 200)}`);
  t.assert(svgContent.includes('<svg'), 'download is an SVG document');
  t.assert(svgContent.includes(expected13), `downloaded SVG label contains ${expected13}`);
  t.assert(svgContent.includes('<rect'), 'downloaded SVG contains barcode bars (rect elements)');
}
