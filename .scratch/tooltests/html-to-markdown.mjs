import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();

  const heading = (await t.heading()) || '';
  t.assert(/HTML to Markdown/i.test(heading), `page heading is HTML to Markdown (got: "${heading.trim()}")`);
  t.note(`heading: ${heading.trim()}`);

  // Controls present: primary action + HTML textarea
  const convertBtn = t.page.getByRole('button', { name: /Convert to Markdown/i });
  t.assert(await convertBtn.count() > 0, 'Convert to Markdown button present');

  const textareaCount = await t.page.locator('textarea').count();
  t.assert(textareaCount > 0, `HTML textarea present (count=${textareaCount})`);

  // Custom realistic customer input (NOT the Try-sample payload)
  const html = [
    '<h2>Quarterly Update for Acme</h2>',
    '<p>Sales grew <strong>18 percent</strong> this quarter and the <em>new onboarding flow</em> shipped.</p>',
    '<p>Read the <a href="https://example.org/reports/q3">full Q3 report</a> or run <code>npm run build</code> locally.</p>',
    '<ul><li>Launch in Berlin</li><li>Hire two engineers</li></ul>'
  ].join('\n');

  try {
    await t.fill('input', html);
  } catch {
    await t.fillFirstTextarea(html);
  }
  const filled = await t.page.locator('textarea').first().inputValue().catch(() => '');
  t.assert(filled.includes('Quarterly Update for Acme'), 'custom HTML entered into textarea');
  t.note(`filled length: ${filled.length}`);

  // Run the tool the way a customer would
  await t.clickButton(/Convert to Markdown/i);
  // NOTE: harness waitSettled() returns immediately because [data-wb-output]
  // initially contains placeholder text. Poll ourselves until the real
  // converted markdown appears (or processing finishes / error shows).
  let settled = { kind: 'timeout', output: '' };
  let output = '';
  for (let i = 0; i < 60; i++) {
    await t.page.waitForTimeout(500);
    const errNow = await t.errorText().catch(() => '');
    if (errNow) { settled = { kind: 'error', error: errNow }; break; }
    output = await t.outputText().catch(() => '');
    if (!output || output.includes('Enter input or click Try sample')) {
      output = await t.page.evaluate(() => document.body.innerText || '').catch(() => '');
    }
    if (output && output.includes('## Quarterly Update for Acme')) {
      settled = { kind: 'output', output };
      break;
    }
    // continue waiting while still processing or placeholder shown
  }
  t.note(`settled(custom poll): ${settled.kind} ${settled.kind === 'error' ? settled.error : ''}`);

  if (settled.kind === 'error') {
    t.assert(false, `tool error: ${settled.error}`);
    return;
  }

  if (!output || output.length < 10) {
    output = await t.page.evaluate(() => document.body.innerText || '').catch(() => '');
  }
  t.note(`output preview: ${(output || '').slice(0, 300).replace(/\n/g, ' | ')}`);

  t.assert(settled.kind === 'output', `produced output (settled=${settled.kind})`);
  t.assert(output.includes('## Quarterly Update for Acme'), 'output contains markdown h2 heading');
  t.assert(output.includes('**18 percent**'), 'output contains bold markdown');
  t.assert(output.includes('*new onboarding flow*'), 'output contains italic markdown');
  t.assert(output.includes('[full Q3 report](https://example.org/reports/q3)'), 'output contains markdown link');
  t.assert(output.includes('`npm run build`'), 'output contains inline code markdown');
  t.assert(output.includes('- Launch in Berlin'), 'output contains markdown list item 1');
  t.assert(output.includes('- Hire two engineers'), 'output contains markdown list item 2');
  t.assert(!output.includes('<h2>') && !output.includes('<strong>'), 'output has HTML tags stripped');

  // Download check: click download link if present, verify non-empty .md content
  const clicked = await t.clickDownloadLink().catch(() => false);
  t.note(`download link clicked: ${clicked}`);
  const saved = await t.saveDownloads().catch(() => []);
  t.note(`saved downloads: ${JSON.stringify(saved)}`);
  if (saved.length > 0) {
    t.assert(saved.every((d) => d.bytes > 0), 'download(s) non-empty');
    // Read .md content from disk and verify semantically
    let mdContent = '';
    for (const d of saved) {
      const p = path.join(process.cwd(), '.scratch', 'downloads', 'html-to-markdown', d.name);
      try { mdContent += fs.readFileSync(p, 'utf8') + '\n'; } catch {}
    }
    if (mdContent) {
      t.assert(mdContent.includes('## Quarterly Update for Acme'), 'downloaded .md contains h2 heading');
      t.assert(mdContent.includes('[full Q3 report](https://example.org/reports/q3)'), 'downloaded .md contains link');
    } else {
      t.note('downloaded files not readable from expected path; relied on output text');
    }
  } else {
    t.note('no download captured (output-text assertions above are the verification)');
  }

  const err = await t.errorText().catch(() => '');
  t.assert(!err, `no tool error shown${err ? `: ${err}` : ''}`);
}
