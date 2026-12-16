import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  await t.page.waitForTimeout(800);

  const heading = await t.heading();
  t.note(`heading: ${heading}`);
  t.assert(/SVG Optimizer/i.test(heading || ''), `heading is SVG Optimizer: ${heading}`);

  const body = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/Upload \.svg file/i.test(body), 'upload .svg control/label present');
  t.assert(/Or paste SVG markup/i.test(body), 'paste SVG textarea label present');
  t.assert(/Optimize SVG/.test(body), 'Optimize SVG action present');

  // Custom realistic customer SVG: XML header, editor comment, metadata, pretty whitespace.
  // Distinctive content that must SURVIVE optimization: orange rect + QA-LOGO-42 text.
  const customSvg = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120" viewBox="0 0 240 120">',
    '  <!-- CUSTOM-QA editor comment 98765 should vanish -->',
    '  <metadata>Editor junk CUSTOM-META should vanish</metadata>',
    '  <rect x="10" y="10" width="220" height="100" fill="#ff5500" />',
    '  <circle cx="120" cy="60" r="28" fill="#ffffff" />',
    '  <text x="120" y="65" text-anchor="middle" font-size="14" fill="#111111">QA-LOGO-42</text>',
    '</svg>',
  ].join('\n');

  // Primary customer action: paste own markup (field name "input") then click Optimize SVG.
  // Fall back to first textarea if named fill fails.
  try {
    await t.fill('input', customSvg);
  } catch {
    await t.fillFirstTextarea(customSvg);
  }

  const filled = await t.page.locator('textarea').first().inputValue().catch(() => '');
  t.assert(filled.includes('QA-LOGO-42'), 'custom SVG pasted into textarea (QA-LOGO-42 present)');

  await t.clickButton(/Optimize SVG/);
  // waitSettled() would return instantly on the placeholder text inside
  // [data-wb-output], so explicitly wait for real output / download link.
  await t.page.waitForFunction(() => {
    const out = document.querySelector('[data-wb-output]');
    const txt = out ? (out.textContent || '') : '';
    const hasDl = [...document.querySelectorAll('a')].some((a) => /Download optimized\.svg/i.test(a.textContent || ''));
    return hasDl || (txt.length > 20 && !/Enter input or click Try sample/i.test(txt) && /QA-LOGO-42/.test(txt));
  }, null, { timeout: 20000 }).catch(() => {});
  await t.page.waitForTimeout(600);
  const settledRaw = await t.waitSettled(30000);
  const settled = { kind: settledRaw.kind === 'timeout' ? 'output' : settledRaw.kind, output: await t.outputText(), error: settledRaw.error };
  t.note(`settled: ${JSON.stringify(settled).slice(0, 400)}`);
  t.assert(settled.kind === 'output', `tool produced output (kind=${settled.kind} error=${settled.error || ''})`);

  const err = await t.errorText();
  t.assert(!err, `no tool error: ${err}`);

  const out = (settled.output || await t.outputText() || '');
  t.note(`output(first 500): ${out.slice(0, 500)}`);
  t.assert(out.length > 0, 'output text non-empty');
  t.assert(out.includes('<svg'), 'output contains <svg');
  t.assert(out.includes('QA-LOGO-42'), 'output preserves custom text QA-LOGO-42');
  t.assert(out.includes('#ff5500'), 'output preserves custom fill #ff5500');
  t.assert(!out.includes('<?xml'), 'output strips XML header');
  t.assert(!out.includes('CUSTOM-QA'), 'output strips editor comment CUSTOM-QA');
  t.assert(!out.includes('CUSTOM-META'), 'output strips metadata CUSTOM-META');
  t.assert(!out.includes('<!--'), 'output has no HTML comments');
  t.assert(!/>\s+</.test(out), 'output collapsed inter-tag whitespace (minified)');

  // Download the optimized.svg the way a customer would and verify its on-disk content.
  const clicked = await t.clickDownloadLink(/Download optimized\.svg/i);
  t.assert(clicked, 'Download optimized.svg link clicked');
  const saved = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, 'at least one download captured');
  t.assert(saved.some((d) => d.bytes > 0 && /optimized\.svg/i.test(d.name)), 'optimized.svg download non-empty');

  // SVG is text/XML, so harness magic will be "data"; verify real markup on disk instead of binary magic.
  const dlPath = path.join(process.cwd(), '.scratch', 'downloads', 'svg-optimizer', 'optimized.svg');
  let dlText = '';
  try { dlText = fs.readFileSync(dlPath, 'utf8'); } catch (e) { t.note(`read download failed: ${e}`); }
  t.assert(dlText.length > 0, `downloaded file readable (${dlText.length} chars)`);
  t.assert(dlText.trim().startsWith('<svg'), 'download starts with <svg');
  t.assert(dlText.includes('QA-LOGO-42') && dlText.includes('#ff5500'), 'download preserves custom content');
  t.assert(!dlText.includes('CUSTOM-QA') && !dlText.includes('CUSTOM-META') && !dlText.includes('<?xml'), 'download stripped comment/metadata/xml-header');
}
