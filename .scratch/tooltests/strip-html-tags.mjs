export default async function run(t) {
  await t.goto();
  await t.page.waitForTimeout(800);

  const heading = await t.heading();
  t.note(`heading: ${heading}`);
  t.assert(/strip html tags/i.test(heading || ''), `heading is Strip HTML Tags: ${heading}`);

  // Verify primary control exists
  const textareaCount = await t.page.locator('textarea[name="input"], textarea').count();
  t.assert(textareaCount > 0, `input textarea present (count=${textareaCount})`);

  const btnCount = await t.page.getByRole('button', { name: /strip html tags/i }).count();
  t.note(`strip button count: ${btnCount}`);
  t.assert(btnCount > 0, 'primary Strip HTML Tags button present');

  // Custom realistic HTML - distinct markers not in sample/default
  const customHtml = [
    '<article class="launch-note">',
    '  <h1>Zebra Quinoa Launch</h1>',
    '  <p>Our <strong>falcon</strong> pricing &amp; plan starts at $49 for <em>orchards</em>.</p>',
    '  <script>var SECRETSCRIPT = "should vanish entirely";</script>',
    '  <style>.hidden-rule { color: red; }</style>',
    '  <ul><li>Alpha kale item</li><li>Beta beet item</li></ul>',
    '  <p>Contact <a href="https://example.com/zebra">the zebra team</a> today.</p>',
    '</article>',
  ].join('\n');

  // Fill by field name first, fallback to first textarea
  try {
    await t.fill('input', customHtml);
  } catch (e) {
    t.note(`fill by name failed, fallback: ${e.message}`);
    await t.fillFirstTextarea(customHtml);
  }

  const filledVal = await t.page.locator('textarea').first().inputValue().catch(() => '');
  t.assert(filledVal.includes('Zebra Quinoa Launch'), 'custom HTML entered into textarea');

  // Run the way a customer would: click primary action if present
  // (some workbenches auto-run on input; clicking is harmless / expected)
  try {
    await t.clickButton(/strip html tags/i);
    t.note('clicked Strip HTML Tags button');
  } catch (e) {
    t.note(`clickButton failed (may auto-run): ${e.message}`);
  }

  // Poll until output reflects OUR custom input (avoid placeholder false-positive)
  let output = '';
  let lastBody = '';
  const deadline = Date.now() + 30000;
  while (Date.now() < deadline) {
    output = await t.page.evaluate(() => {
      const out = document.querySelector('[data-wb-output]');
      if (out) return (out.textContent || '').trim();
      // fallback: any output region / pre / textarea readonly in output area
      const candidates = [...document.querySelectorAll('pre, [data-output], output')];
      for (const c of candidates) {
        const txt = (c.textContent || '').trim();
        if (txt) return txt;
      }
      return '';
    }).catch(() => '');

    if (!output) {
      lastBody = await t.page.evaluate(() => document.body?.innerText?.slice(0, 4000) || '').catch(() => '');
      // body fallback check for our marker in a result region (but textarea also contains it, so only use if page text outside textarea)
      // We still wait for data-wb-output primarily
    }
    if (output.includes('Zebra Quinoa Launch')) break;
    // also check for error early
    const err = await t.errorText().catch(() => '');
    if (err) { t.note(`errorText: ${err}`); break; }
    await t.page.waitForTimeout(600);
    // re-click once if output empty after a few seconds? No - avoid loop
  }

  t.note(`output captured: ${JSON.stringify((output || '').slice(0, 600))}`);
  if (!output) {
    const bodySample = await t.page.evaluate(() => document.body?.innerText?.slice(0, 3000) || '').catch(() => '');
    t.note(`no data-wb-output; body excerpt: ${bodySample.slice(0, 800)}`);
  }

  const settledErr = await t.errorText().catch(() => '');
  t.assert(!settledErr, `no tool error shown${settledErr ? ': ' + settledErr : ''}`);

  t.assert(output.length > 0, 'output is non-empty');
  t.assert(output.includes('Zebra Quinoa Launch'), 'output contains heading text Zebra Quotina Launch (custom)');
  t.assert(output.includes('falcon'), 'output contains <strong>falcon</strong> text');
  t.assert(output.includes('orchards'), 'output contains <em>orchards</em> text');
  t.assert(output.includes('Alpha kale item'), 'output contains first list item');
  t.assert(output.includes('Beta beet item'), 'output contains second list item');
  t.assert(output.includes('the zebra team'), 'output contains link text without href tag');
  t.assert(output.includes('&') && output.includes('pricing'), 'output decoded &amp; to & with pricing text');
  t.assert(output.includes('$49'), 'output contains $49 price');

  // Negative assertions: tags and script/style content stripped
  t.assert(!/<[a-z][^>]*>/i.test(output), 'output contains no HTML tags');
  t.assert(!output.includes('SECRETSCRIPT'), 'output excludes <script> content');
  t.assert(!output.includes('should vanish entirely'), 'output excludes script body text');
  t.assert(!output.includes('hidden-rule'), 'output excludes <style> content');
  t.assert(!output.includes('class='), 'output excludes tag attributes');
  t.assert(!output.includes('example.com/zebra'), 'output excludes link href URL');

  // If a download link exists for the result, capture it as extra evidence (not required if text output is primary)
  const hasDownload = await t.page.evaluate(() => {
    const anchors = [...document.querySelectorAll('a')];
    return anchors.some((a) => /download/i.test(a.textContent || ''));
  }).catch(() => false);
  if (hasDownload) {
    const clicked = await t.clickDownloadLink().catch(() => false);
    t.note(`download link clicked: ${clicked}`);
    if (clicked) {
      await t.page.waitForTimeout(800);
      const dls = await t.saveDownloads();
      t.note(`downloads: ${JSON.stringify(dls)}`);
      if (dls.length) {
        t.assert(dls.every((d) => d.bytes > 0), 'download(s) non-empty if present');
      }
    }
  } else {
    t.note('no download link (text output tool) - text assertions are primary evidence');
  }
}
