export default async function run(t) {
  await t.goto();
  const h = await t.heading();
  t.note(`heading: ${h}`);
  t.assert(h && /Query String Parser/i.test(h), `heading is Query String Parser: ${h}`);

  const textareaCount = await t.page.locator('textarea').count();
  t.note(`textarea count: ${textareaCount}`);
  t.assert(textareaCount >= 1, 'has input textarea');

  // show buttons for debugging in notes
  const btnTexts = await t.page.evaluate(() => [...document.querySelectorAll('button')].map((b) => (b.textContent || '').trim()).slice(0, 30));
  t.note(`buttons: ${btnTexts.join(' | ')}`);

  // PRIMARY real use case with OWN realistic input: a full shop/search URL with encoded values
  const customUrl = 'https://books.example.com/search?q=harry+potter%20%26%20the%20philosophers%20stone&author=J.K.%20Rowling&page=3&tag=fantasy&tag=magic&inStock=true&discount=20%25#results';
  await t.fillFirstTextarea(customUrl);
  const filled = await t.page.locator('textarea').first().inputValue().catch(() => '');
  t.assert(filled === customUrl, 'custom URL filled into textarea');

  await t.clickButton(/Query String Parser/);

  // Poll until output reflects OUR custom input (waitSettled can false-positive)
  let out = '';
  let bodyText = '';
  for (let i = 0; i < 40; i++) {
    await t.page.waitForTimeout(500);
    out = await t.page.evaluate(() => {
      const el = document.querySelector('[data-wb-output]');
      return el ? (el.textContent || '') : '';
    }).catch(() => '');
    bodyText = await t.page.evaluate(() => document.body.innerText || '').catch(() => '');
    const combined = out + '\n' + bodyText;
    if (combined.includes('harry potter') && combined.includes('J.K. Rowling')) break;
  }
  t.note(`output(first 1200): ${(out || '').slice(0, 1200)}`);

  const combined = out + '\n' + bodyText;
  const err = await t.errorText().catch(() => '');
  t.note(`errorText: ${err}`);

  // Semantic assertions: decoded correctly
  t.assert(/harry potter/.test(combined), 'output decodes q: harry potter');
  t.assert(/the philosophers stone/.test(combined), 'output decodes %26 to & and %20: the philosophers stone');
  t.assert(/J\.K\. Rowling/.test(combined), 'output decodes author=J.K. Rowling');
  t.assert(/page=3|page\D*3/.test(combined), 'output contains page=3');
  t.assert(/tag=fantasy|tag\D*fantasy/.test(combined), 'output contains tag=fantasy (duplicate key preserved)');
  t.assert(/tag=magic|tag\D*magic/.test(combined), 'output contains tag=magic (second duplicate)');
  t.assert(/inStock=true|inStock\D*true/.test(combined), 'output contains inStock=true');
  t.assert(/discount=20%/.test(combined), 'output decodes %25 to %: discount=20%');
  t.assert(!err || /harry potter/.test(combined), `no blocking error (err=${err || 'none'})`);

  // Try download if available - not required if text output is primary, but attempt
  const hasDownload = await t.page.evaluate(() => [...document.querySelectorAll('a')].some((a) => /download/i.test(a.textContent || ''))).catch(() => false);
  t.note(`hasDownloadLink: ${hasDownload}`);
  if (hasDownload) {
    await t.clickDownloadLink();
    const dl = await t.saveDownloads();
    t.note(`downloads: ${JSON.stringify(dl)}`);
    // If a download exists it must be non-empty; text output already proved above
    if (dl.length) t.assert(dl.every((d) => d.bytes > 0), 'download if present is non-empty');
  }
}
