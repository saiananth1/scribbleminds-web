export default async function run(t) {
  await t.goto();
  const heading = (await t.heading()) || '';
  t.note(`heading=${JSON.stringify(heading)}`);
  t.assert(/cursive text generator/i.test(heading), `heading is Cursive Text Generator (got: ${heading})`);

  // Controls present
  const textareaCount = await t.page.locator('textarea').count();
  t.assert(textareaCount >= 1, `at least one textarea input present (count=${textareaCount})`);
  const primaryBtn = t.page.getByRole('button', { name: /cursive text generator/i });
  const btnCount = await primaryBtn.count().catch(() => 0);
  t.note(`primary button count=${btnCount}`);
  t.assert(btnCount >= 1, 'primary "Cursive Text Generator" button present');

  // Custom realistic input (not the sample). Avoid letters that are holes
  // in Mathematical Script (uppercase B,E,F,H,I,L,M,R and lowercase e,g,o)
  // so the expected canonical cursive codepoints are well-defined.
  const custom = 'Autumn jazz party 2026!';

  // Independently compute expected Mathematical Script (𝒜) transform:
  // A-Z -> U+1D49C.., a-z -> U+1D4B6.., everything else unchanged.
  const expected = [...custom].map((c) => {
    const code = c.charCodeAt(0);
    if (code >= 65 && code <= 90) return String.fromCodePoint(0x1d49c + code - 65);
    if (code >= 97 && code <= 122) return String.fromCodePoint(0x1d4b6 + code - 97);
    return c;
  }).join('');
  t.note(`custom=${JSON.stringify(custom)} expected=${JSON.stringify(expected)}`);

  // Fill the (first / named "input") textarea with our own text.
  try {
    await t.fill('input', custom);
  } catch (e) {
    t.note(`fill by name failed (${e.message}), falling back to first textarea`);
    await t.fillFirstTextarea(custom);
  }
  // Verify the field actually holds our custom value before running.
  const fieldValue = await t.page.evaluate(() => {
    const el = document.querySelector('textarea[name="input"], textarea');
    return el ? el.value : '';
  }).catch(() => '');
  t.assert(fieldValue === custom, `input field holds custom text (got: ${JSON.stringify(fieldValue)})`);

  // Run the tool the way a customer would: click the primary action button.
  try {
    await t.clickButton(/cursive text generator/i);
    t.note('clicked primary Cursive Text Generator button');
  } catch (e) {
    t.note(`primary button click failed/non-fatal (liveRun may auto-run): ${e.message}`);
  }

  // Poll until output reflects OUR custom input (waitSettled can false-positive
  // on placeholder/default output, so do not rely on it alone).
  let output = '';
  let pageText = '';
  for (let i = 0; i < 40; i++) {
    output = (await t.outputText().catch(() => '')) || '';
    if (!output || !output.includes(expected)) {
      // Fallback: search any textarea value / [data-wb-output] descendant text
      const alt = await t.page.evaluate(() => {
        const parts = [];
        const out = document.querySelector('[data-wb-output]');
        if (out) {
          parts.push(out.textContent || '');
          out.querySelectorAll('textarea, pre, code, input').forEach((el) => parts.push(el.value || el.textContent || ''));
        }
        document.querySelectorAll('textarea').forEach((el, idx) => { if (idx > 0) parts.push(el.value || ''); });
        return parts.join('\n');
      }).catch(() => '');
      if (alt && alt.length > output.length) output = alt;
    }
    if (output.includes(expected)) break;
    const err = await t.errorText().catch(() => '');
    if (err) { t.note(`error during poll: ${err}`); break; }
    await t.page.waitForTimeout(500);
  }
  pageText = await t.page.evaluate(() => document.body.innerText || '').catch(() => '');
  t.note(`output=${JSON.stringify((output || '').slice(0, 300))}`);

  t.assert(!!output, 'output region is non-empty after running tool');
  t.assert(output.includes(expected), `output contains correctly transformed expected cursive text: ${JSON.stringify(expected)}`);
  t.assert(!output.includes(custom), 'output is transformed (does not still contain plain input)');
  t.assert(output.includes('\u{1D49C}'), 'output contains Mathematical Script capital A (U+1D49C 𝒜)');
  t.assert(output.includes('2026!'), 'digits/punctuation preserved unchanged (2026!)');
  // Page body as a secondary check (in case output is rendered outside data-wb-output)
  t.assert(pageText.includes(expected) || output.includes(expected), 'transformed text visible on page');

  // Optional download capture if the workbench offers one; text assertion above is primary.
  let downloaded = [];
  try {
    const clicked = await t.clickDownloadLink();
    if (clicked) {
      await t.page.waitForTimeout(800);
      downloaded = await t.saveDownloads();
      t.note(`download clicked, saved=${JSON.stringify(downloaded)}`);
      if (downloaded.length) {
        t.assert(downloaded.every((d) => d.bytes > 0), 'download (if offered) is non-empty');
      }
    } else {
      t.note('no download link offered for this text tool (output-text verification used)');
    }
  } catch (e) {
    t.note(`download attempt non-fatal: ${e.message}`);
  }
}
