import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  const { page } = t;

  async function bodyText() {
    return page.locator('body').innerText().catch(() => '');
  }
  async function allOutputText() {
    let out = '';
    try { out = await t.outputText(); } catch {}
    if (!out) {
      out = await page.locator('[data-wb-output]').first().innerText().catch(() => '');
    }
    if (!out) {
      // Fallback: textareas / pre blocks holding the extracted text
      out = await page.evaluate(() => {
        const tas = [...document.querySelectorAll('textarea')].map((e) => e.value || '');
        const pres = [...document.querySelectorAll('pre')].map((e) => e.textContent || '');
        return [...tas, ...pres].join('\n');
      }).catch(() => '');
    }
    return out || '';
  }

  // (1) Load + heading/controls
  await t.goto();
  const heading = (await t.heading()) || '';
  t.note(`heading: ${heading}`);
  t.assert(/Extract Text from PDF/i.test(heading), `heading is "Extract Text from PDF": "${heading.trim()}"`);

  const body0 = await bodyText();
  t.assert(/Choose PDF/.test(body0), 'Choose PDF control present');
  t.assert(/Extract Text/.test(body0), 'Extract Text action present on page');

  const fileCount = await page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, `file input present (count=${fileCount})`);

  const extractCount = await page.getByRole('button', { name: /Extract Text/i }).count().catch(() => 0);
  t.assert(extractCount > 0, 'Extract Text button present');

  // (2)+(3) PRIMARY custom use case: upload OUR OWN fixture sample.pdf (2 pages) and run
  await t.uploadFirst(['sample.pdf']);
  t.note('uploaded sample.pdf (custom fixture, not Try sample)');
  await page.waitForTimeout(800);
  const bodyAfterUpload = await bodyText();
  t.note(`after upload body snippet: ${bodyAfterUpload.replace(/\s+/g, ' ').slice(0, 300)}`);
  t.assert(/sample\.pdf/.test(bodyAfterUpload), 'uploaded file name sample.pdf shown after upload');

  await t.clickButton(/Extract Text/i);
  // NOTE: harness waitSettled() returns immediately on the placeholder
  // [data-wb-output] text ("Enter input or click Try sample..."), so poll
  // ourselves for the real extracted text / download link.
  let settledKind = 'timeout';
  {
    const deadline = Date.now() + 45000;
    while (Date.now() < deadline) {
      const e = await t.errorText().catch(() => '');
      if (e) { settledKind = 'error'; t.note(`poll error: ${e}`); break; }
      const txtNow = `${await allOutputText()} ${await bodyText()}`;
      if (/Scribbleminds sample page one/.test(txtNow)) { settledKind = 'output'; break; }
      const hasDl = await page.getByRole('link', { name: /Download/i }).count().catch(() => 0);
      if (hasDl > 0 && !/Enter input or click Try sample/i.test(await allOutputText())) { settledKind = 'output'; break; }
      await page.waitForTimeout(500);
    }
  }
  const settled = { kind: settledKind, output: await allOutputText() };
  t.note(`settled=${settled.kind} output=${(settled.output || '').slice(0, 300)}`);
  t.assert(settled.kind === 'output', `extraction settled as output (kind=${settled.kind})`);

  const err = await t.errorText().catch(() => '');
  t.assert(!err, `no tool error after extraction${err ? ': ' + err : ''}`);

  // (4) Semantic verification of on-page output
  const out = await allOutputText();
  const body = await bodyText();
  const combined = `${out}\n${body}`;
  t.note(`outputText: ${out.slice(0, 400)}`);
  t.assert(/Scribbleminds sample page one/.test(combined), 'output contains "Scribbleminds sample page one" (page 1)');
  t.assert(/Scribbleminds sample page two/.test(combined), 'output contains "Scribbleminds sample page two" (page 2)');
  t.assert(/Page 1/.test(combined), 'output has Page 1 marker');
  t.assert(/Page 2/.test(combined), 'output has Page 2 marker');
  // Code: "Extracted 8 words from 2 page(s)." (4 words x 2 pages)
  t.assert(/Extracted 8 words from 2 page/.test(combined), 'meta reports Extracted 8 words from 2 pages');

  // Download the .txt and verify semantics + non-empty
  const dlLinkCount = await page.getByRole('link', { name: /Download/i }).count().catch(() => 0);
  t.assert(dlLinkCount > 0, 'Download link present after extraction');
  const clicked = await t.clickDownloadLink(/Download/i);
  t.assert(clicked, 'Download link clicked');
  const dl = await t.saveDownloads();
  t.note(`downloads1: ${JSON.stringify(dl)}`);
  t.assert(dl.length > 0, 'download captured via clickDownloadLink+saveDownloads');
  const txt1 = dl.find((d) => d.name === 'sample.txt') || dl[0];
  if (txt1) {
    t.assert(txt1.name === 'sample.txt', `download named sample.txt (got ${txt1.name})`);
    t.assert(txt1.bytes > 0, `sample.txt non-empty (${txt1.bytes} bytes)`);
    const dest = path.join(process.cwd(), '.scratch', 'downloads', 'pdf-to-text', txt1.name);
    const content = fs.existsSync(dest) ? fs.readFileSync(dest, 'utf8') : '';
    t.note(`sample.txt content: ${content.slice(0, 300)}`);
    t.assert(/Scribbleminds sample page one/.test(content), 'sample.txt contains page-one text');
    t.assert(/Scribbleminds sample page two/.test(content), 'sample.txt contains page-two text');
    t.assert(/--- Page 1 ---/.test(content) && /--- Page 2 ---/.test(content), 'sample.txt has --- Page 1 --- and --- Page 2 --- markers');
  }

  // Second custom run with a DIFFERENT PDF to prove it's a real transform, not sample fixtures built-in
  await t.goto();
  const heading2 = (await t.heading()) || '';
  t.assert(/Extract Text from PDF/i.test(heading2), `second load heading ok: "${heading2.trim()}"`);
  await t.uploadFirst(['sample2.pdf']);
  t.note('uploaded sample2.pdf (second custom fixture)');
  await page.waitForTimeout(800);
  await t.clickButton(/Extract Text/i);
  let settled2Kind = 'timeout';
  {
    const deadline = Date.now() + 45000;
    while (Date.now() < deadline) {
      const e = await t.errorText().catch(() => '');
      if (e) { settled2Kind = 'error'; t.note(`poll2 error: ${e}`); break; }
      const txtNow = `${await allOutputText()} ${await bodyText()}`;
      if (/Second document page/.test(txtNow)) { settled2Kind = 'output'; break; }
      await page.waitForTimeout(500);
    }
  }
  const settled2 = { kind: settled2Kind, output: await allOutputText() };
  t.note(`settled2=${settled2.kind} output=${(settled2.output || '').slice(0, 300)}`);
  t.assert(settled2.kind === 'output', `second extraction settled as output (kind=${settled2.kind})`);

  const err2 = await t.errorText().catch(() => '');
  t.assert(!err2, `no tool error on second extraction${err2 ? ': ' + err2 : ''}`);

  const out2 = await allOutputText();
  const body2 = await bodyText();
  const combined2 = `${out2}\n${body2}`;
  t.assert(/Second document page/.test(combined2), 'second output contains "Second document page"');
  t.assert(!/Scribbleminds sample page one/.test(out2), 'second on-page output does not contain first PDF page-one text');

  await t.clickDownloadLink(/Download/i);
  const dl2 = await t.saveDownloads();
  t.note(`downloads2: ${JSON.stringify(dl2)}`);
  const txt2 = dl2.find((d) => d.name === 'sample2.txt');
  t.assert(!!txt2, 'sample2.txt download captured on second run');
  if (txt2) {
    t.assert(txt2.bytes > 0, `sample2.txt non-empty (${txt2.bytes} bytes)`);
    const dest2 = path.join(process.cwd(), '.scratch', 'downloads', 'pdf-to-text', txt2.name);
    const content2 = fs.existsSync(dest2) ? fs.readFileSync(dest2, 'utf8') : '';
    t.note(`sample2.txt content: ${content2.slice(0, 300)}`);
    t.assert(/Second document page/.test(content2), 'sample2.txt contains "Second document page"');
    t.assert(/--- Page 1 ---/.test(content2), 'sample2.txt has --- Page 1 --- marker');
  }
}
