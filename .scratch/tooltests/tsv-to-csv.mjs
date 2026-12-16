import fs from 'node:fs';

export default async function run(t) {
  await t.goto();

  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(/TSV to CSV/i.test(h), `heading mentions TSV to CSV: ${h}`);

  const textareaCount = await t.page.locator('textarea').count();
  t.assert(textareaCount > 0, `has textarea input (count=${textareaCount})`);

  const convertCount = await t.page.getByRole('button', { name: /Convert to CSV/i }).count();
  t.assert(convertCount > 0, `has Convert to CSV button (count=${convertCount})`);

  // Realistic custom TSV, distinct from the built-in sample ("tool\tcategory...").
  // Includes a field containing a comma that must be quoted in CSV output,
  // and a unique token to prove the output reflects THIS input (not placeholder/sample).
  const tsv = [
    'employee\tdepartment\tlocation\tnote',
    'Maya Chen\tEngineering\tBerlin\tBonus, Q4 payout Pinnacle-8421',
    'Jonas Berg\tSales\tOslo\tTravel review complete',
    'Priya Nair\tSupport\tBangalore\tFollow-up on 2026-01-15',
  ].join('\n');

  // Fill by field name first (registry field id is "input"), fall back to first textarea.
  try {
    await t.fill('input', tsv);
  } catch (e) {
    t.note(`fill(input) failed, falling back: ${e.message}`);
    await t.fillFirstTextarea(tsv);
  }

  const filled = await t.page.locator('textarea').first().inputValue().catch(() => '');
  t.assert(filled.includes('Pinnacle-8421'), 'custom TSV was entered into textarea');
  t.assert(filled.includes('\t'), 'custom input contains tab delimiters');

  await t.clickButton(/Convert to CSV/i);

  // Poll until output reflects OUR custom input (avoid placeholder/sample false positives).
  let output = '';
  for (let i = 0; i < 40; i++) {
    output = await t.outputText();
    if (output && output.includes('Pinnacle-8421')) break;
    // Also check any visible text region that might hold the result table/output
    if (output && output.includes('Converted 4 row')) break;
    await t.page.waitForTimeout(500);
  }
  t.note(`output(first 500): ${(output || '').slice(0, 500)}`);

  const err = await t.errorText();
  t.assert(!err, `no tool error shown${err ? `: ${err}` : ''}`);

  // If outputText is empty, fall back to full page text (workbench may render rows).
  let haystack = output;
  if (!haystack.includes('Pinnacle-8421')) {
    haystack = await t.page.evaluate(() => document.body.innerText || '').catch(() => '');
    t.note(`fallback body text excerpt: ${haystack.slice(0, 800)}`);
  }

  t.assert(haystack.includes('employee,department,location,note'), 'header row converted tabs->commas');
  t.assert(haystack.includes('Maya Chen,Engineering,Berlin'), 'Maya row converted with commas');
  t.assert(haystack.includes('"Bonus, Q4 payout Pinnacle-8421"'), 'comma-containing field is quoted in CSV output');
  t.assert(haystack.includes('Jonas Berg,Sales,Oslo,Travel review complete'), 'second row converted correctly');
  t.assert(haystack.includes('Priya Nair,Support,Bangalore,Follow-up on 2026-01-15'), 'third row converted correctly');

  // Header line should not still be tab-separated in the output region.
  if (output) {
    const firstLine = output.split('\n')[0] || '';
    t.assert(!firstLine.includes('\t'), `output first line has no tabs: ${JSON.stringify(firstLine)}`);
  }

  // Try download if the workbench offers one; verify contents if captured.
  const clicked = await t.clickDownloadLink().catch(() => false);
  t.note(`download link clicked: ${clicked}`);
  const saved = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(saved)}`);
  if (saved.length > 0) {
    t.assert(saved.every((d) => d.bytes > 0), 'download(s) non-empty');
    // Verify first download content semantically if readable.
    try {
      const first = saved.find((d) => d.bytes > 0);
      if (first) {
        const p = `/Users/sai/Documents/Scribbleminds/.scratch/downloads/tsv-to-csv/${first.name}`;
        const content = fs.readFileSync(p, 'utf8');
        t.note(`download content(first 500): ${content.slice(0, 500)}`);
        t.assert(content.includes('employee,department,location,note'), 'downloaded CSV has converted header');
        t.assert(content.includes('Pinnacle-8421'), 'downloaded CSV contains custom row data');
      }
    } catch (e) {
      t.note(`download content check skipped: ${e.message}`);
    }
  } else {
    t.note('no download captured (copy/output-text workflow)');
  }

  await t.screenshot().catch(() => {});
}
