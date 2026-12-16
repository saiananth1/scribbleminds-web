export default async function run(t) {
  await t.goto();
  const heading = await t.heading();
  t.assert(heading && /Bubble\s*Text/i.test(heading), `heading is Bubble Text: ${heading}`);

  const textareaCount = await t.page.locator('textarea').count();
  t.assert(textareaCount >= 1, `textarea control present count=${textareaCount}`);

  const namedCount = await t.page.locator('textarea[name="input"]').count();
  t.assert(namedCount >= 1, `textarea[name=input] present count=${namedCount}`);

  const runBtnCount = await t.page.getByRole('button', { name: /Bubble Text/i }).count();
  t.assert(runBtnCount >= 1, `primary Bubble Text button present count=${runBtnCount}`);

  const sampleBtnCount = await t.page.getByRole('button', { name: /Try sample/i }).count();
  t.note(`Try sample button count=${sampleBtnCount} (custom input will be used, not just sample)`);

  // Custom realistic input covering uppercase, lowercase, spaces and digits
  const custom = 'Bubble Party 2026';
  const bubble = (c) => {
    const code = c.charCodeAt(0);
    if (code >= 65 && code <= 90) return String.fromCodePoint(0x24b6 + code - 65);
    if (code >= 97 && code <= 122) return String.fromCodePoint(0x24d0 + code - 97);
    if (code >= 48 && code <= 57) return String.fromCodePoint(0x2460 + code - 48);
    return c;
  };
  const expected = [...custom].map(bubble).join('');
  t.note(`custom=${JSON.stringify(custom)} expected=${JSON.stringify(expected)}`);

  // Independent literal sanity check for a few known circled chars
  t.assert(expected.startsWith('\u24B7'), `expected starts with circled B U+24B7 got ${JSON.stringify(expected.slice(0,3))}`);
  t.assert(expected.includes('\u24E4'), `expected contains circled small u U+24E4`);
  t.assert(expected.includes('\u2462'), `expected contains circled digit for 2 (U+2462)`);
  t.assert(!expected.includes('Bubble'), `expected is transformed, not plain input`);

  if (namedCount >= 1) {
    await t.fill('input', custom);
  } else {
    await t.fillFirstTextarea(custom);
  }

  const inputValue = await t.page.locator('textarea[name="input"], textarea').first().inputValue().catch(() => '');
  t.assert(inputValue === custom, `input value set to custom text: ${JSON.stringify(inputValue)}`);

  // Run the way a customer would: click primary action button
  await t.clickButton(/Bubble Text/i);

  // Poll until output reflects OUR custom input (avoid placeholder false-positive)
  let output = '';
  let matched = false;
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    output = await t.outputText();
    // Fallback: also check pre / body if outputText empty for some reason
    if (!output) {
      output = await t.page.evaluate(() => {
        const el = document.querySelector('[data-wb-output]');
        return el ? (el.textContent || '').trim() : '';
      }).catch(() => '');
    }
    if (output && output.includes(expected)) { matched = true; break; }
    if (output && output.includes('\u24B7') && output.includes('\u24ED')) {
      // alternative partial marker, keep polling for full expected
    }
    const err = await t.errorText();
    if (err) { t.note(`error during poll: ${err}`); break; }
    await t.page.waitForTimeout(500);
  }

  t.note(`final output=${JSON.stringify(output)}`);
  t.assert(matched, `output contains exact expected bubble text: ${JSON.stringify(expected)}`);
  t.assert(output.includes('\u24B7\u24E4\u24D1\u24D1\u24DB\u24D4'), `output starts with circled "Bubble"`);
  t.assert(output.includes('\u24C5\u24D0\u24E1\u24E3\u24E8'), `output contains circled "Party"`);
  t.assert(output.includes(' '), `output preserves spaces`);
  t.assert(!/Bubble Party 2026/.test(output), `output is not untransformed plain custom input`);
  t.assert(!/Enter input or click Try sample/.test(output), `output is not placeholder`);

  const errText = await t.errorText();
  t.assert(!errText, `no tool error${errText ? ': ' + errText : ''}`);

  // Optional download/copy path check: if a Download link appears, verify non-empty; text tools may only offer Copy, so don't require download
  const dlClicked = await t.clickDownloadLink().catch(() => false);
  if (dlClicked) {
    const saved = await t.saveDownloads();
    t.note(`downloads=${JSON.stringify(saved)}`);
    if (saved.length) {
      t.assert(saved.every(d => d.bytes > 0), `download(s) non-empty bytes=${saved.map(d=>d.bytes).join(',')}`);
    }
  } else {
    t.note('no Download link for this text tool (Copy output button only expected); output-text assertion is primary evidence');
    const copyCount = await t.page.getByRole('button', { name: /Copy output/i }).count();
    t.assert(copyCount >= 1, `Copy output button present after run count=${copyCount}`);
  }
}
