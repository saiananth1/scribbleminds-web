export default async function run(t) {
  await t.goto();

  const heading = ((await t.heading()) || '').trim();
  t.assert(/8px Grid Calculator/i.test(heading), `heading is 8px Grid Calculator: "${heading}"`);

  const bodyBefore = await t.page.evaluate(() => document.body.innerText || '').catch(() => '');
  t.assert(/Container/i.test(bodyBefore), 'Container label/control present on page');
  t.assert(/Columns/i.test(bodyBefore), 'Columns label/control present on page');
  t.assert(/Gap/i.test(bodyBefore), 'Gap label/control present on page');

  // Controls exist by field name (harness fill uses name attr)
  for (const name of ['container', 'columns', 'gap']) {
    const count = await t.page.locator(`input[name="${name}"], textarea[name="${name}"], select[name="${name}"]`).count().catch(() => 0);
    t.assert(count > 0, `${name} field present (count=${count})`);
  }

  const btnCount = await t.page.getByRole('button', { name: /8px Grid Calculator/i }).count().catch(() => 0);
  t.assert(btnCount > 0, `primary "8px Grid Calculator" button present (count=${btnCount})`);
  t.note(`body before: ${bodyBefore.slice(0, 800)}`);

  // PRIMARY real use case with OWN realistic input (not defaults 1200/12/24):
  // A 960px content container, 4 columns, 16px gap — typical tablet/article layout.
  // Expected math: colW = (960 - 16*(4-1)) / 4 = (960-48)/4 = 228.00px
  // Default would be (1200-24*11)/12 = 78.00px, repeat(12, 1fr).
  const expected = { container: '960', columns: '4', gap: '16' };
  const expectedColW = '228.00';

  for (const [name, value] of Object.entries(expected)) {
    await t.fill(name, value);
    t.note(`filled ${name}=${value}`);
  }

  // Verify read-back holds our custom values before running
  for (const [name, value] of Object.entries(expected)) {
    const actual = await t.page.evaluate((n) => {
      const el = document.querySelector(`input[name="${n}"], textarea[name="${n}"], select[name="${n}"]`);
      return el ? String(el.value) : null;
    }, name).catch(() => null);
    t.assert(actual === value, `field ${name} read-back is ${value} (got ${actual})`);
  }

  // Run the way a customer would: click primary action button
  try {
    await t.clickButton(/8px Grid Calculator/i);
    t.note('clicked primary 8px Grid Calculator button');
  } catch (e) {
    t.note(`clickButton failed, trying fallback: ${String(e).slice(0, 200)}`);
    await t.page.locator('[data-wb-run], button[type="submit"]').first().click();
  }

  // Poll until output reflects OUR custom input (avoid false-positive on default/placeholder output)
  let polledOut = '';
  try {
    await t.page.waitForFunction(
      (exp) => {
        const out = document.querySelector('[data-wb-output]');
        const txt = out ? (out.textContent || '') : '';
        const body = document.body ? (document.body.innerText || '') : '';
        return txt.includes(exp) || body.includes(exp);
      },
      expectedColW,
      { timeout: 15000 },
    );
    t.note('waitForFunction saw 228.00 in output/body');
  } catch (e) {
    t.note(`waitForFunction for ${expectedColW} timed out: ${String(e).slice(0, 300)}`);
  }

  // Also waitSettled, but don't trust it alone if it returned early on defaults
  const settled = await t.waitSettled(8000).catch(() => ({ kind: 'unknown', output: '' }));
  t.note(`waitSettled kind=${settled.kind} error=${settled.error || ''} out=${(settled.output || '').slice(0, 500)}`);

  // If still not reflecting custom input, poll a bit more
  for (let i = 0; i < 10; i++) {
    polledOut = await t.outputText().catch(() => '');
    const bodyNow = await t.page.evaluate(() => document.body.innerText || '').catch(() => '');
    if ((polledOut + '\n' + bodyNow).includes(expectedColW)) break;
    await t.page.waitForTimeout(600);
    // re-click once if live update didn't run
    if (i === 3) {
      try { await t.clickButton(/8px Grid Calculator/i); t.note('re-clicked primary button during poll'); } catch {}
    }
  }

  const output = await t.outputText().catch(() => '');
  const body = await t.page.evaluate(() => document.body.innerText || '').catch(() => '');
  const combined = `${output}\n---BODY---\n${body}`;
  t.note(`outputText: ${output.slice(0, 800)}`);
  t.note(`body snippet: ${body.slice(0, 1500)}`);

  const err = await t.errorText().catch(() => '');
  t.assert(!err, `no tool error shown${err ? `: ${err}` : ''}`);

  // Semantic assertions: correctly transformed expected values for 960/4/16
  t.assert(output.includes('repeat(4, 1fr)') || combined.includes('repeat(4, 1fr)'), 'output contains repeat(4, 1fr) for 4 columns');
  t.assert(output.includes('gap: 16px') || combined.includes('gap: 16px'), 'output contains gap: 16px');
  t.assert(output.includes('max-width: 960px') || combined.includes('max-width: 960px'), 'output contains max-width: 960px container');
  t.assert(combined.includes(expectedColW), `output contains column width ${expectedColW}px`);
  t.assert(combined.includes('228.00px'), 'output contains "228.00px" with unit');
  t.assert(combined.includes('960px'), 'output/body contains 960px container metric');
  // Ensure default output did NOT just pass through: default CSS would be repeat(12...) / 78.00 in the CSS comment.
  // The generated CSS snippet specifically should not be the default one.
  t.assert(!output.includes('repeat(12, 1fr)'), 'generated CSS is not the default repeat(12, 1fr) (custom columns took effect)');
  t.assert(!/column width at 1200px:\s*78\.00px/.test(output), 'generated CSS comment is not default 1200px/78.00px');

  // Download check if present (text/CSS tools may offer Copy/Download)
  const clickedDownload = await t.clickDownloadLink().catch(() => false);
  if (clickedDownload) {
    const downloads = await t.saveDownloads();
    t.note(`downloads: ${JSON.stringify(downloads)}`);
    t.assert(downloads.length > 0 && downloads.every((d) => d.bytes > 0), 'download captured and non-empty');
  } else {
    t.note('no download link present (expected for CSS text output; verified via output text)');
  }
}
