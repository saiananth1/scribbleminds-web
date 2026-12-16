import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  await t.page.waitForTimeout(800);

  const h1 = await t.heading();
  t.note(`h1=${h1}`);
  t.assert(h1 && /markdown/i.test(h1), `page heading present and mentions Markdown: ${h1}`);

  const hasTextarea = await t.page.locator('textarea[data-input]').count();
  const hasPreview = await t.page.locator('[data-preview]').count();
  const dlHtmlBtn = await t.page.getByRole('button', { name: 'Download HTML' }).count();
  const dlMdBtn = await t.page.getByRole('button', { name: 'Download Markdown' }).count();
  const clearBtn = await t.page.getByRole('button', { name: 'Clear' }).count();
  t.assert(hasTextarea > 0, 'markdown textarea [data-input] present');
  t.assert(hasPreview > 0, 'preview pane [data-preview] present');
  t.assert(dlHtmlBtn > 0, 'Download HTML button present');
  t.assert(dlMdBtn > 0, 'Download Markdown button present');
  t.assert(clearBtn > 0, 'Clear button present');

  const customMd = [
    '# ZebraQuokka42 Launch Notes',
    '',
    'This has **ZebraBold99** and *QuokkaItal88* and `QuokkaCode7` plus [ZebraLink77](https://example.com/zebra99)',
    '',
    '- ItemAlpha99 shipped',
    '- ItemBeta88 pending',
    '',
    '> QuoteGamma77 wisdom',
    '',
    '## SubtitleDelta66 Section',
    '',
    '```js',
    'console.log("ZebraCodeBlock55");',
    '```',
  ].join('\n');

  // Primary customer action: type/fill own markdown (not just sample/default)
  await t.page.locator('textarea[data-input]').first().fill(customMd);

  // Poll until preview reflects OUR custom input (avoid false-positive on default)
  let previewHtml = '';
  let previewText = '';
  for (let i = 0; i < 30; i++) {
    const data = await t.page.evaluate(() => {
      const p = document.querySelector('[data-preview]');
      const s = document.querySelector('[data-status]');
      return { html: p ? p.innerHTML : '', text: p ? p.textContent || '' : '', status: s ? s.textContent || '' : '' };
    });
    previewHtml = data.html; previewText = data.text;
    if (previewText.includes('ZebraQuokka42') && previewText.includes('ZebraCodeBlock55')) break;
    await t.page.waitForTimeout(300);
  }
  t.note(`previewText=${previewText.slice(0, 300)}`);
  t.note(`previewHtml=${previewHtml.slice(0, 500)}`);

  t.assert(previewText.includes('ZebraQuokka42 Launch Notes'), 'preview text contains custom H1 ZebraQuokka42');
  t.assert(/<h1[^>]*>ZebraQuokka42 Launch Notes<\/h1>/.test(previewHtml), 'preview renders <h1>ZebraQuokka42</h1>');
  t.assert(/<h2[^>]*>SubtitleDelta66 Section<\/h2>/.test(previewHtml), 'preview renders <h2>SubtitleDelta66</h2>');
  t.assert(previewHtml.includes('<strong>ZebraBold99</strong>'), 'preview renders <strong>ZebraBold99</strong>');
  t.assert(previewHtml.includes('<em>QuokkaItal88</em>'), 'preview renders <em>QuokkaItal88</em>');
  t.assert(previewHtml.includes('<code>QuokkaCode7</code>'), 'preview renders inline <code>QuokkaCode7</code>');
  t.assert(previewHtml.includes('href="https://example.com/zebra99"') && previewText.includes('ZebraLink77'), 'preview renders link to example.com/zebra99 with text ZebraLink77');
  t.assert(previewHtml.includes('ItemAlpha99') && previewHtml.includes('ItemBeta88') && /<li>/.test(previewHtml), 'preview renders list items ItemAlpha99/ItemBeta88');
  t.assert(/<blockquote>/.test(previewHtml) && previewText.includes('QuoteGamma77'), 'preview renders blockquote QuoteGamma77');
  t.assert(previewText.includes('ZebraCodeBlock55'), 'preview renders code block content ZebraCodeBlock55');

  const status = await t.page.evaluate(() => document.querySelector('[data-status]')?.textContent || '');
  t.assert(/\d+ words/.test(status) && !/^0 words/.test(status), `status word count non-zero: ${status}`);

  // Primary action: Download HTML
  await t.clickButton('Download HTML');
  await t.page.waitForTimeout(1000);
  let saved = await t.saveDownloads();
  t.note(`downloads after HTML: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, 'Download HTML triggered a download');
  t.assert(saved.some(d => d.bytes > 0), 'Download HTML file non-empty');

  const dlDir = path.join(process.cwd(), '.scratch', 'downloads', 'markdown-preview');
  const htmlPath = path.join(dlDir, 'markdown.html');
  let htmlContent = '';
  if (fs.existsSync(htmlPath)) {
    htmlContent = fs.readFileSync(htmlPath, 'utf8');
  }
  t.note(`html download=${htmlContent.slice(0, 400)}`);
  t.assert(htmlContent.includes('<h1>ZebraQuokka42 Launch Notes</h1>'), 'downloaded HTML contains custom <h1>ZebraQuokka42</h1>');
  t.assert(htmlContent.includes('<strong>ZebraBold99</strong>'), 'downloaded HTML contains <strong>ZebraBold99</strong>');
  t.assert(htmlContent.includes('ItemAlpha99'), 'downloaded HTML contains list item ItemAlpha99');

  // Also Download Markdown preserves raw source
  await t.clickButton('Download Markdown');
  await t.page.waitForTimeout(1000);
  saved = await t.saveDownloads();
  t.note(`downloads after MD: ${JSON.stringify(saved)}`);
  const mdPath = path.join(dlDir, 'markdown.md');
  let mdContent = '';
  if (fs.existsSync(mdPath)) mdContent = fs.readFileSync(mdPath, 'utf8');
  t.assert(mdContent.includes('# ZebraQuokka42 Launch Notes'), 'downloaded Markdown contains raw custom heading');
  t.assert(mdContent.includes('**ZebraBold99**'), 'downloaded Markdown contains raw bold syntax');

  const err = await t.errorText().catch(() => '');
  t.assert(!err || err.length === 0, `no tool error shown: ${err}`);

  // Clear resets preview (customer cleanup check, after downloads verified)
  await t.clickButton('Clear');
  await t.page.waitForTimeout(500);
  const afterClear = await t.page.evaluate(() => ({
    val: document.querySelector('textarea[data-input]')?.value ?? 'MISSING',
    text: document.querySelector('[data-preview]')?.textContent || '',
  }));
  t.assert(afterClear.val === '', 'Clear empties textarea');
  t.assert(afterClear.text.includes('Nothing to preview'), `Clear shows empty preview placeholder: ${afterClear.text.slice(0, 120)}`);
}
