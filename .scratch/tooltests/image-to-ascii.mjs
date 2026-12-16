export default async function run(t) {
  await t.goto();

  const heading = await t.heading();
  t.note(`heading: ${heading}`);
  t.assert(/image to ascii/i.test(heading || ''), `heading is Image to ASCII Art: ${heading}`);

  // Controls: file input, width field (default 72), primary action, Try sample
  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount >= 1, `file input present (count=${fileCount})`);

  const widthLoc = t.page.locator('input[name="width"]');
  t.assert(await widthLoc.count() >= 1, 'width input[name=width] present');
  const defaultWidth = await widthLoc.first().inputValue().catch(() => '');
  t.note(`default width value: ${defaultWidth}`);
  t.assert(defaultWidth === '72', `default character width is 72 (got ${defaultWidth})`);

  const convertBtn = t.page.getByRole('button', { name: /Convert to ASCII/i });
  t.assert(await convertBtn.count() >= 1, 'Convert to ASCII button present');

  const sampleBtn = t.page.getByRole('button', { name: 'Try sample' });
  t.assert(await sampleBtn.count() >= 1, 'Try sample button present');

  const chooseLabel = await t.page.locator('label[for]').allTextContents().catch(() => []);
  t.assert(chooseLabel.some((s) => /choose image/i.test(s)), `Choose image label present: ${chooseLabel.join(' | ')}`);
  t.assert(chooseLabel.some((s) => /character width/i.test(s)), 'Character width label present');

  // Custom realistic use case (NOT just Try sample):
  // photo.jpg is 320x200, solid blue #2251ff background with white "Photo Sample" text.
  // Set a custom width of 48 columns (instead of default 72), then upload it.
  await t.fill('width', '48');
  const widthAfterFill = await widthLoc.first().inputValue().catch(() => '');
  t.assert(widthAfterFill === '48', `custom width set to 48 (got ${widthAfterFill})`);

  await t.uploadFirst(['photo.jpg']);
  await t.page.waitForTimeout(500);
  const fileLabel = await t.page.locator('[data-wb-file-label]').textContent().catch(() => '');
  t.note(`file label after upload: ${fileLabel}`);
  t.assert(/photo\.jpg/.test(fileLabel || ''), `file label shows photo.jpg: ${fileLabel}`);

  // Run the way a customer would: click primary action
  await t.clickButton(/Convert to ASCII/i);

  // Wait specifically for rendered output (meta + <pre>), not the placeholder text
  await t.page.waitForFunction(
    () => {
      const meta = document.querySelector('[data-wb-meta]');
      const pre = document.querySelector('[data-wb-output] pre');
      return meta && !meta.hidden && (meta.textContent || '').trim().length > 0 && pre && (pre.textContent || '').trim().length > 0;
    },
    null,
    { timeout: 30000 }
  ).catch(() => {});
  await t.page.waitForTimeout(800);

  const err = await t.errorText().catch(() => '');
  t.note(`errorText: ${err}`);
  t.assert(!err, `no tool error shown${err ? `: ${err}` : ''}`);

  const meta = await t.page.locator('[data-wb-meta]').textContent().catch(() => '');
  t.note(`meta: ${meta}`);
  // 320x200 at 48 cols: rows = round(200/320 * 48 * 0.5) = 15
  t.assert(/48\s*×\s*15/.test(meta || ''), `meta reports 48 × 15 grid (got ${meta})`);

  const rawText = await t.page.locator('[data-wb-output] pre').textContent().catch(() => '');
  const output = rawText || '';
  t.note(`pre length=${output.length} firstLine=${JSON.stringify((output.split('\n')[0] || ''))}`);

  t.assert(output.trim().length > 0, 'ASCII output <pre> is non-empty');

  const lines = output.split('\n');
  t.note(`lines=${lines.length} lineLengths=${lines.map((l) => l.length).join(',')}`);
  t.assert(lines.length === 15, `output has 15 rows for 48-col photo.jpg (got ${lines.length})`);
  t.assert(lines.every((l) => l.length === 48), 'every ASCII line is exactly 48 characters wide');

  // Semantic check 1: only ramp characters "@%#*+=-:. " + newline
  const ramp = new Set([...'@%#*+=-:. ']);
  const allChars = [...output.replace(/\n/g, '')];
  t.assert(allChars.length === 48 * 15 && allChars.every((c) => ramp.has(c)), `all ${allChars.length} cells are ASCII ramp characters`);

  // Semantic check 2: solid blue (#2251ff, lum~0.34 -> ramp index 3 '*') dominates.
  // White lettering, downscaled into 48x15 cells, blends with blue to brighter
  // (higher-index, lighter) ramp chars . : - = + rather than pure spaces.
  const counts = {};
  for (const c of allChars) counts[c] = (counts[c] || 0) + 1;
  t.note(`char counts: ${JSON.stringify(counts)}`);
  t.assert(counts['*'] > 200, `blue background dominates as '*' (count=${counts['*'] || 0})`);
  const lightCount = ['.', ':', '-', '=', '+'].reduce((s, c) => s + (counts[c] || 0), 0);
  t.assert(lightCount >= 20, `white/blended lettering appears as light ramp chars (count=${lightCount})`);
  t.assert((counts['.'] || 0) > 0, `brightest blended cells reach '.' (count=${counts['.'] || 0})`);
  t.assert(Object.keys(counts).filter((c) => counts[c] > 5).length >= 2, `output is not uniform: distinct frequent chars=${Object.keys(counts).filter((c) => counts[c] > 5).join(',')}`);

  // Semantic check 3: first (background-only) row should be almost entirely '*'
  const firstLine = lines[0] || '';
  const firstStars = [...firstLine].filter((c) => c === '*').length;
  t.note(`first line stars=${firstStars}/48 line=${JSON.stringify(firstLine)}`);
  t.assert(firstStars >= 40, `top background row is mostly '*' (>=40/48, got ${firstStars})`);

  const copyBtn = t.page.getByRole('button', { name: /Copy output/i });
  t.assert(await copyBtn.count() >= 1, 'Copy output button appears with text result');

  const settled = await t.waitSettled(5000).catch(() => ({ kind: 'unknown' }));
  t.note(`waitSettled kind: ${settled.kind}`);
}
