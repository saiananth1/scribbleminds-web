import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();

  const heading = (await t.heading()) || '';
  t.assert(/Markdown to HTML/i.test(heading), `page heading is Markdown to HTML (got: "${heading.trim()}")`);
  t.note(`heading: ${heading.trim()}`);

  const convertBtn = t.page.getByRole('button', { name: /Convert to HTML/i });
  t.assert(await convertBtn.count() > 0, 'Convert to HTML button present');

  const textareaCount = await t.page.locator('textarea').count();
  t.assert(textareaCount > 0, `Markdown textarea present (count=${textareaCount})`);

  // Custom realistic customer input (NOT the Try-sample payload)
  const md = [
    '# Spring Release Notes',
    '',
    '## Highlights',
    '',
    'Version 2.4 ships **faster search** and a *calmer* inbox for every team.',
    '',
    'Read the [release announcement](https://example.org/releases/spring) before upgrading.',
    '',
    '- Dark mode for dashboards',
    '- Export reports to PDF',
    '- Fixes for `npm run build` on Windows',
    '',
    '> Tip: back up your workspace before you upgrade.',
    '',
    '```js',
    'const ready = true;',
    '```',
  ].join('\n');

  try {
    await t.fill('input', md);
  } catch {
    await t.fillFirstTextarea(md);
  }
  const filled = await t.page.locator('textarea').first().inputValue().catch(() => '');
  t.assert(filled.includes('Spring Release Notes'), 'custom Markdown entered into textarea');
  t.assert(filled.includes('**faster search**'), 'custom Markdown bold syntax present in textarea');
  t.note(`filled length: ${filled.length}`);

  // Run the tool the way a customer would
  await t.clickButton(/Convert to HTML/i);

  // waitSettled() can return early on placeholder output; poll until real HTML appears.
  let settled = { kind: 'timeout', output: '' };
  let output = '';
  for (let i = 0; i < 60; i++) {
    await t.page.waitForTimeout(500);
    const errNow = await t.errorText().catch(() => '');
    if (errNow) { settled = { kind: 'error', error: errNow }; break; }
    output = await t.outputText().catch(() => '');
    if (!output || output.includes('Enter input or click Try sample')) {
      const body = await t.page.evaluate(() => document.body.innerText || '').catch(() => '');
      // Only use body if output panel is still placeholder-ish; prefer output panel when it has converted tag.
      if (!output || output.includes('Enter input') || output.includes('Try sample')) output = body;
    }
    if (output && output.includes('<h1>Spring Release Notes</h1>')) {
      settled = { kind: 'output', output };
      break;
    }
  }
  t.note(`settled(custom poll): ${settled.kind} ${settled.kind === 'error' ? settled.error : ''}`);

  if (settled.kind === 'error') {
    t.assert(false, `tool error: ${settled.error}`);
    return;
  }

  if (!output || output.length < 10) {
    output = await t.page.evaluate(() => document.body.innerText || '').catch(() => '');
  }
  t.note(`output preview: ${(output || '').slice(0, 500).replace(/\n/g, ' | ')}`);

  t.assert(settled.kind === 'output', `produced output (settled=${settled.kind})`);
  t.assert(output.includes('<h1>Spring Release Notes</h1>'), 'output contains h1 from # heading');
  t.assert(output.includes('<h2>Highlights</h2>'), 'output contains h2 from ## heading');
  t.assert(output.includes('<strong>faster search</strong>'), 'output contains <strong> from **bold**');
  t.assert(output.includes('<em>calmer</em>'), 'output contains <em> from *italic*');
  t.assert(output.includes('<a href="https://example.org/releases/spring">release announcement</a>'), 'output contains anchor link from [text](url)');
  t.assert(output.includes('<li>Dark mode for dashboards</li>'), 'output contains list item 1');
  t.assert(output.includes('<li>Export reports to PDF</li>'), 'output contains list item 2');
  t.assert(output.includes('<code>npm run build</code>'), 'output contains inline <code> from backticks');
  t.assert(output.includes('<blockquote>Tip: back up your workspace before you upgrade.</blockquote>'), 'output contains blockquote');
  t.assert(output.includes('<pre><code>') && output.includes('const ready = true;'), 'output contains fenced code block');
  t.assert(output.includes('<p>Version 2.4 ships'), 'output contains paragraph <p>');
  t.assert(!output.includes('# Spring Release Notes'), 'output has raw Markdown heading syntax removed');

  // Download check: converted.html blob
  const clicked = await t.clickDownloadLink().catch(() => false);
  t.note(`download link clicked: ${clicked}`);
  const saved = await t.saveDownloads().catch(() => []);
  t.note(`saved downloads: ${JSON.stringify(saved)}`);
  if (saved.length > 0) {
    t.assert(saved.every((d) => d.bytes > 0), 'download(s) non-empty');
    let htmlContent = '';
    for (const d of saved) {
      const p = path.join(process.cwd(), '.scratch', 'downloads', 'markdown-to-html', d.name);
      try { htmlContent += fs.readFileSync(p, 'utf8') + '\n'; } catch {}
    }
    if (htmlContent) {
      t.assert(htmlContent.includes('<h1>Spring Release Notes</h1>'), 'downloaded .html contains h1 heading');
      t.assert(htmlContent.includes('<strong>faster search</strong>'), 'downloaded .html contains strong');
      t.assert(htmlContent.includes('<a href="https://example.org/releases/spring">release announcement</a>'), 'downloaded .html contains link');
      t.assert(htmlContent.includes('<li>Export reports to PDF</li>'), 'downloaded .html contains list item');
    } else {
      t.note('downloaded files not readable from expected path; relied on output text');
      t.assert(false, 'download captured but file not readable for semantic check');
    }
  } else {
    t.assert(false, 'expected a converted.html download link to capture');
  }

  const err = await t.errorText().catch(() => '');
  t.assert(!err, `no tool error shown${err ? `: ${err}` : ''}`);
}
