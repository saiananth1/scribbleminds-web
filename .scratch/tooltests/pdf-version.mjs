import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  async function combinedText() {
    const out = await t.outputText().catch(() => '');
    const body = await t.page.evaluate(() => document.body?.innerText || '').catch(() => '');
    return { out, body, combined: `${out}\n${body}` };
  }

  async function pollFor(needles, timeoutMs = 45000) {
    const deadline = Date.now() + timeoutMs;
    let last = { out: '', body: '', combined: '' };
    let err = '';
    while (Date.now() < deadline) {
      const snap = await combinedText();
      last = snap;
      err = await t.errorText().catch(() => '');
      if (err) return { ...snap, err, ok: false };
      // Require ALL needles in the combined output; placeholder copy has none of the row values
      if (needles.every((n) => n.test(snap.combined))) return { ...snap, err, ok: true };
      await t.page.waitForTimeout(500);
    }
    return { ...last, err, ok: false };
  }

  // (1) Open page, verify heading + controls
  await t.goto();
  await t.page.waitForTimeout(1000);
  const heading = (await t.heading()) || '';
  t.note(`heading: ${heading.trim()}`);
  t.assert(/pdf version/i.test(heading), `heading is PDF Version (got: "${heading.trim()}")`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, `file upload control present (count=${fileCount})`);

  // Primary button is labelled "PDF Version" per registry action
  const btnCount = await t.page.getByRole('button', { name: /^PDF Version$/i }).count();
  t.note(`primary "PDF Version" button count=${btnCount}`);
  t.assert(btnCount > 0, `primary PDF Version button present (count=${btnCount})`);

  const body0 = await t.page.evaluate(() => document.body?.innerText || '').catch(() => '');
  t.assert(/Choose|PDF Version Checker|file/i.test(body0), 'page shows file-choice / checker copy');

  // (2)+(3) PRIMARY custom use case: upload our own sample2.pdf (PDF-1.4, 1 page, 594 bytes)
  // This is NOT Try-sample; expected values computed from the fixture on disk.
  const fixture2 = path.join(t.fixtures, 'sample2.pdf');
  const bytes2 = fs.statSync(fixture2).size;
  const kb2 = (bytes2 / 1024).toFixed(1);
  const head2 = fs.readFileSync(fixture2).subarray(0, 32).toString('latin1');
  const verMatch = /%PDF-(\d+\.\d+)/.exec(head2);
  const expectedVer = verMatch ? verMatch[1] : '1.4';
  t.note(`custom fixture sample2.pdf bytes=${bytes2} kb=${kb2} version=${expectedVer} head=${JSON.stringify(head2.slice(0, 16))}`);
  t.assert(expectedVer === '1.4', `fixture header is PDF-1.4 (got ${expectedVer})`);

  await t.uploadFirst(['sample2.pdf']);
  await t.page.waitForTimeout(800);

  try {
    await t.clickButton(/^PDF Version$/i);
    t.note('clicked primary PDF Version button');
  } catch (e) {
    t.note(`primary button click failed (may auto-run on upload): ${String(e).slice(0, 200)}`);
    // Fallback: click any button matching PDF Version
    await t.page.getByRole('button', { name: /PDF Version/i }).first().click().catch(() => {});
  }

  // Poll until output reflects OUR custom input (1.4, 1 page, 0.6 KB), not placeholder
  const verEsc = expectedVer.replace(/\./g, '\\.');
  const first = await pollFor([
    /PDF version \(header\)/i,
    new RegExp(verEsc),
    /Has EOF marker/i,
    /Encrypted/i,
    new RegExp(kb2.replace(/\./g, '\\.')),
  ]);
  t.note(`first poll ok=${first.ok} err=${first.err || '(none)'} output[:800]=${(first.out || '').slice(0, 800)}`);
  t.assert(!first.err, `no tool error for sample2.pdf${first.err ? `: ${first.err}` : ''}`);
  t.assert(first.ok, 'poll found PDF-version rows for sample2.pdf (1.4, KB size)');
  t.assert(/PDF 1\.4/.test(first.combined) || /PDF version \(header\)[^\n]*1\.4/.test(first.combined), 'meta/output reports PDF 1.4 for sample2.pdf');
  t.assert(/PDF version \(header\)/i.test(first.combined), 'output contains "PDF version (header)" row');
  t.assert(/Pages\s*\n?\s*1\b/.test(first.combined) || /Pages[^\n]*\b1\b/.test(first.combined), 'output reports Pages = 1 for sample2.pdf (custom 1-page fixture)');
  t.assert(first.combined.includes(`${kb2} KB`), `output file size matches fixture (${kb2} KB)`);
  t.assert(/Encrypted[^\n]*\bno\b/i.test(first.combined), 'output reports Encrypted = no for plain fixture');
  t.assert(/Has EOF marker[^\n]*\byes\b/i.test(first.combined), 'output reports Has EOF marker = yes');
  t.assert(/Linearized \/ fast web view/i.test(first.combined), 'output contains Linearized / fast web view row');
  t.assert(/File size/i.test(first.combined), 'output contains File size row');

  // Report tool: no download expected. Verify only if one appeared.
  const dls = await t.saveDownloads().catch(() => []);
  if (dls && dls.length) {
    t.note(`downloads captured: ${JSON.stringify(dls)}`);
    t.assert(dls.every((d) => d.bytes > 0), 'any captured download is non-empty');
  } else {
    t.note('no download expected for version report; verified via output text');
  }

  // (4b) Differentiate with a second custom file: sample.pdf is 2 pages, 885 bytes (0.9 KB).
  // If output still said 1 page / 0.6 KB it would be stale/default — this proves real transformation.
  const fixture1 = path.join(t.fixtures, 'sample.pdf');
  const bytes1 = fs.statSync(fixture1).size;
  const kb1 = (bytes1 / 1024).toFixed(1);
  t.note(`second fixture sample.pdf bytes=${bytes1} kb=${kb1}`);

  await t.goto();
  await t.page.waitForTimeout(1000);
  const h2 = (await t.heading()) || '';
  t.assert(/pdf version/i.test(h2), `heading present on reload: "${h2.trim()}"`);
  await t.uploadFirst(['sample.pdf']);
  await t.page.waitForTimeout(800);
  try { await t.clickButton(/^PDF Version$/i); } catch { await t.page.getByRole('button', { name: /PDF Version/i }).first().click().catch(() => {}); }

  const second = await pollFor([
    /PDF version \(header\)/i,
    /1\.4/,
    /Has EOF marker/i,
    new RegExp(kb1.replace(/\./g, '\\.')),
  ]);
  t.note(`second poll ok=${second.ok} err=${second.err || '(none)'} output[:800]=${(second.out || '').slice(0, 800)}`);
  t.assert(!second.err, `no tool error for sample.pdf${second.err ? `: ${second.err}` : ''}`);
  t.assert(second.ok, 'poll found PDF-version rows for sample.pdf');
  t.assert(/Pages\s*\n?\s*2\b/.test(second.combined) || /Pages[^\n]*\b2\b/.test(second.combined), 'output reports Pages = 2 for sample.pdf (differentiates from 1-page fixture)');
  t.assert(second.combined.includes(`${kb1} KB`), `output file size matches sample.pdf (${kb1} KB)`);
  t.assert(/PDF version \(header\)[^\n]*1\.4/.test(second.combined) || /PDF 1\.4/.test(second.combined), 'output still reports PDF 1.4 header for sample.pdf');
}
