import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();

  const heading = (await t.heading()) || '';
  t.note(`heading: ${heading.trim()}`);
  t.assert(/pdf size analyzer/i.test(heading), `heading is PDF Size Analyzer (got: "${heading.trim()}")`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, `file upload control present (count=${fileCount})`);

  const btnCount = await t.page.getByRole('button', { name: /pdf size analyzer/i }).count();
  t.assert(btnCount > 0, `primary action button present (count=${btnCount})`);

  // Custom (non-sample) input: sample2.pdf is a distinct 1-page, 594-byte PDF,
  // unlike the Try-sample 2-page document. Compute expected size dynamically.
  const fixturePath = path.join(t.fixtures, 'sample2.pdf');
  const expectedBytes = fs.statSync(fixturePath).size;
  const expectedKB = (expectedBytes / 1024).toFixed(1);
  const expectedTotal = `${expectedBytes.toLocaleString('en-US')} bytes`;
  t.note(`custom fixture sample2.pdf bytes=${expectedBytes} kb=${expectedKB} total="${expectedTotal}"`);

  await t.uploadFirst(['sample2.pdf']);
  await t.page.waitForTimeout(800);

  // Run the way a customer would: click the primary action button after uploading.
  try {
    await t.clickButton(/pdf size analyzer/i);
    t.note('clicked primary PDF Size Analyzer button');
  } catch (e) {
    t.note(`primary button click failed (may auto-run on upload): ${String(e).slice(0, 200)}`);
  }

  // Poll until output reflects OUR custom input (594 bytes / 1 page), not any placeholder/default.
  async function allText() {
    const out = await t.outputText().catch(() => '');
    const body = await t.page.evaluate(() => document.body?.innerText || '').catch(() => '');
    return { out, body, combined: `${out}\n${body}` };
  }

  let combined = '';
  let outOnly = '';
  let err = '';
  const deadline = Date.now() + 45000;
  while (Date.now() < deadline) {
    const snap = await allText();
    combined = snap.combined;
    outOnly = snap.out;
    err = await t.errorText().catch(() => '');
    if (err) break;
    if (combined.includes(expectedTotal) && /Total size/i.test(combined)) break;
    // also accept locale-formatted without comma if needed, but 594 has no comma distinction
    if (combined.includes(`${expectedBytes} bytes`) && /Total size/i.test(combined)) break;
    await t.page.waitForTimeout(500);
  }

  t.note(`outputText[:600]=${outOnly.slice(0, 600)}`);
  t.note(`error=${err || '(none)'}`);

  t.assert(!err, `no tool error shown${err ? `: ${err}` : ''}`);
  t.assert(combined.length > 0, 'page produced output text after analyzing custom PDF');
  t.assert(/Total size/i.test(combined), 'output contains "Total size" row for custom file');
  t.assert(combined.includes(expectedTotal) || combined.includes(`${expectedBytes} bytes`),
    `output total size matches custom fixture (${expectedTotal})`);
  t.assert(combined.includes(`${expectedKB} KB across 1 page`) || /Pages\s*1\b/.test(combined) || combined.includes('across 1 page'),
    `output reports 1 page for sample2.pdf (expected ~${expectedKB} KB across 1 page)`);
  t.assert(/Distinct fonts/i.test(combined), 'output contains "Distinct fonts" row');
  t.assert(/Content streams/i.test(combined), 'output contains "Content streams" row');
  t.assert(/Embedded image/i.test(combined), 'output contains "Embedded image XObjects" row');
  t.assert(/Average per page/i.test(combined), 'output contains "Average per page" row');
  t.assert(/No large images detected/i.test(combined) || /Tip/i.test(combined),
    'output contains tip row (no large images for this text-only PDF)');

  // This analyzer is a report tool; a download is not required. Only check if one appeared.
  const dls = await t.saveDownloads().catch(() => []);
  if (dls && dls.length) {
    t.note(`downloads captured: ${JSON.stringify(dls)}`);
    t.assert(dls.every((d) => d.bytes > 0), 'any captured download is non-empty');
  } else {
    t.note('no download expected for analyzer report; verified via output text');
  }
}
