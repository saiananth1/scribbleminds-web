import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  const page = t.page;
  await t.goto();
  await page.waitForTimeout(800);

  const h = await t.heading();
  t.assert(/Markdown Editor/i.test(h || ''), `heading is Markdown Editor: ${h}`);
  t.note(`heading=${h}`);

  const textarea = page.locator('textarea[data-input]').first();
  t.assert(await textarea.count() === 1, 'markdown textarea present');
  const preview = page.locator('[data-preview]').first();
  t.assert(await preview.count() === 1, 'preview pane present');
  const status = page.locator('[data-status]').first();
  t.assert(await status.count() === 1, 'word/char status present');

  for (const label of ['Download HTML', 'Download Markdown', 'Clear']) {
    const btn = page.getByRole('button', { name: label });
    t.assert(await btn.count() >= 1, `button present: ${label}`);
  }

  const md = [
    '# Zebra42 Quarterly Report',
    '',
    'This paragraph has **boldZebra** and *italicZebra* and `codeZebra`.',
    '',
    '- itemAlphaZebra',
    '- itemBetaZebra',
    '',
    '[VisitZebraLink](https://example.com/zebra42)',
    '',
    '> quoteZebra line here',
    '',
  ].join('\n');

  // Customer primary use: type/paste own Markdown into editor
  await textarea.fill(md);

  // Poll until preview reflects OUR custom input (avoid false-positive on default)
  let previewText = '';
  let previewHtml = '';
  for (let i = 0; i < 30; i++) {
    previewText = await preview.innerText().catch(() => '');
    previewHtml = await preview.innerHTML().catch(() => '');
    if (previewText.includes('Zebra42 Quarterly Report') && previewText.includes('boldZebra') && previewText.includes('itemAlphaZebra')) break;
    await page.waitForTimeout(300);
  }
  t.note(`previewText=${previewText.slice(0, 300)}`);

  const h1Text = await preview.locator('h1').first().innerText().catch(() => '');
  t.assert(h1Text.trim() === 'Zebra42 Quarterly Report', `preview h1 correctly rendered: ${h1Text}`);

  const strongText = await preview.locator('strong').first().innerText().catch(() => '');
  t.assert(strongText.trim() === 'boldZebra', `strong bold rendered: ${strongText}`);

  const emTexts = await preview.locator('em').allInnerTexts().catch(() => []);
  t.assert(emTexts.some((s) => s.trim() === 'italicZebra'), `em italic rendered: ${JSON.stringify(emTexts)}`);

  const codeTexts = await preview.locator('code').allInnerTexts().catch(() => []);
  t.assert(codeTexts.some((s) => s.trim() === 'codeZebra'), `inline code rendered: ${JSON.stringify(codeTexts)}`);

  const liTexts = await preview.locator('li').allInnerTexts().catch(() => []);
  t.assert(liTexts.length >= 2 && liTexts.some((s) => s.includes('itemAlphaZebra')) && liTexts.some((s) => s.includes('itemBetaZebra')), `list items rendered: ${JSON.stringify(liTexts)}`);

  const linkEl = preview.locator('a').first();
  const linkText = await linkEl.innerText().catch(() => '');
  const linkHref = await linkEl.getAttribute('href').catch(() => '');
  t.assert(linkText.trim() === 'VisitZebraLink', `link text rendered: ${linkText}`);
  t.assert(linkHref === 'https://example.com/zebra42', `link href rendered: ${linkHref}`);

  const quoteText = await preview.locator('blockquote').first().innerText().catch(() => '');
  t.assert(/quoteZebra/.test(quoteText), `blockquote rendered: ${quoteText}`);

  const expectedWords = md.trim() ? md.trim().split(/\s+/).length : 0;
  const statusText = await status.innerText().catch(() => '');
  t.note(`status=${statusText} expectedWords=${expectedWords} chars=${md.length}`);
  t.assert(statusText.includes(`${expectedWords.toLocaleString()} words`), `status word count matches custom input: ${statusText}`);
  t.assert(statusText.includes(`${md.length.toLocaleString()} characters`), `status char count matches custom input: ${statusText}`);

  // Customer edits live: type an appended heading via keyboard and verify preview updates
  await textarea.click();
  await page.keyboard.press('Control+End');
  await page.keyboard.type('\n## AppendedZebra Section\nMore typed textZebra99.\n');
  let appendedFound = false;
  for (let i = 0; i < 30; i++) {
    previewText = await preview.innerText().catch(() => '');
    if (previewText.includes('AppendedZebra Section') && previewText.includes('textZebra99')) { appendedFound = true; break; }
    await page.waitForTimeout(300);
  }
  t.assert(appendedFound, 'preview updates live after keyboard typing appended section');
  const h2Text = await preview.locator('h2').first().innerText().catch(() => '');
  t.assert(h2Text.trim() === 'AppendedZebra Section', `appended h2 rendered: ${h2Text}`);

  // Primary action: Download HTML
  await t.clickButton(/Download HTML/);
  await page.waitForTimeout(1200);
  const dl1 = await t.saveDownloads();
  t.note(`downloads after HTML: ${JSON.stringify(dl1)}`);
  t.assert(dl1.length >= 1, 'Download HTML produced a download');
  t.assert(dl1.some((d) => d.bytes > 0), 'Download HTML file non-empty');

  const htmlPath = path.join(process.cwd(), '.scratch', 'downloads', 'markdown-editor', 'markdown.html');
  let htmlContent = '';
  try { htmlContent = fs.readFileSync(htmlPath, 'utf8'); } catch (e) { t.note(`read html failed: ${e}`); }
  t.assert(htmlContent.includes('<h1>Zebra42 Quarterly Report</h1>'), 'downloaded HTML contains rendered h1');
  t.assert(htmlContent.includes('<strong>boldZebra</strong>'), 'downloaded HTML contains rendered strong');
  t.assert(htmlContent.includes('AppendedZebra Section'), 'downloaded HTML contains appended heading');
  t.assert(htmlContent.includes('https://example.com/zebra42'), 'downloaded HTML contains link href');

  // Secondary action: Download Markdown preserves raw source
  await t.clickButton(/Download Markdown/);
  await page.waitForTimeout(1200);
  const dl2 = await t.saveDownloads();
  t.note(`downloads after MD: ${JSON.stringify(dl2)}`);
  t.assert(dl2.length >= 2, 'Download Markdown produced a second download');
  const mdPath = path.join(process.cwd(), '.scratch', 'downloads', 'markdown-editor', 'markdown.md');
  let mdContent = '';
  try { mdContent = fs.readFileSync(mdPath, 'utf8'); } catch (e) { t.note(`read md failed: ${e}`); }
  t.assert(mdContent.includes('# Zebra42 Quarterly Report'), 'downloaded Markdown contains raw heading');
  t.assert(mdContent.includes('**boldZebra**'), 'downloaded Markdown contains raw bold syntax');
  t.assert(mdContent.includes('AppendedZebra Section'), 'downloaded Markdown contains appended section');

  await t.screenshot().catch(() => {});
}
