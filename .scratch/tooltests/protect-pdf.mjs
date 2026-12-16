import fs from 'node:fs';
import path from 'node:path';

const BASE = 'http://127.0.0.1:4361';
const PASSWORD = 'HarborVault-7741!';
const WRONG = 'WrongGuess-0000!';
const MARKER = 'Harbor Ledger 7741 Confidential';

function writePdf(filePath, pagesText) {
  const objects = [];
  const add = (body) => { objects.push(body); return objects.length; };
  const pageIds = [];
  const contentIds = [];
  let nextId = 4;
  for (let i = 0; i < pagesText.length; i++) { pageIds.push(nextId++); contentIds.push(nextId++); }
  add(`<< /Type /Catalog /Pages 2 0 R >>`);
  add(`<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pagesText.length} >>`);
  add(`<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>`);
  pagesText.forEach((text, i) => {
    add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents ${contentIds[i]} 0 R /Resources << /Font << /F1 3 0 R >> >> >>`);
    const safe = text.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
    const stream = `BT /F1 22 Tf 56 760 Td (${safe}) Tj ET`;
    add(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
  });
  let out = '%PDF-1.4\n';
  const offsets = [0];
  objects.forEach((body, i) => {
    offsets.push(Buffer.byteLength(out));
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xrefPos = Buffer.byteLength(out);
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) out += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF`;
  fs.writeFileSync(filePath, out);
  return Buffer.byteLength(out);
}

export default async function run(t) {
  const page = t.page;

  async function fillNamed(name, value) {
    const loc = page.locator(`input[name="${name}"], textarea[name="${name}"]`).first();
    const cnt = await loc.count().catch(() => 0);
    t.assert(cnt > 0, `field name=${name} present`);
    await loc.fill(String(value), { timeout: 8000 });
    const val = await loc.inputValue().catch(() => '');
    t.assert(val === value, `field ${name} holds custom value`);
    return val;
  }

  async function waitForBody(pattern, label, timeoutMs = 25000) {
    const start = Date.now();
    let txt = '';
    let found = false;
    while (Date.now() - start < timeoutMs) {
      txt = (await page.locator('body').innerText().catch(() => '')) || '';
      if (pattern.test(txt)) { found = true; break; }
      await page.waitForTimeout(400);
    }
    t.assert(found, label);
    if (!found) t.note(`body tail: ${txt.slice(-500).replace(/\n+/g, ' | ')}`);
    return found;
  }

  async function pollResult(label, timeoutMs = 60000) {
    const start = Date.now();
    let info = { links: [], err: '', body: '' };
    while (Date.now() - start < timeoutMs) {
      info = await page.evaluate(() => {
        const errEl = document.querySelector('[data-error]');
        const alertEl = document.querySelector('[role="alert"]');
        const err = [errEl ? (errEl.textContent || '').trim() : '', alertEl && alertEl.offsetParent !== null ? (alertEl.textContent || '').trim() : ''].filter(Boolean).join(' | ');
        const links = [];
        for (const a of document.querySelectorAll('a[download]')) {
          if (a.offsetParent !== null || a.hasAttribute('download')) {
            const txt = (a.textContent || '').trim();
            if (/download/i.test(txt) || /download/i.test(a.getAttribute('aria-label') || '')) {
              links.push({ text: txt, download: a.getAttribute('download') || '', href: (a.getAttribute('href') || '').slice(0, 40) });
            }
          }
        }
        // dedupe
        const uniq = [...new Map(links.map((l) => [l.download + l.href, l])).values()];
        return { links: uniq, err, body: document.body ? document.body.innerText : '' };
      }).catch(() => ({ links: [], err: '', body: '' }));
      if (info.links.length) break;
      if (info.err && /password|correct|invalid|wrong|could not|match/i.test(info.err)) break;
      await page.waitForTimeout(500);
    }
    t.note(`${label} poll: links=${JSON.stringify(info.links)} err=${String(info.err).slice(0, 250)}`);
    return info;
  }

  async function waitRunEnabled(label) {
    const start = Date.now();
    let enabled = false;
    while (Date.now() - start < 20000) {
      const btn = page.locator('button[data-run], button[data-wb-run]').first();
      if ((await btn.count().catch(() => 0)) > 0) {
        enabled = await btn.isEnabled().catch(() => false);
        if (enabled) break;
      } else {
        // fall back to role button
        const rb = page.getByRole('button', { name: /Protect PDF|Unlock PDF/i }).first();
        enabled = await rb.isEnabled().catch(() => false);
        if (enabled) break;
      }
      await page.waitForTimeout(400);
    }
    t.note(`${label} run enabled=${enabled}`);
    t.assert(enabled, `${label}: primary run button enabled`);
    return enabled;
  }

  // ---- (1) Page loads with right heading/controls ----
  await t.goto();
  await page.waitForTimeout(800);
  const heading = ((await t.heading()) || '').trim();
  t.note(`heading: ${heading}`);
  t.assert(/Password Protect PDF/i.test(heading), `heading is Password Protect PDF (got "${heading}")`);

  const body0 = await page.locator('body').innerText().catch(() => '');
  t.note(`body0: ${body0.slice(0, 700).replace(/\n+/g, ' | ')}`);
  // Workflow page: step 1 is upload only; password fields + Protect button appear after a file is chosen (verified below).
  t.assert(/CHOOSE PDF|Choose PDF/i.test(body0), 'upload/choose PDF control visible on initial page');
  t.assert(/One PDF up to 10 MB and 100 pages/i.test(body0), 'initial page states PDF limit (10 MB / 100 pages)');
  const fileCount = await page.locator('input[type="file"]').count();
  t.assert(fileCount >= 1, `file input present (found ${fileCount})`);
  t.assert((await page.locator('input[name="password"]').count()) >= 1, 'password input (name=password) present in DOM');
  t.assert((await page.locator('input[name="confirm-password"]').count()) >= 1, 'confirm-password input present in DOM');

  // ---- (2) OWN realistic input: custom 2-page PDF with distinctive marker ----
  const customName = 'custom-protect-qa-7741.pdf';
  const customPath = path.join(t.fixtures, customName);
  const inBytes = writePdf(customPath, [
    `${MARKER} Page One`,
    `${MARKER} Page Two`,
  ]);
  t.note(`custom pdf: ${customPath} bytes=${inBytes}`);
  t.assert(inBytes > 500, `custom pdf plausible size (${inBytes})`);
  t.assert(fs.readFileSync(customPath).subarray(0, 4).toString() === '%PDF', 'custom input is a real PDF (%PDF magic)');
  t.assert(fs.readFileSync(customPath).toString('latin1').includes(MARKER), 'custom input contains marker text in plaintext');

  await t.uploadFirst([customPath]);
  await waitForBody(new RegExp(customName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), 'uploaded custom filename shown in workspace');
  // After upload the workflow reveals the password step:
  await waitForBody(/Open password/i, 'Open password label visible after upload');
  await waitForBody(/Confirm password/i, 'Confirm password label visible after upload');
  const protectBtnCount = await page.getByRole('button', { name: 'Protect PDF', exact: true }).count().catch(() => 0);
  t.assert(protectBtnCount >= 1, `Protect PDF primary button present after upload (count ${protectBtnCount})`);

  // ---- Customer mistake first: mismatched confirmation must be rejected ----
  await fillNamed('password', PASSWORD);
  await fillNamed('confirm-password', 'HarborVault-9999-mismatch');
  await t.clickButton(/Protect PDF/i);
  await waitForBody(/Passwords do not match/i, 'mismatched confirm shows "Passwords do not match" error');
  const dlAfterMismatch = await page.evaluate(() => [...document.querySelectorAll('a[download]')].filter((a) => /download/i.test(a.textContent || '')).length).catch(() => 0);
  t.assert(dlAfterMismatch === 0, `no download link after mismatched passwords (found ${dlAfterMismatch})`);
  const errMismatch = await t.errorText().catch(() => '');
  t.note(`mismatch errorText: ${errMismatch.slice(0, 200)}`);

  // Correct the confirmation (customer flow, file must be retained)
  await fillNamed('confirm-password', PASSWORD);
  t.assert((await page.locator('input[name="password"]').inputValue().catch(() => '')) === PASSWORD, 'password field still holds custom password after correction');
  await waitForBody(new RegExp(customName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), 'custom file still present after correcting confirmation');
  await waitRunEnabled('protect');

  // ---- (3) Run the way a customer would ----
  await t.clickButton(/Protect PDF/i);
  const info = await pollResult('protect', 90000);
  t.assert(info.links.length > 0, `protect produced a download link (links=${JSON.stringify(info.links)})`);
  const bodyAfter = await page.locator('body').innerText().catch(() => '');
  t.note(`body after protect: ${bodyAfter.slice(0, 900).replace(/\n+/g, ' | ')}`);
  t.assert(/custom-protect-qa-7741-protected\.pdf/.test(bodyAfter) || /Done|protected/i.test(bodyAfter), 'result area reflects protected custom file / Done state');

  // ---- (4) Verify download semantically ----
  const clicked = await t.clickDownloadLink(/Download PDF/i);
  // clickDownloadLink with regex fallback if needed
  let didClick = clicked;
  if (!didClick) {
    try { await t.clickDownloadLink(/Download/i); didClick = true; } catch {}
  }
  t.assert(didClick, 'clicked Download PDF link');
  await page.waitForTimeout(1200);
  let saved = await t.saveDownloads();
  t.note(`saved after protect: ${JSON.stringify(saved)}`);
  const protDl = [...saved].reverse().find((d) => /-protected\.pdf$/i.test(d.name || '')) || saved[saved.length - 1];
  t.assert(!!protDl, 'protected download captured via saveDownloads');
  if (!protDl) return;
  t.assert(protDl.bytes > 500, `protected download non-empty (${protDl.bytes} bytes)`);
  t.assert(protDl.magic === 'pdf', `protected download magic is pdf (got ${protDl.magic})`);
  t.assert(protDl.name === 'custom-protect-qa-7741-protected.pdf', `download filename is custom stem-protected.pdf (got ${protDl.name})`);
  const protPath = path.join(process.cwd(), '.scratch', 'downloads', t.slug, protDl.name);
  t.assert(fs.existsSync(protPath), `protected file exists on disk: ${protPath}`);
  if (!fs.existsSync(protPath)) return;
  const protBuf = fs.readFileSync(protPath);
  const protRaw = protBuf.toString('latin1');
  t.assert(protRaw.startsWith('%PDF'), 'protected file starts with %PDF');
  t.assert(protRaw.includes('%%EOF'), 'protected file contains %%EOF (complete PDF)');
  t.assert(/\/Encrypt\b/.test(protRaw), 'protected file carries /Encrypt dictionary (password-protected)');
  t.assert(!protRaw.includes(MARKER), 'protected file does NOT expose marker plaintext (content encrypted)');
  t.assert(Buffer.compare(protBuf, fs.readFileSync(customPath)) !== 0, 'protected bytes differ from input PDF');
  t.note(`protected bytes=${protBuf.length} input=${inBytes} encryptSnippet=${(protRaw.match(/\/Encrypt[^>]{0,120}/) || [''])[0].slice(0, 160)}`);

  // Semantic oracle via Unlock PDF: wrong password rejected, correct custom password opens it.
  const downloadsBeforeWrong = (t.downloads || []).length;

  await page.goto(`${BASE}/pdf-tools/unlock-pdf/`, { timeout: 45000, waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(900);
  const unlockHeading = ((await t.heading()) || '').trim();
  t.assert(/Unlock PDF/i.test(unlockHeading), `unlock verification page heading present: ${unlockHeading}`);
  await t.uploadFirst([protPath]);
  await waitForBody(/custom-protect-qa-7741-protected\.pdf/i, 'unlock(wrong): protected filename shown');
  await fillNamed('password', WRONG);
  await waitRunEnabled('unlock-wrong');
  await t.clickButton(/Unlock PDF/i);
  const wrongInfo = await pollResult('unlock-wrong', 45000);
  const wrongErr = wrongInfo.err || '';
  t.assert(wrongInfo.links.length === 0, `wrong password produced no download link (links=${JSON.stringify(wrongInfo.links)})`);
  t.assert(/correct.*password|invalid|wrong|could not/i.test(`${wrongErr} ${wrongInfo.body}`), `wrong password rejected with password error (err="${wrongErr.slice(0, 200)}")`);
  t.assert((t.downloads || []).length === downloadsBeforeWrong, 'wrong password captured no new download');

  await page.goto(`${BASE}/pdf-tools/unlock-pdf/`, { timeout: 45000, waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(900);
  await t.uploadFirst([protPath]);
  await waitForBody(/custom-protect-qa-7741-protected\.pdf/i, 'unlock(correct): protected filename shown');
  await fillNamed('password', PASSWORD);
  await waitRunEnabled('unlock-correct');
  await t.clickButton(/Unlock PDF/i);
  const rightInfo = await pollResult('unlock-correct', 90000);
  t.assert(rightInfo.links.length > 0, `correct custom password produced a download link (links=${JSON.stringify(rightInfo.links)})`);
  const clicked2 = await t.clickDownloadLink(/Download PDF/i);
  t.assert(clicked2, 'unlock(correct): clicked Download PDF link');
  await page.waitForTimeout(1200);
  saved = await t.saveDownloads();
  t.note(`saved after unlock: ${JSON.stringify(saved)}`);
  const unlockedDl = [...saved].reverse().find((d) => /-unlocked\.pdf$/i.test(d.name || ''));
  t.assert(!!unlockedDl, 'unlock(correct): *-unlocked.pdf download captured (custom password is the real open password)');
  if (!unlockedDl) return;
  t.assert(unlockedDl.bytes > 500, `unlocked download non-empty (${unlockedDl.bytes} bytes)`);
  t.assert(unlockedDl.magic === 'pdf', `unlocked download magic is pdf (got ${unlockedDl.magic})`);
  const unlockedPath = path.join(process.cwd(), '.scratch', 'downloads', t.slug, unlockedDl.name);
  const unlockedBuf = fs.readFileSync(unlockedPath);
  const unlockedRaw = unlockedBuf.toString('latin1');
  t.assert(unlockedRaw.startsWith('%PDF'), 'unlocked file starts with %PDF');
  t.assert(!/\/Encrypt\b/.test(unlockedRaw), 'unlocked file has no /Encrypt dictionary (correct password decrypted it)');

  try {
    const { PDFDocument } = await import('pdf-lib');
    const doc = await PDFDocument.load(new Uint8Array(unlockedBuf));
    t.note(`unlocked parsed: pages=${doc.getPageCount()} encrypted=${doc.isEncrypted}`);
    t.assert(doc.isEncrypted === false, 'unlocked PDF parses as NOT encrypted');
    t.assert(doc.getPageCount() === 2, `unlocked PDF preserves our custom 2 pages (got ${doc.getPageCount()})`);
  } catch (e) {
    t.assert(false, `pdf-lib semantic parse of unlocked download failed: ${String(e).slice(0, 200)}`);
  }
}
