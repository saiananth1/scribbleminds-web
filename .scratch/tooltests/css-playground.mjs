export default async function run(t) {
  await t.goto();
  const h = await t.heading();
  t.assert(/CSS Playground/i.test(h || ''), `heading is CSS Playground: ${h}`);

  const htmlCount = await t.page.locator('textarea[data-html]').count();
  const cssCount = await t.page.locator('textarea[data-css]').count();
  t.assert(htmlCount === 1, `HTML textarea present count=${htmlCount}`);
  t.assert(cssCount === 1, `CSS textarea present count=${cssCount}`);

  const buttons = await t.page.getByRole('button').allTextContents().catch(() => []);
  t.note(`buttons: ${buttons.join(' | ')}`);
  t.assert(buttons.some((b) => /Run Preview/i.test(b || '')), 'Run Preview button present');
  t.assert(buttons.some((b) => /Download HTML/i.test(b || '')), 'Download HTML button present');

  const iframeCount = await t.page.locator('iframe[data-preview]').count();
  t.assert(iframeCount === 1, `preview iframe present count=${iframeCount}`);

  const marker = 'QA8472';
  const customHtml = [
    '<section class="qa-hero">',
    '  <h1>Spring Notebook Sale</h1>',
    `  <p>${marker} — Save 40% on dotted and lined notebooks through Sunday. Free shipping over $35.</p>`,
    '  <a href="#sale">Shop the sale</a>',
    '</section>',
  ].join('\n');

  const customCss = [
    '/* qa-custom-8472 hero */',
    'body { font-family: system-ui, sans-serif; padding: 24px; background: #fef9c3; }',
    '.qa-hero { background-color: rgb(124, 58, 237); color: #ffffff; padding: 36px; border-radius: 18px; max-width: 520px; }',
    '.qa-hero h1 { font-size: 32px; margin: 0 0 12px; letter-spacing: 0.5px; }',
    '.qa-hero p { font-size: 16px; line-height: 1.5; }',
    '.qa-hero a { display: inline-block; background-color: #facc15; color: #111827; padding: 10px 18px; border-radius: 999px; text-decoration: none; font-weight: 700; }',
  ].join('\n');

  // Custom realistic input: fill both editors directly like a customer
  await t.page.locator('textarea[data-html]').fill(customHtml);
  await t.page.locator('textarea[data-css]').fill(customCss);

  const htmlVal = await t.page.locator('textarea[data-html]').inputValue().catch(() => '');
  const cssVal = await t.page.locator('textarea[data-css]').inputValue().catch(() => '');
  t.assert(htmlVal.includes('Spring Notebook Sale') && htmlVal.includes(marker), 'custom HTML entered in HTML editor');
  t.assert(cssVal.includes('.qa-hero') && cssVal.includes('rgb(124, 58, 237)'), 'custom CSS entered in CSS editor');

  // Run the way a customer would
  await t.clickButton(/Run Preview/i);
  t.assert(true, 'clicked Run Preview button');

  // Poll until preview reflects OUR custom input (not the placeholder default)
  const frame = t.page.frameLocator('iframe[data-preview]');
  let previewText = '';
  let bg = '';
  let radius = '';
  let linkBg = '';
  for (let i = 0; i < 40; i++) {
    try {
      previewText = await frame.locator('body').innerText({ timeout: 1000 });
    } catch { previewText = ''; }
    if (previewText.includes('Spring Notebook Sale') && previewText.includes(marker) && previewText.includes('Shop the sale')) {
      try {
        bg = await frame.locator('.qa-hero').evaluate((el) => getComputedStyle(el).backgroundColor);
        radius = await frame.locator('.qa-hero').evaluate((el) => getComputedStyle(el).borderRadius);
        linkBg = await frame.locator('.qa-hero a').evaluate((el) => getComputedStyle(el).backgroundColor);
      } catch (e) {
        t.note(`computed style eval failed: ${String(e).slice(0, 200)}`);
      }
      if (bg) break;
    }
    await t.page.waitForTimeout(400);
  }
  t.note(`previewText: ${previewText.slice(0, 400)}`);
  t.note(`qa-hero bg=${bg} radius=${radius} linkBg=${linkBg}`);

  t.assert(previewText.includes('Spring Notebook Sale'), 'preview shows custom heading Spring Notebook Sale');
  t.assert(previewText.includes(marker) && previewText.includes('Save 40%'), 'preview shows custom paragraph with QA8472 / 40%');
  t.assert(previewText.includes('Shop the sale'), 'preview shows custom link text Shop the sale');
  t.assert(bg === 'rgb(124, 58, 237)', `preview .qa-hero computed background is rgb(124, 58, 237) got ${bg}`);
  t.assert(radius === '18px', `preview .qa-hero border-radius is 18px got ${radius}`);
  t.assert(linkBg === 'rgb(250, 204, 21)', `preview link computed background is rgb(250, 204, 21) got ${linkBg}`);

  // Status should reflect update, and srcdoc contains our CSS
  const srcdoc = await t.page.locator('iframe[data-preview]').getAttribute('srcdoc').catch(() => '');
  t.assert((srcdoc || '').includes('qa-custom-8472') || (srcdoc || '').includes('Spring Notebook Sale'), 'preview srcdoc contains custom CSS/HTML');
  const status = await t.page.locator('[data-status]').textContent().catch(() => '');
  t.note(`status: ${status}`);

  // Download HTML like a customer and verify contents semantically
  await t.clickButton(/Download HTML/i);
  for (let i = 0; i < 20 && t.downloads.length === 0; i++) {
    await t.page.waitForTimeout(400);
  }
  t.assert(t.downloads.length >= 1, `download triggered count=${t.downloads.length}`);

  const saved = await t.saveDownloads();
  t.note(`saved downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length >= 1, 'saveDownloads returned at least one file');
  t.assert(saved[0] && saved[0].bytes > 0, `download non-empty bytes=${saved[0]?.bytes}`);
  t.assert(/css-playground\.html/i.test(saved[0]?.name || ''), `download name is css-playground.html got ${saved[0]?.name}`);

  // Read downloaded HTML and verify it is the composed document with our content+CSS
  let dlText = '';
  try {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const dest = path.join(process.cwd(), '.scratch', 'downloads', 'css-playground', saved[0].name);
    dlText = fs.readFileSync(dest, 'utf8');
    t.note(`download head: ${dlText.slice(0, 500)}`);
  } catch (e) {
    t.note(`reading download failed: ${String(e).slice(0, 300)}`);
  }
  t.assert(dlText.includes('Spring Notebook Sale'), 'downloaded HTML contains custom heading');
  t.assert(dlText.includes(marker), 'downloaded HTML contains QA8472 marker');
  t.assert(dlText.includes('.qa-hero') && dlText.includes('rgb(124, 58, 237)'), 'downloaded HTML contains custom CSS rule rgb(124, 58, 237)');
  t.assert(dlText.includes('<style>') || dlText.includes('<style'), 'downloaded HTML is a standalone document with style block');

  const err = await t.errorText();
  t.assert(!err, `no tool error banner (got: ${err || 'none'})`);
}
