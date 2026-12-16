import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

export default async function run(t) {
  await t.goto();
  const h = ((await t.heading()) || '').trim();
  t.note(`heading: ${h}`);
  t.assert(/markdown\s+to\s+pdf/i.test(h), `heading mentions Markdown to PDF: "${h}"`);

  const textareaCount = await t.page.locator('textarea[name="input"]').count();
  t.assert(textareaCount > 0, `textarea[name=input] (Markdown source) present (count=${textareaCount})`);

  const btnCount = await t.page.getByRole('button', { name: /Export PDF/i }).count();
  t.assert(btnCount > 0, `primary "Export PDF" button present (count=${btnCount})`);

  const labelText = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/Markdown source/i.test(labelText), 'page labels the Markdown source field');

  // PRIMARY custom use case: realistic project kickoff markdown typed by customer
  const custom = [
    '# Falcon Project Kickoff',
    '',
    '## Decisions and Dates',
    '- Launch date confirmed for March 15 2027',
    '- Budget approved at 42000 dollars for Q1',
    '- Priya Nair leads design QA and reviews',
    '',
    'The goal is to ship the **customer portal** beta to 250 pilot users without any server uploads.',
    '',
    '### Next Steps',
    'Draft the rollout checklist, confirm support hours, and schedule the weekly demo on Tuesdays.',
    'Contact sentinel: falcon-kickoff-2027@example.com.',
    '',
  ].join('\n');

  await t.fill('input', custom);
  await t.page.waitForTimeout(300);
  const filled = await t.page.locator('textarea[name="input"]').first().inputValue().catch(() => '');
  t.assert(filled.includes('Falcon Project Kickoff'), 'custom Markdown entered in textarea');
  t.assert(filled.includes('Launch date confirmed for March 15 2027'), 'custom list item entered in textarea');

  // Run the way a customer would
  await t.clickButton(/Export PDF/);
  const settled = await t.waitSettled(30000);
  t.note(`settled: ${settled.kind} output=${(settled.output || '').slice(0, 300)}`);

  const err = typeof t.errorText === 'function' ? await t.errorText().catch(() => '') : '';
  t.assert(!err, `no tool error after Export PDF${err ? ': ' + err : ''}`);
  t.assert(settled.kind === 'output', 'produced output/download after Export PDF');

  let out = (settled.output || await t.page.locator('[data-wb-output]').first().innerText().catch(() => '') || '').trim();
  // Meta may render outside [data-wb-output] or a beat later; poll body text briefly
  let bodyAfter = '';
  for (let i = 0; i < 10; i++) {
    bodyAfter = await t.page.locator('body').innerText().catch(() => '');
    if (/Rendered\s+\d+\s+page\(s\)/i.test(bodyAfter)) break;
    await t.page.waitForTimeout(400);
  }
  const metaMatch = bodyAfter.match(/Rendered\s+\d+\s+page\(s\)[^\n]*/i);
  t.note(`output: ${out.replace(/\n/g, ' | ')}`);
  t.note(`body meta match: ${metaMatch ? metaMatch[0] : '(none)'} bodyAround=${(bodyAfter.match(/.{0,80}Rendered.{0,120}/s)?.[0] || '').replace(/\n/g, ' | ')}`);
  if (metaMatch) out = metaMatch[0];
  t.assert(/Rendered\s+\d+\s+page\(s\)/i.test(out) || /Rendered\s+\d+\s+page\(s\)/i.test(bodyAfter), `output meta reports rendered pages: "${out.slice(0, 120)}"`);

  // Capture download via harness (auto-download or link click)
  const clicked = await t.clickDownloadLink();
  t.note(`clickDownloadLink returned: ${clicked}`);
  const saved = await t.saveDownloads();
  t.note(`saved downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, 'download captured via clickDownloadLink/saveDownloads');
  if (saved.length) {
    t.assert(saved[0].bytes > 500, `download non-empty (${saved[0].bytes} bytes)`);
    t.assert(saved[0].magic === 'pdf', `download magic is pdf (got ${saved[0].magic}, name=${saved[0].name})`);
    t.assert(/markdown\.pdf$/i.test(saved[0].name), `download filename is markdown.pdf (got ${saved[0].name})`);

    // Semantic check: pdf-lib compresses streams (FlateDecode) and hex-encodes Tj text.
    // Inflate every stream and decode <hex> Tj strings back to plain text.
    try {
      const filePath = path.join(process.cwd(), '.scratch', 'downloads', 'markdown-to-pdf', saved[0].name);
      const buf = fs.readFileSync(filePath);
      let inflated = '';
      let pos = 0;
      while (true) {
        const sIdx = buf.indexOf('stream', pos);
        if (sIdx < 0) break;
        let start = sIdx + 6;
        if (buf[start] === 13) start++;
        if (buf[start] === 10) start++;
        const eIdx = buf.indexOf('endstream', start);
        if (eIdx < 0) break;
        let rawStream = buf.subarray(start, eIdx);
        // trim trailing newline before endstream
        while (rawStream.length && (rawStream[rawStream.length - 1] === 10 || rawStream[rawStream.length - 1] === 13)) rawStream = rawStream.subarray(0, rawStream.length - 1);
        try { inflated += zlib.inflateSync(rawStream).toString('latin1') + '\n'; } catch { /* not flate */ }
        pos = eIdx + 9;
      }
      let decoded = '';
      for (const m of inflated.matchAll(/<([0-9A-Fa-f\s]+)>\s*Tj/g)) {
        const hex = m[1].replace(/\s/g, '');
        for (let i = 0; i + 1 < hex.length; i += 2) decoded += String.fromCharCode(parseInt(hex.slice(i, i + 2), 16));
        decoded += '\n';
      }
      t.note(`decoded PDF text: ${decoded.replace(/\n/g, ' | ')}`);
      const text = buf.toString('latin1') + '\n' + inflated + '\n' + decoded;
      t.assert(text.startsWith('%PDF'), 'PDF file starts with %PDF header');
      t.assert(decoded.includes('Falcon Project Kickoff'), 'PDF content contains heading text "Falcon Project Kickoff" (without #)');
      t.assert(decoded.includes('Launch date confirmed for March 15 2027'), 'PDF content contains custom bullet text with exact date');
      t.assert(decoded.includes('customer portal'), 'PDF content contains bold paragraph text with ** markers stripped');
      t.assert(decoded.includes('falcon-kickoff-2027@example.com'), 'PDF content contains sentinel contact line');
      t.assert(!decoded.includes('# Falcon Project Kickoff'), 'PDF content does not retain raw "# " heading marker');
    } catch (e) {
      t.note(`semantic PDF read failed: ${e.message}`);
      t.assert(false, `could not read/verify PDF content: ${e.message}`);
    }
  }
}
