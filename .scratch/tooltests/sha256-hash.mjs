import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  await t.page.waitForTimeout(800);

  const heading = (await t.heading() || '').trim();
  t.note(`heading: ${heading}`);
  t.assert(/SHA-256/i.test(heading), `heading mentions SHA-256: "${heading}"`);
  t.assert(/File Checksum|Checksum/i.test(heading), `heading mentions File Checksum: "${heading}"`);

  const bodyText = await t.page.locator('body').innerText();
  t.assert(/Choose a file to hash/i.test(bodyText), 'shows file-to-hash control label');
  t.assert(/paste text to hash|Or paste text/i.test(bodyText), 'shows paste-text control label');
  t.assert(/Hash algorithm/i.test(bodyText), 'shows Hash algorithm control label');
  const computeBtn = t.page.getByRole('button', { name: /Compute Hash/i });
  t.assert((await computeBtn.count()) > 0, 'Compute Hash button present');

  const controls = await t.page.evaluate(() =>
    [...document.querySelectorAll('[data-wb-field], textarea[name], input[name], select[name]')].map(
      (el) => `${el.name || el.getAttribute('data-wb-field') || '?'}:${el.tagName} type=${el.type || ''} val="${String(el.value || '').slice(0, 60)}"`,
    ),
  );
  t.note(`controls: ${controls.join(' | ')}`);
  t.assert(await t.page.locator('textarea[name="input"], input[name="input"]').count() > 0 || await t.page.locator('textarea').count() > 0, 'text input field present');
  t.assert(await t.page.locator('input[type="file"]').count() > 0, 'file input present');

  async function metaText() {
    return t.page.evaluate(() => {
      const el = document.querySelector('[data-wb-meta]');
      return el ? (el.textContent || '').trim() : '';
    }).catch(() => '');
  }
  async function waitForOutputContains(needle, label, timeoutMs = 15000) {
    const started = Date.now();
    let out = '';
    while (Date.now() - started < timeoutMs) {
      out = await t.outputText().catch(() => '');
      if (!out || out.length < 20) {
        // fallback to body text which may hold output on this workbench
        out = await t.page.locator('body').innerText().catch(() => out);
      }
      if (out.includes(needle)) break;
      const err = await t.errorText().catch(() => '');
      if (err && !out.includes(needle)) {
        // keep waiting a bit in case error is stale from initial empty mount
        if (Date.now() - started > 3000) {
          // only break early if error persists after a click
          // continue polling briefly
        }
      }
      await t.page.waitForTimeout(300);
    }
    t.note(`${label}: needleFound=${out.includes(needle)} meta="${await metaText()}" outputExcerpt="${out.slice(0, 600).replace(/\n/g, ' | ')}"`);
    return out;
  }

  // --- PRIMARY custom use case: hash a realistic invoice reference string ---
  const customText = 'Invoice INV-2026-1042 for Acme Studio LLC - USD 1849.00 paid 2026-12-11';
  const expectedHex = crypto.createHash('sha256').update(customText, 'utf8').digest('hex');
  const expectedBuf = crypto.createHash('sha256').update(customText, 'utf8').digest();
  const expectedB64 = expectedBuf.toString('base64');
  t.note(`customText="${customText}" expectedHex=${expectedHex} expectedB64=${expectedB64}`);

  try {
    await t.fill('input', customText);
  } catch (e) {
    t.note(`fill('input') failed (${e.message}), falling back to first textarea`);
    await t.fillFirstTextarea(customText);
  }
  await t.page.waitForTimeout(300);

  // verify field holds the custom value
  let fieldVal = '';
  try {
    fieldVal = await t.page.locator('textarea[name="input"], input[name="input"]').first().inputValue();
  } catch {
    fieldVal = await t.page.locator('textarea').first().inputValue().catch(() => '');
  }
  t.note(`input field value="${fieldVal}"`);
  t.assert(fieldVal === customText, `input field holds custom realistic text (got "${fieldVal}")`);

  // ensure SHA-256 algorithm selected (default, but set explicitly as a customer would)
  try {
    const algLoc = t.page.locator('select[name="algorithm"]').first();
    if (await algLoc.count()) {
      await algLoc.selectOption('SHA-256').catch(async () => { await t.fill('algorithm', 'SHA-256'); });
      const algVal = await algLoc.inputValue().catch(() => '');
      t.note(`algorithm value="${algVal}"`);
      t.assert(algVal === 'SHA-256' || algVal === '', `algorithm is SHA-256 (got "${algVal}")`);
    }
  } catch (e) {
    t.note(`algorithm select handling: ${e.message}`);
  }

  await t.clickButton(/Compute Hash/i);
  await t.page.waitForTimeout(400);
  const settled = await t.waitSettled(10000).catch(() => ({ kind: 'timeout' }));
  t.note(`settled1 kind=${settled.kind} error=${settled.error || ''}`);
  // waitSettled may return early due to prior output; poll specifically for expected hex
  const out1 = await waitForOutputContains(expectedHex, 'text hash');
  t.assert(out1.includes(expectedHex), `output contains correct SHA-256 hex for custom invoice text: ${expectedHex}`);
  t.assert(out1.includes(expectedB64), `output contains correct SHA-256 Base64: ${expectedB64}`);
  t.assert(/SHA-256 \(hex\)/i.test(out1), 'output labels SHA-256 (hex) line');
  t.assert(/SHA-256 \(Base64\)/i.test(out1), 'output labels SHA-256 (Base64) line');
  const meta1 = await metaText();
  t.note(`meta1="${meta1}"`);
  const err1 = await t.errorText().catch(() => '');
  t.assert(!err1, `no tool error after text hash${err1 ? `: ${err1}` : ''}`);

  // --- SECONDARY real use case: file checksum (verify a downloaded file, e.g. notes.txt) ---
  const txtPath = path.join(t.fixtures, 'notes.txt');
  const txtBuf = fs.readFileSync(txtPath);
  const fileHex = crypto.createHash('sha256').update(txtBuf).digest('hex');
  const fileB64 = crypto.createHash('sha256').update(txtBuf).digest().toString('base64');
  t.note(`file notes.txt bytes=${txtBuf.length} expectedHex=${fileHex} expectedB64=${fileB64}`);

  await t.uploadFirst(['notes.txt']);
  await t.page.waitForTimeout(600);
  await t.clickButton(/Compute Hash/i);
  await t.page.waitForTimeout(400);
  const out2 = await waitForOutputContains(fileHex, 'file hash', 15000);
  t.assert(out2.includes(fileHex), `output contains correct SHA-256 hex for notes.txt file: ${fileHex}`);
  t.assert(out2.includes(fileB64), `output contains correct SHA-256 Base64 for notes.txt: ${fileB64}`);
  const meta2 = await metaText();
  const body2 = await t.page.locator('body').innerText();
  t.note(`meta2="${meta2}"`);
  t.assert(/notes\.txt/i.test(meta2) || /notes\.txt/i.test(out2) || /notes\.txt/i.test(body2), 'file hash context mentions notes.txt in meta/output/page');
  t.assert(/SHA-256/i.test(meta2) || /SHA-256/i.test(out2), 'file hash meta/output mentions SHA-256');
  const err2 = await t.errorText().catch(() => '');
  t.assert(!err2, `no tool error after file hash${err2 ? `: ${err2}` : ''}`);

  const dl = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(dl)} outputPaths_checked_text_and_file`);
}
