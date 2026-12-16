export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(/font pairing/i.test(h), `heading is Font Pairing: ${h}`);

  const page = t.page;

  // Verify primary controls exist: style select + primary action button
  const selectInfo = await page.evaluate(() => {
    const sel = document.querySelector('select[name="style"]');
    if (!sel) return null;
    return {
      value: sel.value,
      options: [...sel.options].map((o) => o.value),
    };
  }).catch(() => null);
  t.note(`style select: ${JSON.stringify(selectInfo)}`);
  t.assert(!!selectInfo, 'style select control present (name=style)');
  t.assert(!!selectInfo && ['modern','classic','editorial','playful'].every((v) => selectInfo.options.includes(v)), 'style select offers modern/classic/editorial/playful');

  const btnCount = await page.getByRole('button', { name: /font pairing/i }).count().catch(() => 0);
  t.note(`Font Pairing button count: ${btnCount}`);
  t.assert(btnCount > 0, 'primary Font Pairing action button present');

  const initialOut = await t.outputText();
  t.note(`initial output (first 200): ${initialOut.slice(0, 200)}`);

  // PRIMARY real use case with OWN custom (non-default) input: choose "classic"
  // Default is "modern", so classic pairings are semantically distinguishable.
  await t.fill('style', 'classic');
  const valAfterFill = await page.evaluate(() => document.querySelector('select[name="style"]')?.value || '').catch(() => '');
  t.note(`style value after fill: ${valAfterFill}`);
  t.assert(valAfterFill === 'classic', `custom style selection applied: classic (got ${valAfterFill})`);

  // Run the tool the way a customer would: click primary action
  let clicked = false;
  try {
    await t.clickButton(/Font Pairing/i);
    clicked = true;
  } catch (e) {
    t.note(`clickButton(Font Pairing) failed: ${String(e).slice(0, 200)}`);
    // fallback: try exact name via page
    try { await page.getByRole('button', { name: 'Font Pairing' }).first().click({ timeout: 5000 }); clicked = true; } catch (e2) { t.note(`fallback click failed: ${String(e2).slice(0,200)}`); }
  }
  t.note(`primary button clicked: ${clicked}`);

  // Poll until output reflects OUR classic input (not default modern placeholder)
  let combined = '';
  let lastOutput = '';
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    lastOutput = await t.outputText();
    const bodyText = await page.evaluate(() => document.body?.innerText || '').catch(() => '');
    combined = `${lastOutput}\n${bodyText}`;
    if (/Playfair Display/.test(combined) && /Source Serif/.test(combined)) break;
    const err = await t.errorText();
    if (err) { t.note(`error during poll: ${err}`); break; }
    await page.waitForTimeout(500);
  }
  t.note(`output after run (first 600): ${lastOutput.slice(0, 600)}`);
  // Also capture a snippet of body around Playfair for evidence if output element is table-only
  const bodySnippet = await page.evaluate(() => {
    const txt = document.body?.innerText || '';
    const i = txt.indexOf('Playfair');
    return i >= 0 ? txt.slice(Math.max(0, i - 80), i + 300) : txt.slice(0, 500);
  }).catch(() => '');
  t.note(`body snippet: ${bodySnippet.slice(0, 500)}`);

  const errText = await t.errorText();
  t.assert(!errText, `no tool error shown${errText ? `: ${errText}` : ''}`);

  // Semantic verification for classic style (from FONT_PAIRINGS.classic)
  const haystack = `${lastOutput}\n${bodySnippet}\n${combined}`;
  t.assert(/Playfair Display/.test(haystack), 'output contains Playfair Display (classic heading font)');
  t.assert(/Source Serif/.test(haystack), 'output contains Source Serif (classic body font)');
  t.assert(/Libre Baskerville/.test(haystack) || /Fraunces/.test(haystack), 'output contains another classic pairing (Libre Baskerville/Fraunces)');
  t.assert(/Classic font pairings/i.test(haystack) || /Classic/i.test(lastOutput), 'output meta indicates Classic style (not default Modern)');
  t.assert(lastOutput.length > 20 || /Playfair Display/.test(combined), 'non-empty output produced');

  // Ensure we didn't just get the default modern list masquerading: if output element
  // contains modern-only fonts and no classic, above asserts already fail. Note modern presence.
  t.note(`contains Space Grotesk (modern-only)? ${/Space Grotesk/.test(lastOutput)} contains Sora? ${/Sora/.test(lastOutput)}`);

  // Optional download: if a download link exists, capture it; text output is primary here.
  const dlClicked = await t.clickDownloadLink().catch(() => false);
  t.note(`download link clicked: ${dlClicked}`);
  if (dlClicked) {
    await page.waitForTimeout(800);
    const saved = await t.saveDownloads();
    t.note(`downloads: ${JSON.stringify(saved)}`);
    if (saved.length) {
      t.assert(saved.every((d) => d.bytes > 0), 'download(s) non-empty');
    } else {
      t.note('download link clicked but no download captured (may be copy-to-clipboard style link)');
    }
  }
}
