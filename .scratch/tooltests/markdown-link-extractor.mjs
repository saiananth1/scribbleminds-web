import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();

  const heading = (await t.heading()) || '';
  t.assert(/Markdown Link Extractor/i.test(heading), `page heading is Markdown Link Extractor (got: "${heading.trim()}")`);
  t.note(`heading: ${heading.trim()}`);

  const extractBtn = t.page.getByRole('button', { name: /Extract Links/i });
  t.assert(await extractBtn.count() > 0, `'Extract Links' button present`);

  const textareaCount = await t.page.locator('textarea').count();
  t.assert(textareaCount > 0, `Markdown source textarea present (count=${textareaCount})`);
  const namedInput = await t.page.locator('textarea[name="input"]').count();
  t.assert(namedInput > 0, `textarea[name="input"] present (count=${namedInput})`);

  // Custom realistic customer input (NOT the Try-sample payload).
  // Four http/https links with unique labels/URLs + one relative link that
  // the http(s)-only extractor must ignore.
  const md = [
    '# Team Handbook',
    '',
    'Welcome to the handbook. Start with the [Getting Started Guide](https://handbook.ourteam.example/getting-started) and then read the [Release Notes](http://handbook.ourteam.example/releases/v42).',
    '',
    'For help, see the [Support Portal](https://support.ourteam.example/tickets) or check the [Status Page](https://status.ourteam.example/incidents).',
    '',
    'A relative reference like [Local Checklist](/checklists/onboarding) is not an http link.',
  ].join('\n');

  try {
    await t.fill('input', md);
  } catch {
    await t.fillFirstTextarea(md);
  }
  const filled = await t.page.locator('textarea').first().inputValue().catch(() => '');
  t.assert(filled.includes('Getting Started Guide'), 'custom Markdown entered into textarea');
  t.assert(filled.includes('https://handbook.ourteam.example/getting-started'), 'custom https URL present in textarea');
  t.assert(filled.includes('[Local Checklist](/checklists/onboarding)'), 'custom relative link present in textarea');
  t.note(`filled length: ${filled.length}`);

  // Run the tool the way a customer would
  await t.clickButton(/Extract Links/i);

  // waitSettled() can false-positive on placeholder/default output —
  // poll until output reflects OUR custom input (arrow format).
  const expectedLines = [
    'Getting Started Guide -> https://handbook.ourteam.example/getting-started',
    'Release Notes -> http://handbook.ourteam.example/releases/v42',
    'Support Portal -> https://support.ourteam.example/tickets',
    'Status Page -> https://status.ourteam.example/incidents',
  ];
  let output = '';
  let combined = '';
  let settledError = '';
  for (let i = 0; i < 60; i++) {
    await t.page.waitForTimeout(500);
    settledError = await t.errorText().catch(() => '');
    if (settledError) break;
    output = await t.outputText().catch(() => '');
    const body = await t.page.evaluate(() => document.body.innerText || '').catch(() => '');
    combined = `${output}\n${body}`;
    if (combined.includes(expectedLines[0]) && combined.includes(expectedLines[3])) break;
  }
  t.note(`poll error: ${settledError || '(none)'}`);
  t.note(`output preview: ${(output || '').slice(0, 800).replace(/\n/g, ' | ')}`);
  t.note(`combined preview: ${(combined || '').slice(0, 1200).replace(/\n/g, ' | ')}`);

  if (settledError) {
    t.assert(false, `tool error: ${settledError}`);
    return;
  }

  const haystack = combined || output;
  t.assert(!!output && !/Enter input or click Try sample/i.test(output), 'produced output (not placeholder/default)');
  for (const line of expectedLines) {
    t.assert(haystack.includes(line), `output contains "${line}"`);
  }
  // Meta count: implementation returns "4 Markdown link(s)"
  t.assert(/4 Markdown link\(s\)/.test(haystack), 'output/meta reports 4 Markdown link(s)');
  // Relative (non-http) link must not be extracted as an arrow pair.
  // Check the output panel specifically (body search could be polluted).
  const outputHaystack = output || haystack;
  t.assert(!outputHaystack.includes('Local Checklist -> /checklists/onboarding'), 'relative /checklists/onboarding link NOT extracted');
  t.assert(!outputHaystack.includes('[Local Checklist]('), 'raw Markdown syntax for relative link NOT in output panel');
  // Raw markdown-link syntax for extracted links should be transformed, not echoed verbatim in output panel
  t.assert(!outputHaystack.includes('[Getting Started Guide](https://'), 'output uses Label -> URL format (raw markdown removed)');

  // Download check if the workbench offers one (alternative result path).
  const clicked = await t.clickDownloadLink().catch(() => false);
  t.note(`download link clicked: ${clicked}`);
  const saved = await t.saveDownloads().catch(() => []);
  t.note(`saved downloads: ${JSON.stringify(saved)}`);
  if (saved.length > 0) {
    t.assert(saved.every((d) => d.bytes > 0), 'download(s) non-empty');
    let content = '';
    for (const d of saved) {
      const p = path.join(process.cwd(), '.scratch', 'downloads', 'markdown-link-extractor', d.name);
      try { content += fs.readFileSync(p, 'utf8') + '\n'; } catch {}
    }
    if (content) {
      t.assert(content.includes('Getting Started Guide'), 'downloaded file contains Getting Started Guide label');
      t.assert(content.includes('https://handbook.ourteam.example/getting-started'), 'downloaded file contains getting-started URL');
      t.assert(content.includes('https://status.ourteam.example/incidents'), 'downloaded file contains status URL');
    } else {
      t.note('downloaded files not readable from expected path; relied on output text assertions');
    }
  } else {
    t.note('no download captured; output-text assertions above are the primary evidence');
  }

  const err = await t.errorText().catch(() => '');
  t.assert(!err, `no tool error shown${err ? `: ${err}` : ''}`);
}
