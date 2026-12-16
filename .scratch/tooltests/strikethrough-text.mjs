export default async function run(t) {
  await t.goto();
  const h = await t.heading();
  t.note(`heading: ${h}`);
  t.assert(/strikethrough/i.test(h || ''), `heading mentions Strikethrough Text: ${h}`);

  const textareaCount = await t.page.locator('textarea').count();
  t.assert(textareaCount >= 1, `at least one textarea control present (count=${textareaCount})`);

  const btnCount = await t.page.getByRole('button', { name: /Strikethrough Text/i }).count();
  t.assert(btnCount >= 1, `primary action button "Strikethrough Text" present (count=${btnCount})`);

  const custom = 'Winter Sale ends Friday 2026\nWas $120 now $60';
  const COMBINING = '\u0336';
  const expected = custom.split('').map((c) => (c === '\n' || c === ' ' ? c : c + COMBINING)).join('');

  // Fill with our own realistic custom input (not Try sample alone)
  await t.fillFirstTextarea(custom);
  const filledVal = await t.page.locator('textarea').first().inputValue().catch(() => '');
  t.assert(filledVal === custom, `custom input filled into first textarea: ${JSON.stringify(filledVal.slice(0, 60))}`);

  // Run the way a customer would: click primary action if present
  let clicked = false;
  try {
    await t.clickButton(/Strikethrough Text/i);
    clicked = true;
  } catch (e) {
    t.note(`primary button click failed (may be live-run): ${String(e).slice(0, 200)}`);
  }
  t.note(`clicked primary button: ${clicked}`);

  const getOutput = async () => {
    // Prefer harness outputText, but fall back to page-wide inspection
    try {
      if (typeof t.outputText === 'function') {
        const o = await t.outputText();
        if (o && o.includes(COMBINING)) return o;
        if (o) {
          // keep as fallback candidate, but continue checking page for better match below
          var harnessOut = o;
        }
      }
    } catch {}
    const pageOut = await t.page.evaluate((comb) => {
      const out = document.querySelector('[data-wb-output]');
      let outText = '';
      if (out) {
        outText = ('value' in out ? out.value : '') || out.textContent || '';
      }
      const tas = [...document.querySelectorAll('textarea')].map((x) => x.value || '');
      const all = [outText, ...tas].join('\n');
      return all;
    }, COMBINING).catch(() => '');
    // If harness gave something and page gave nothing useful, use harness
    if (pageOut && pageOut.includes(COMBINING)) return pageOut;
    return pageOut || (typeof harnessOut !== 'undefined' ? harnessOut : '') || '';
  };

  let out = '';
  let lastErr = '';
  for (let i = 0; i < 40; i++) {
    await t.page.waitForTimeout(500);
    out = await getOutput();
    try { lastErr = typeof t.errorText === 'function' ? await t.errorText() : ''; } catch { lastErr = ''; }
    if (out && out.includes(expected)) break;
    // Also accept trimmed variant
    if (out && out.includes(expected.trim())) break;
  }
  t.note(`output preview: ${JSON.stringify(out.slice(0, 300))}`);
  t.note(`errorText: ${JSON.stringify(lastErr)}`);

  t.assert(!lastErr, `no tool error shown: ${lastErr || '(none)'}`);
  t.assert(out.includes(expected) || out.includes(expected.trim()), `output contains correctly strikethrough-transformed custom text (expected ${JSON.stringify(expected.slice(0, 80))}...)`);

  const stripped = out.replace(/\u0336/g, '');
  t.assert(stripped.includes(custom), `stripping combining marks from output recovers original custom text`);

  const combiningCount = (out.match(/\u0336/g) || []).length;
  const expectedCount = custom.split('').filter((c) => c !== ' ' && c !== '\n').length;
  t.assert(combiningCount >= expectedCount, `combining strikethrough count ${combiningCount} >= expected non-space chars ${expectedCount}`);

  // Space preservation: "Winter Sale" first space should not have combining mark after space
  // In expected, space char is bare; verify output around space
  t.assert(out.includes('r' + COMBINING + ' ' + 'S' + COMBINING), `spaces preserved without combining mark (checked "r̶ S̶" sequence)`);

  // Optional download/copy path: if a download link appears, try it; not required when text output verified
  const hasDownload = await t.page.getByRole('link', { name: /Download/i }).count().catch(() => 0);
  t.note(`download link count: ${hasDownload}`);
  if (hasDownload > 0) {
    await t.clickDownloadLink().catch(() => {});
    const saved = await t.saveDownloads();
    t.note(`downloads: ${JSON.stringify(saved)}`);
    if (saved.length) t.assert(saved.every((d) => d.bytes > 0), `download(s) non-empty: ${JSON.stringify(saved)}`);
  }
}
