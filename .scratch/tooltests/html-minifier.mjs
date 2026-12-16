import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();

  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(/html/i.test(h), `heading mentions HTML (got: ${h})`);
  t.assert(/minif/i.test(h), `heading mentions Minifier (got: ${h})`);

  // Controls present
  const textareaCount = await t.page.locator('textarea[name="input"]').count();
  t.assert(textareaCount > 0, 'textarea[name=input] present');

  const minifyBtn = t.page.getByRole('button', { name: /Minify HTML/i });
  t.assert((await minifyBtn.count()) > 0, 'Minify HTML primary button present');

  const bodyBefore = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/HTML markup/i.test(bodyBefore), 'HTML markup label visible');
  t.note(`body snippet: ${bodyBefore.slice(0, 300).replace(/\s+/g, ' ')}`);

  // PRIMARY custom use case — own realistic HTML, not Try sample
  const marker = 'Acme Widgets';
  const customHtml = [
    '<!-- Acme banner v3 DO_NOT_KEEP -->',
    '<div class="hero"   id="acme-hero">',
    '  <h1>  Acme Widgets   Sale </h1>',
    '  <p>Quality   gadgets',
    '     shipped fast since 1999.</p>',
    '  <ul>',
    '    <li>Free shipping</li>',
    '    <li>Two-year warranty</li>',
    '  </ul>',
    '</div>'
  ].join('\n');

  await t.fill('input', customHtml);

  // Verify the textarea actually holds our input
  const filled = await t.page.locator('textarea[name="input"]').first().inputValue().catch(() => '');
  t.assert(filled.includes(marker), 'textarea filled with custom Acme HTML');
  t.assert(filled.includes('DO_NOT_KEEP'), 'textarea contains custom comment before minify');

  await t.clickButton(/Minify HTML/i);

  // Poll until output reflects OUR custom input (waitSettled can false-positive on placeholder)
  let out = '';
  let body = '';
  for (let i = 0; i < 40; i++) {
    out = await t.outputText();
    body = await t.page.locator('body').innerText().catch(() => '');
    if (out && out.includes(marker)) break;
    // Some workbenches render code output outside [data-wb-output]; keep polling on body too
    if (body && body.includes(marker) && body.includes('Quality gadgets')) {
      // one more check for outputText after short settle
      await t.page.waitForTimeout(300);
      out = await t.outputText();
      if (out && out.includes(marker)) break;
    }
    await t.page.waitForTimeout(500);
  }
  t.note(`outputText (${out.length} chars): ${out.slice(0, 500)}`);
  if (!out && body) t.note(`body fallback len=${body.length} includesMarker=${body.includes(marker)}`);

  // If outputText container is empty but body has result, use body region containing marker as evidence source
  const evidence = out && out.includes(marker) ? out : body;

  // Semantic assertions on correctly transformed value
  t.assert(evidence.includes(marker), 'output contains custom heading text Acme Widgets');
  t.assert(evidence.includes('Quality gadgets shipped fast since 1999.'), 'output collapses multiple spaces/newlines in paragraph to single spaces');
  t.assert(evidence.includes('<div class="hero" id="acme-hero">'), 'output collapses extra spaces inside div tag to single spaces');
  t.assert(evidence.includes('<li>Free shipping</li>'), 'output contains minified list item');
  t.assert(!evidence.includes('DO_NOT_KEEP'), 'output strips HTML comment marker DO_NOT_KEEP');
  t.assert(!evidence.includes('Acme banner v3'), 'output strips HTML comment text');
  // Inter-tag whitespace removed: the minified chunk should appear contiguous, no newline+spaces between tags
  t.assert(evidence.includes('</h1><p>') || evidence.includes('</h1> <p>') || out.includes('</h1><p>'), 'output removes inter-tag whitespace between </h1> and <p>');
  t.assert(!/\n\s+<h1>/.test(out || evidence), 'output has no newline+indent before <h1>');
  t.assert((out || evidence).length < customHtml.length, `minified output shorter than input (${(out || evidence).length} < ${customHtml.length})`);

  // Meta line if present in output container
  const metaText = out || body;
  if (/Minified/i.test(metaText)) {
    t.assert(/Minified\s+\d+\s*→\s*\d+\s*chars/i.test(metaText), 'meta reports Minified X -> Y chars');
  } else {
    t.note('no Minified meta line found in output/body');
  }

  // Optional download verification — only assert if a download actually occurs
  let downloaded = [];
  try {
    const clicked = await t.clickDownloadLink();
    t.note(`clickDownloadLink returned: ${clicked}`);
    if (clicked) {
      await t.page.waitForTimeout(1000);
      downloaded = await t.saveDownloads();
      t.note(`downloads: ${JSON.stringify(downloaded)}`);
      if (downloaded.length > 0) {
        t.assert(downloaded.every((d) => d.bytes > 0), 'download(s) non-empty when present');
        const dir = path.join(process.cwd(), '.scratch', 'downloads', 'html-minifier');
        for (const d of downloaded) {
          const fp = path.join(dir, d.name);
          if (fs.existsSync(fp)) {
            const content = fs.readFileSync(fp, 'utf8');
            t.note(`download ${d.name} (${d.bytes}b magic=${d.magic}) head: ${content.slice(0, 300)}`);
            // Text download: should contain transformed marker, not comment
            if (/acme|html|txt/i.test(content) || content.includes('<')) {
              t.assert(content.includes(marker), 'downloaded file contains Acme Widgets');
              t.assert(!content.includes('DO_NOT_KEEP'), 'downloaded file strips comment');
            }
          }
        }
      }
    }
  } catch (e) {
    t.note(`download attempt error (non-fatal if output passed): ${String(e).slice(0, 200)}`);
  }

  const err = await t.errorText();
  t.assert(!err, `no tool error shown${err ? ': ' + err : ''}`);
}
