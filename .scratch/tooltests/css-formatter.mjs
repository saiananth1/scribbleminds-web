export default async function run(t) {
  await t.goto();

  const heading = await t.heading();
  t.note(`heading: ${heading}`);
  t.assert(/CSS Formatter/i.test(heading || ''), `heading is CSS Formatter: ${heading}`);

  // Controls present: input textarea + primary action button
  const textareaCount = await t.page.locator('textarea').count();
  t.assert(textareaCount >= 1, `at least one textarea present (count=${textareaCount})`);

  // Primary button exists (registry action label "CSS Formatter")
  const btnCount = await t.page.getByRole('button', { name: /CSS Formatter/i }).count();
  t.assert(btnCount >= 1, `primary CSS Formatter button present (count=${btnCount})`);

  const bodyText = await t.page.evaluate(() => document.body.innerText || '');
  t.assert(/Enter input or click Try sample/i.test(bodyText) || /Input text/i.test(bodyText), 'workspace prompts for input text');

  // OWN realistic custom input: messy one-line CSS with distinctive values unlikely in sample/default
  // (colon-space forms present in input are preserved/normalized by the formatter's whitespace collapse)
  const customCss = '.hero{ background: #0f766e; color: #ffffff; margin: 0   auto; padding: 12px 24px } @media (max-width: 640px) { .hero{ font-size: 20px } }';
  await t.fillFirstTextarea(customCss);

  const filled = await t.page.locator('textarea').first().inputValue().catch(() => '');
  t.assert(filled.includes('#0f766e') && filled.includes('12px 24px'), `first textarea filled with custom CSS (len=${filled.length})`);
  t.note(`filled: ${filled.slice(0, 120)}`);

  // Run the tool the way a customer would
  await t.clickButton(/CSS Formatter/i);

  // Poll until output reflects OUR custom input (avoid waitSettled placeholder false-positive)
  let output = '';
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    output = await t.page.evaluate(() => {
      const out = document.querySelector('[data-wb-output]');
      return out ? (out.textContent || out.value || '').trim() : '';
    }).catch(() => '');
    // data-wb-output might be a textarea/pre; also check its value if present
    if (!output || !output.includes('0f766e')) {
      const alt = await t.page.evaluate(() => {
        const els = [...document.querySelectorAll('[data-wb-output], textarea')];
        return els.map((e) => (e.value !== undefined ? e.value : e.textContent) || '').join('\n---\n');
      }).catch(() => '');
      // second textarea may be output; keep first attempt but use alt for polling detection
      if (alt.includes('0f766e') && alt.includes('12px 24px')) {
        // if data-wb-output empty, alt may help note, but continue checking data-wb-output specifically below via body
        const body = await t.page.evaluate(() => document.body.innerText || '').catch(() => '');
        if (body.includes('padding: 12px 24px')) { output = output || alt; break; }
      }
    }
    if (output.includes('0f766e')) break;
    const err = await t.errorText().catch(() => '');
    if (err) break;
    await t.page.waitForTimeout(400);
  }
  t.note(`output(first 500): ${(output || '').slice(0, 500)}`);

  // Also collect via harness helper as cross-check
  const harnessOut = await t.page.evaluate(() => {
    const out = document.querySelector('[data-wb-output]');
    if (!out) return '';
    return (out.tagName === 'TEXTAREA' || out.tagName === 'INPUT') ? (out.value || '') : (out.textContent || '');
  }).catch(() => '');
  const effective = (harnessOut && harnessOut.trim()) ? harnessOut.trim() : output;
  t.note(`effective(first 500): ${effective.slice(0, 500)}`);

  const errText = await t.errorText().catch(() => '');
  t.assert(!errText, `no tool error${errText ? ': ' + errText : ''}`);
  t.assert(effective.length > 0, 'output non-empty');
  t.assert(/Formatted CSS/i.test(effective) || /one declaration per line/i.test(effective) || effective.includes('#0f766e'), 'output/meta indicates formatted CSS or contains custom color');

  // Semantic transformed expectations (trimmed lines per implementation)
  t.assert(effective.includes('.hero {'), 'output contains ".hero {" with space before brace');
  t.assert(effective.includes('color: #ffffff;') || effective.includes('color:#ffffff') === false && effective.includes('#ffffff'), 'output contains formatted color declaration');
  // colon-space forms (present in messy input, whitespace-collapsed by formatter)
  t.assert(effective.includes('color: #ffffff;'), 'output contains "color: #ffffff;"');
  t.assert(effective.includes('background: #0f766e;'), 'output contains "background: #0f766e;" from custom marker');
  t.assert(effective.includes('margin: 0 auto;'), 'output contains "margin: 0 auto;" (multiple spaces collapsed)');
  t.assert(effective.includes('padding: 12px 24px'), 'output contains "padding: 12px 24px"');
  t.assert(effective.includes('font-size: 20px'), 'output contains media-query "font-size: 20px"');
  t.assert(effective.includes('@media (max-width: 640px) {'), 'output contains formatted "@media (max-width: 640px) {"');

  // One-declaration-per-line: declarations appear on different lines / ordered, and braces on own-ish lines
  const lines = effective.split('\n').map((l) => l.trim()).filter(Boolean);
  t.note(`lines: ${JSON.stringify(lines)}`);
  const idxBg = lines.findIndex((l) => l.includes('background: #0f766e'));
  const idxMargin = lines.findIndex((l) => l.includes('margin: 0 auto'));
  const idxPadding = lines.findIndex((l) => l.includes('padding: 12px 24px'));
  t.assert(idxBg >= 0 && idxMargin > idxBg && idxPadding > idxMargin, `declarations each on separate ordered lines (bg=${idxBg} margin=${idxMargin} padding=${idxPadding})`);
  t.assert(lines.some((l) => l === '}'), 'output contains closing brace on its own line');

  // Minified original must NOT be preserved verbatim
  t.assert(!effective.includes('.hero{background'), 'output is not still minified (transformed)');

  // Try download if available — optional, output assertion is primary; attempt but don't fail solely on no download link
  const clicked = await t.clickDownloadLink().catch(() => false);
  t.note(`clickDownloadLink returned: ${clicked}`);
  if (clicked) {
    const saved = await t.saveDownloads();
    t.note(`saved downloads: ${JSON.stringify(saved)}`);
    if (saved.length) {
      t.assert(saved.every((d) => d.bytes > 0), 'download(s) non-empty when present');
    }
  }

  await t.screenshot().catch(() => {});
}
