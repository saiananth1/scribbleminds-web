export default async function run(t) {
  await t.goto();
  const h = await t.heading();
  t.note(`h1: ${h}`);
  t.assert(h && h.trim().length > 0, `page heading present: ${h}`);
  // Studio heading / h1 should be the tool title
  const h2 = await t.page.locator('.studio h2').first().textContent().catch(() => '');
  t.note(`studio h2: ${h2} h1: ${h}`);
  t.assert(/HTML \/ CSS \/ JS Playground/i.test(h2 || '') || /HTML \/ CSS \/ JS Playground/i.test(h || ''), `studio/page heading is HTML / CSS / JS Playground got h2=${h2} h1=${h}`);

  const htmlCount = await t.page.locator('textarea[data-html]').count();
  t.assert(htmlCount === 1, `HTML textarea[data-html] present count=${htmlCount}`);
  const cssCount = await t.page.locator('textarea[data-css]').count();
  t.assert(cssCount === 0, `html-playground has single HTML editor (no separate CSS) count=${cssCount}`);

  const buttons = await t.page.getByRole('button').allTextContents().catch(() => []);
  t.note(`buttons: ${buttons.join(' | ')}`);
  t.assert(buttons.some((b) => /Run Preview/i.test(b || '')), 'Run Preview button present');
  t.assert(buttons.some((b) => /Download HTML/i.test(b || '')), 'Download HTML button present');

  const iframeCount = await t.page.locator('iframe[data-preview]').count();
  t.assert(iframeCount === 1, `preview iframe present count=${iframeCount}`);
  const sandbox = await t.page.locator('iframe[data-preview]').getAttribute('sandbox').catch(() => '');
  t.assert(/allow-scripts/.test(sandbox || ''), `preview iframe sandbox allows scripts: ${sandbox}`);

  const marker = 'QA-HTML-8472';
  const customHtml = [
    '<style>',
    '  body { font-family: system-ui, sans-serif; padding: 24px; }',
    '  .qa-card { background: rgb(34, 81, 255); color: #fff; padding: 28px; border-radius: 16px; max-width: 480px; }',
    '  .qa-card h1 { margin: 0 0 10px; font-size: 28px; }',
    '  #qa-btn { background: #f59e0b; border: 0; padding: 10px 16px; border-radius: 999px; font-weight: 700; cursor: pointer; }',
    '</style>',
    '<main class="qa-card">',
    '  <h1>Harbor Lights Workshop</h1>',
    `  <p>${marker} — Book a pottery wheel session for Saturday 10am. Seats are limited to eight.</p>`,
    '  <p id="qa-status">No seat reserved yet</p>',
    '  <button id="qa-btn" onclick="document.getElementById(\'qa-status\').textContent=\'Reserved: pottery wheel Saturday 10am\'; this.textContent=\'Reserved\';">Reserve a seat</button>',
    '</main>',
  ].join('\n');

  // Custom realistic input: fill the editor like a customer (not Try sample / default)
  await t.page.locator('textarea[data-html]').fill(customHtml);
  const htmlVal = await t.page.locator('textarea[data-html]').inputValue().catch(() => '');
  t.assert(htmlVal.includes('Harbor Lights Workshop') && htmlVal.includes(marker), 'custom HTML entered in editor');
  t.assert(htmlVal.includes('qa-card') && htmlVal.includes('Reserve a seat'), 'custom markup/CSS/JS present in editor');

  // Run the way a customer would
  await t.clickButton(/Run Preview/i);
  t.assert(true, 'clicked Run Preview button');

  const frame = t.page.frameLocator('iframe[data-preview]');
  let previewText = '';
  let bg = '';
  for (let i = 0; i < 40; i++) {
    try {
      previewText = await frame.locator('body').innerText({ timeout: 1000 });
    } catch { previewText = ''; }
    if (previewText.includes('Harbor Lights Workshop') && previewText.includes(marker)) {
      try { bg = await frame.locator('.qa-card').evaluate((el) => getComputedStyle(el).backgroundColor); } catch (e) { t.note(`bg eval failed: ${String(e).slice(0, 200)}`); }
      if (bg) break;
    }
    await t.page.waitForTimeout(400);
  }
  t.note(`previewText: ${previewText.slice(0, 500)}`);
  t.note(`qa-card bg=${bg}`);

  t.assert(previewText.includes('Harbor Lights Workshop'), 'preview shows custom heading Harbor Lights Workshop');
  t.assert(previewText.includes(marker), `preview shows custom marker ${marker}`);
  t.assert(previewText.includes('pottery wheel session'), 'preview shows custom paragraph pottery wheel session');
  t.assert(bg === 'rgb(34, 81, 255)', `preview .qa-card computed background is rgb(34, 81, 255) got ${bg}`);

  // JS inside the sandboxed preview must actually run on click
  let clickOk = false;
  try {
    await frame.locator('#qa-btn').click({ timeout: 5000 });
    clickOk = true;
  } catch (e) {
    t.note(`preview button click failed: ${String(e).slice(0, 300)}`);
  }
  t.assert(clickOk, 'clicked Reserve a seat button inside preview iframe');
  let afterClick = '';
  let btnText = '';
  for (let i = 0; i < 20; i++) {
    try {
      afterClick = await frame.locator('#qa-status').innerText({ timeout: 1000 });
      btnText = await frame.locator('#qa-btn').innerText({ timeout: 1000 });
    } catch { /* retry */ }
    if (afterClick.includes('Reserved: pottery wheel')) break;
    await t.page.waitForTimeout(300);
  }
  t.note(`afterClick status: ${afterClick} btn: ${btnText}`);
  t.assert(afterClick.includes('Reserved: pottery wheel Saturday 10am'), `preview JS ran: status updated to reserved text got ${afterClick}`);
  t.assert(btnText === 'Reserved', `preview JS updated button label to Reserved got ${btnText}`);

  // Live edit: change editor to a second custom doc and verify preview follows (customer iteration)
  const marker2 = 'QA-HTML-CHANGED-2211';
  const secondHtml = customHtml
    .replace('Harbor Lights Workshop', 'Harbor Lights Workshop — Waitlist')
    .replace(marker, marker2)
    .replace('Saturday 10am', 'Sunday 2pm');
  await t.page.locator('textarea[data-html]').fill(secondHtml);
  await t.clickButton(/Run Preview/i);
  let preview2 = '';
  for (let i = 0; i < 40; i++) {
    try { preview2 = await frame.locator('body').innerText({ timeout: 1000 }); } catch { preview2 = ''; }
    if (preview2.includes(marker2)) break;
    await t.page.waitForTimeout(400);
  }
  t.note(`preview2: ${preview2.slice(0, 400)}`);
  t.assert(preview2.includes(marker2), `after edit+Run preview shows new marker ${marker2}`);
  t.assert(preview2.includes('Waitlist'), 'after edit preview shows Waitlist heading');

  const status = await t.page.locator('[data-status]').textContent().catch(() => '');
  t.note(`status: ${status}`);
  t.assert(/Preview updated/i.test(status || ''), `status line confirms preview updated got: ${status}`);

  // Download HTML like a customer and verify contents semantically
  await t.clickButton(/Download HTML/i);
  for (let i = 0; i < 25 && t.downloads.length === 0; i++) {
    await t.page.waitForTimeout(400);
  }
  t.assert(t.downloads.length >= 1, `download triggered count=${t.downloads.length}`);

  const saved = await t.saveDownloads();
  t.note(`saved downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length >= 1, 'saveDownloads returned at least one file');
  t.assert(saved[0] && saved[0].bytes > 0, `download non-empty bytes=${saved[0]?.bytes}`);
  t.assert(/html-playground\.html/i.test(saved[0]?.name || ''), `download name is html-playground.html got ${saved[0]?.name}`);

  let dlText = '';
  try {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const dest = path.join(process.cwd(), '.scratch', 'downloads', 'html-playground', saved[0].name);
    dlText = fs.readFileSync(dest, 'utf8');
    t.note(`download head: ${dlText.slice(0, 600)}`);
  } catch (e) {
    t.note(`reading download failed: ${String(e).slice(0, 300)}`);
  }
  t.assert(dlText.includes(marker2), 'downloaded HTML contains current (edited) marker QA-HTML-CHANGED-2211');
  t.assert(dlText.includes('Harbor Lights Workshop'), 'downloaded HTML contains custom heading');
  t.assert(dlText.includes('Sunday 2pm'), 'downloaded HTML contains edited Sunday 2pm text');
  t.assert(dlText.includes('.qa-card') && dlText.includes('rgb(34, 81, 255)'), 'downloaded HTML contains custom CSS');
  t.assert(dlText.includes('Reserve a seat'), 'downloaded HTML contains custom button/JS');

  const err = await t.errorText();
  t.assert(!err, `no tool error banner (got: ${err || 'none'})`);
}
