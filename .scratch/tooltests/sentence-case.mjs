export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(/sentence case/i.test(h), `heading mentions Sentence Case: ${h}`);

  const textareaCount = await t.page.locator('textarea[name="input"]').count().catch(() => 0);
  const fallbackTextarea = textareaCount || (await t.page.locator('textarea').count().catch(() => 0));
  const buttonCount = await t.page.getByRole('button', { name: /sentence case/i }).count().catch(() => 0);
  t.note(`textarea[input]=${textareaCount} anyTextarea=${fallbackTextarea} sentenceCaseButton=${buttonCount}`);
  t.assert(fallbackTextarea > 0, `input textarea present (count=${fallbackTextarea})`);
  t.assert(buttonCount > 0, `Sentence Case primary button present (count=${buttonCount})`);

  // PRIMARY real use case: custom realistic mixed-case text (not Try sample)
  const custom = 'HELLO WORLD. this IS a TEST! are YOU ready for the BIG LAUNCH? the QUICK brown FOX jumps OVER the lazy DOG.';
  const expected = 'Hello world. This is a test! Are you ready for the big launch? The quick brown fox jumps over the lazy dog.';
  t.note(`custom input=${JSON.stringify(custom)} expected=${JSON.stringify(expected)}`);

  // Fill by name attribute first, fall back to first textarea
  try {
    await t.fill('input', custom);
  } catch (e) {
    t.note(`fill(name=input) failed, falling back: ${e.message}`);
    await t.fillFirstTextarea(custom);
  }
  // Verify the field actually holds our custom text before running
  const fieldVal = await t.page.locator('textarea[name="input"]').first().inputValue().catch(async () =>
    t.page.locator('textarea').first().inputValue().catch(() => '')
  );
  t.note(`field value after fill: ${JSON.stringify(fieldVal)}`);
  t.assert((fieldVal || '').includes('HELLO WORLD'), 'input field contains custom text before run');

  await t.clickButton(/sentence case/i);

  async function readOutput() {
    let out = '';
    try { out = (await t.outputText()) || ''; } catch {}
    if (!out) {
      out = await t.page.evaluate(() => {
        const el = document.querySelector('[data-wb-output]');
        if (!el) return '';
        // textarea/output element may expose value instead of textContent
        return ((el).value !== undefined && (el).value) ? (el).value : (el.textContent || '');
      }).catch(() => '');
    }
    if (!out || !out.includes('Hello')) {
      // last resort: any readonly/output textarea value or body text containing expected fragment
      const extra = await t.page.evaluate(() => {
        const vals = [...document.querySelectorAll('textarea')].map((el) => el.value || '').join('\n');
        return vals;
      }).catch(() => '');
      if (extra.includes('Hello world')) out = extra;
    }
    return (out || '').trim();
  }

  let output = '';
  let lastErr = '';
  for (let i = 0; i < 50; i++) {
    await t.page.waitForTimeout(300);
    output = await readOutput();
    if (output.includes(expected)) break;
    lastErr = await t.errorText().catch(() => '');
    if (lastErr) { t.note(`error during poll: ${lastErr}`); break; }
  }
  t.note(`output: ${JSON.stringify(output.slice(0, 400))}`);
  const err = await t.errorText().catch(() => '');
  t.assert(!err, `no error shown${err ? ': ' + err : ''}`);
  t.assert(output.includes(expected), `output contains correctly sentence-cased expected text: ${expected}`);
  t.assert(output.includes('Hello world. This is a test!'), 'output sentence 1-2 transformed correctly');
  t.assert(output.includes('Are you ready for the big launch?'), 'output question sentence transformed correctly');
  t.assert(output.includes('The quick brown fox jumps over the lazy dog.'), 'output final sentence transformed correctly');
  t.assert(!output.includes('HELLO WORLD') && !output.includes('QUICK'), 'output no longer contains original ALL-CAPS text');

  // If a download link exists for the text output, capture it as extra evidence (optional, non-fatal if absent)
  const hasDownload = await t.page.evaluate(() => {
    return [...document.querySelectorAll('a')].some((a) => /download/i.test(a.textContent || '') && ((a).hasAttribute('download') || (a.getAttribute('href') || '').startsWith('blob:')));
  }).catch(() => false);
  t.note(`hasDownloadLink=${hasDownload}`);
  if (hasDownload) {
    await t.clickDownloadLink().catch(() => false);
    const dl = await t.saveDownloads().catch(() => []);
    t.note(`downloads: ${JSON.stringify(dl)}`);
    if (dl.length) t.assert(dl.every((d) => d.bytes > 0), 'download(s) non-empty');
  }
}
