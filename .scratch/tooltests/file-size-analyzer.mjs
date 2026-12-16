import fs from 'node:fs';
import path from 'node:path';

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default async function run(t) {
  // --- Create OWN realistic custom fixtures with exact known sizes ---
  const fixDir = t.fixtures;
  const bigName = 'qa-big-backup.txt';
  const csvName = 'qa-small-summary.csv';
  const jpgName = 'qa-medium-photo.jpg';

  const bigContent = ('Customer backup export for the quarterly file-size audit. '
    .repeat(300)).slice(0, 8192);
  fs.writeFileSync(path.join(fixDir, bigName), bigContent);

  const csvContent = ('region,orders,revenue\nNorth,42,9182\nSouth,37,7741\nEast,51,12030\n')
    .repeat(4).slice(0, 256);
  // pad/slice to exactly 256 ascii bytes
  fs.writeFileSync(path.join(fixDir, csvName), csvContent.padEnd(256, 'x').slice(0, 256));

  // realistic small photo: copy the photo fixture bytes under a custom name
  const photoSrc = fs.readFileSync(path.join(fixDir, 'photo.jpg'));
  fs.writeFileSync(path.join(fixDir, jpgName), photoSrc);

  const sizes = {
    [bigName]: fs.statSync(path.join(fixDir, bigName)).size,
    [csvName]: fs.statSync(path.join(fixDir, csvName)).size,
    [jpgName]: fs.statSync(path.join(fixDir, jpgName)).size,
  };
  const total = Object.values(sizes).reduce((a, b) => a + b, 0);
  const sortedNames = Object.entries(sizes).sort((a, b) => b[1] - a[1]).map(([n]) => n);
  const largest = sortedNames[0];
  const expectedMetaTotal = formatBytes(total);
  const expectedLargestSize = formatBytes(sizes[largest]);
  const shareOf = (n) => `${((sizes[n] / total) * 100).toFixed(1)}%`;
  t.note(`custom sizes=${JSON.stringify(sizes)} total=${total} (${expectedMetaTotal}) largest=${largest} (${expectedLargestSize}) shares=${sortedNames.map((n) => `${n}:${shareOf(n)}`).join(',')}`);

  t.assert(sizes[bigName] === 8192, `custom big file is 8192 bytes (got ${sizes[bigName]})`);
  t.assert(sizes[csvName] === 256, `custom csv file is 256 bytes (got ${sizes[csvName]})`);
  t.assert(sizes[jpgName] > 0, `custom jpg photo non-empty (${sizes[jpgName]} bytes)`);

  // (1) Load page, verify heading + controls
  await t.goto();
  const heading = (await t.heading()) || '';
  t.note(`heading=${heading.trim()}`);
  t.assert(/file size analyzer/i.test(heading), `heading is File Size Analyzer (got "${heading.trim()}")`);

  const fileInputCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileInputCount > 0, `file upload control present (count=${fileInputCount})`);
  const isMultiple = await t.page.locator('input[type="file"]').first().evaluate((el) => !!el.multiple).catch(() => false);
  t.note(`file input multiple=${isMultiple}`);
  t.assert(isMultiple, 'file input accepts multiple files');

  const buttonTexts = await t.page.evaluate(() =>
    [...document.querySelectorAll('button')].map((b) => (b.textContent || '').trim()).filter(Boolean));
  t.note(`buttons=${JSON.stringify(buttonTexts)}`);
  t.assert(buttonTexts.some((b) => /file size|analy[sz]e|run|start|check/i.test(b)), 'primary action button present');

  // (2)+(3) Upload OUR custom files (not just Try sample) and run the tool
  await t.uploadFirst([bigName, csvName, jpgName]);
  await t.page.waitForTimeout(600);

  // Click the primary action button the way a customer would.
  let clicked = false;
  const candidates = [/file size analyzer/i, /analy[sz]e/i, /run/i, /check/i, /start/i];
  for (const re of candidates) {
    const btn = t.page.getByRole('button', { name: re }).first();
    const count = await btn.count().catch(() => 0);
    if (count > 0) {
      const label = ((await btn.textContent().catch(() => '')) || '').trim();
      // Avoid clicking a Try-sample / example button if such exists separately
      if (/try sample|sample/i.test(label)) continue;
      await btn.click();
      clicked = true;
      t.note(`clicked primary button: "${label}"`);
      break;
    }
  }
  if (!clicked) {
    // Fallback: use harness helper with the registry action label
    try { await t.clickButton('File Size Analyzer'); clicked = true; t.note('clicked via clickButton(File Size Analyzer)'); } catch (e) { t.note(`clickButton failed: ${e.message}`); }
  }
  t.assert(clicked, 'clicked the primary action button after uploading custom files');

  // (4) Poll until output reflects OUR custom input (avoid placeholder false-positive)
  let output = '';
  let err = '';
  for (let i = 0; i < 60; i++) {
    output = await t.outputText();
    err = await t.errorText();
    if (err) break;
    if (output && output.includes(bigName)) break;
    if (output && output.includes('qa-') && output.includes(expectedMetaTotal)) break;
    await t.page.waitForTimeout(500);
  }
  // Some workbenches render rows outside [data-wb-output] and the meta
  // summary (file count / total) in a status area outside the output table.
  // Capture full page text for the meta assertions.
  let bodyText = await t.page.evaluate(() => document.body.innerText || '').catch(() => '');
  const combined = `${output}\n${bodyText}`;
  t.note(`body contains meta count=${combined.includes('3 file(s)')} total=${combined.includes(expectedMetaTotal)}`);
  // Find a snippet around the total in body text for evidence
  const totalIdx = bodyText.indexOf(expectedMetaTotal);
  if (totalIdx >= 0) t.note(`meta snippet=${bodyText.slice(Math.max(0, totalIdx - 120), totalIdx + 120).replace(/\s+/g, ' ')}`);
  t.note(`output(first 800)=${(output || '').slice(0, 800)}`);
  t.note(`error=${err || '(none)'}`);

  t.assert(!err, `no tool error after run (error="${err}")`);
  t.assert(!!output && output.length > 0, 'tool produced output text after run');

  // Semantic assertions on correctly computed values from OUR files
  t.assert(output.includes(bigName), `output lists custom largest file ${bigName}`);
  t.assert(output.includes(jpgName), `output lists custom file ${jpgName}`);
  t.assert(output.includes(csvName), `output lists custom file ${csvName}`);
  t.assert(combined.includes('3 file(s)'), 'page meta reports 3 file(s)');
  t.assert(combined.includes(expectedMetaTotal), `page meta total is ${expectedMetaTotal} (from ${total} bytes across custom files)`);
  t.assert(output.includes(expectedLargestSize), `output shows largest file size ${expectedLargestSize}`);
  t.assert(output.includes(largest), `output names largest file ${largest}`);
  for (const n of sortedNames) {
    t.assert(output.includes(shareOf(n)), `output shows correct share ${shareOf(n)} for ${n}`);
    t.assert(output.includes(formatBytes(sizes[n])), `output shows correct formatted size ${formatBytes(sizes[n])} for ${n}`);
  }
  // Extension breakdown rows
  t.assert(output.includes('*.txt'), 'output has *.txt extension breakdown row');
  t.assert(output.includes('*.csv'), 'output has *.csv extension breakdown row');
  t.assert(output.includes('*.jpg'), 'output has *.jpg extension breakdown row');
  // Largest-first ordering among the per-file rows
  const idxBig = output.indexOf(bigName);
  const idxJpg = output.indexOf(jpgName);
  const idxCsv = output.indexOf(csvName);
  t.assert(idxBig >= 0 && idxJpg > idxBig && idxCsv > idxJpg,
    `per-file rows sorted largest-first (big@${idxBig} < jpg@${idxJpg} < csv@${idxCsv})`);
}
