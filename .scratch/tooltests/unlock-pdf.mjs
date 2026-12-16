import fs from 'node:fs';
import path from 'node:path';

const BASE = 'http://127.0.0.1:4361';
const PASSWORD = 'UnlockHarbor-9823!';
const WRONG = 'WrongGuess-9823!';
const MARKER = 'Unlock Vault 9823 Confidential';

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
          const txt = (a.textContent || '').trim();
          if (/download/i.test(txt) || /download/i.test(a.getAttribute('aria-label') || '')) {
            links.push({ text: txt, download: a.getAttribute('download') || '', href: (a.getAttribute('href') || '').slice(0, 40) });
          }
        }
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

  // ---- (1) Unlock page loads with right heading/controls ----
  await t.goto();
  await page.waitForTimeout(800);
  const heading = ((await t.heading()) || '').trim();
  t.note(`unlock heading: ${heading}`);
  t.assert(/Unlock PDF/i.test(heading), `heading is Unlock PDF (got "${heading}")`);
  const body0 = await page.locator('body').innerText().catch(() => '');
  t.note(`body0: ${body0.slice(0, 700).replace(/\n+/g, ' | ')}`);
  t.assert(/CHOOSE PDF|Choose PDF/i.test(body0), 'unlock: upload/choose PDF control visible on initial page');
  t.assert(/10 MB|100 pages/i.test(body0), 'unlock: initial page states PDF limit (10 MB / 100 pages)');
  const fileCount = await page.locator('input[type="file"]').count();
  t.assert(fileCount >= 1, `unlock: file input present (found ${fileCount})`);
  t.assert((await page.locator('input[name="password"]').count()) >= 1, 'unlock: password input (name=password) present in DOM');

  // ---- Setup (customer input): protect our OWN custom PDF via protect-pdf ----
  await page.goto(`${BASE}/pdf-tools/protect-pdf/`, { timeout: 45000, waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(900);
  const protHeading = ((await t.heading()) || '').trim();
  t.assert(/Password Protect PDF/i.test(protHeading), `setup: protect heading present: ${protHeading}`);

  const customName = 'custom-unlock-qa-9823.pdf';
  const customPath = path.join(t.fixtures, customName);
  const inBytes = writePdf(customPath, [`${MARKER} Page One`, `${MARKER} Page Two`]);
  t.note(`custom pdf: ${customPath} bytes=${inBytes}`);
  t.assert(inBytes > 500, `custom pdf plausible size (${inBytes})`);
  t.assert(fs.readFileSync(customPath).subarray(0, 4).toString() === '%PDF', 'custom input is a real PDF (%PDF magic)');
  t.assert(fs.readFileSync(customPath).toString('latin1').includes(MARKER), 'custom input contains marker text');

  await t.uploadFirst([customPath]);
  await waitForBody(new RegExp(customName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), 'setup: uploaded custom filename shown');
  await waitForBody(/Open password/i, 'setup: Open password label after upload');
  await fillNamed('password', PASSWORD);
  await fillNamed('confirm-password', PASSWORD);
  await waitRunEnabled('protect-setup');
  await t.clickButton(/Protect PDF/i);
  const protInfo = await pollResult('protect-setup', 90000);
  t.assert(protInfo.links.length > 0, `setup: protect produced download link (${JSON.stringify(protInfo.links)})`);
  const clickedProt = await t.clickDownloadLink(/Download PDF/i);
  t.assert(clickedProt, 'setup: clicked Download PDF link for protected file');
  await page.waitForTimeout(1200);
  let saved = await t.saveDownloads();
  t.note(`saved after protect: ${JSON.stringify(saved)}`);
  const protDl = [...saved].reverse().find((d) => /-protected\.pdf$/i.test(d.name || '')) || saved[saved.length - 1];
  t.assert(!!protDl, 'setup: protected download captured');
  if (!protDl) return;
  t.assert(protDl.bytes > 500 && protDl.magic === 'pdf', `setup: protected download non-empty pdf (${protDl.bytes}b magic=${protDl.magic})`);
  t.assert(protDl.name === 'custom-unlock-qa-9823-protected.pdf', `setup: protected filename (got ${protDl.name})`);
  const protPath = path.join(process.cwd(), '.scratch', 'downloads', t.slug, protDl.name);
  t.assert(fs.existsSync(protPath), `setup: protected file on disk ${protPath}`);
  if (!fs.existsSync(protPath)) return;
  const protRaw = fs.readFileSync(protPath).toString('latin1');
  t.assert(protRaw.startsWith('%PDF') && protRaw.includes('%%EOF'), 'setup: protected file is complete PDF');
  t.assert(/\/Encrypt\b/.test(protRaw), 'setup: protected file carries /Encrypt');
  t.assert(!protRaw.includes(MARKER), 'setup: protected file does not expose marker plaintext');

  // ---- (2)+(3) Unlock with WRONG password must be rejected ----
  const downloadsBeforeWrong = (t.downloads || []).length;
  await t.goto();
  await page.waitForTimeout(900);
  const h2 = ((await t.heading()) || '').trim();
  t.assert(/Unlock PDF/i.test(h2), `unlock(wrong): heading present: ${h2}`);
  await t.uploadFirst([protPath]);
  await waitForBody(/custom-unlock-qa-9823-protected\.pdf/i, 'unlock(wrong): protected filename shown');
  await waitForBody(/PDF password/i, 'unlock(wrong): PDF password label visible after upload');
  const unlockBtnCount = await page.getByRole('button', { name: 'Unlock PDF', exact: true }).count().catch(() => 0);
  t.assert(unlockBtnCount >= 1, `unlock(wrong): Unlock PDF button present (count ${unlockBtnCount})`);
  await fillNamed('password', WRONG);
  await waitRunEnabled('unlock-wrong');
  await t.clickButton(/Unlock PDF/i);
  const wrongInfo = await pollResult('unlock-wrong', 45000);
  t.assert(wrongInfo.links.length === 0, `wrong password: no download link (links=${JSON.stringify(wrongInfo.links)})`);
  t.assert(/correct.*password|invalid|wrong|could not|password/i.test(`${wrongInfo.err} ${wrongInfo.body}`), `wrong password rejected with password error (err="${String(wrongInfo.err).slice(0, 200)}")`);
  // give any stray download a chance to appear, then check none fired
  await page.waitForTimeout(1500);
  t.assert((t.downloads || []).length === downloadsBeforeWrong, `wrong password: no new download captured (${(t.downloads || []).length} vs ${downloadsBeforeWrong})`);

  // ---- (2)+(3) Unlock with CORRECT custom password (primary use case) ----
  await t.goto();
  await page.waitForTimeout(900);
  await t.uploadFirst([protPath]);
  await waitForBody(/custom-unlock-qa-9823-protected\.pdf/i, 'unlock(correct): protected filename shown');
  await fillNamed('password', PASSWORD);
  await waitRunEnabled('unlock-correct');
  await t.clickButton(/Unlock PDF/i);
  const rightInfo = await pollResult('unlock-correct', 90000);
  t.assert(rightInfo.links.length > 0, `correct password: produced download link (${JSON.stringify(rightInfo.links)})`);
  if (!rightInfo.links.length) return;
  t.assert(/-unlocked\.pdf/i.test(rightInfo.links[0].download || ''), `correct: download filename suggests unlocked (${rightInfo.links[0].download})`);
  const bodyAfter = await page.locator('body').innerText().catch(() => '');
  t.note(`body after unlock: ${bodyAfter.slice(0, 800).replace(/\n+/g, ' | ')}`);

  // ---- (4) Verify download semantically ----
  const clicked2 = await t.clickDownloadLink(/Download PDF/i);
  t.assert(clicked2, 'correct: clicked Download PDF link');
  await page.waitForTimeout(1200);
  saved = await t.saveDownloads();
  t.note(`saved after unlock: ${JSON.stringify(saved)}`);
  const unlockedDl = [...saved].reverse().find((d) => /-unlocked\.pdf$/i.test(d.name || ''));
  t.assert(!!unlockedDl, 'correct: *-unlocked.pdf download captured');
  if (!unlockedDl) return;
  t.assert(unlockedDl.bytes > 500, `correct: unlocked download non-empty (${unlockedDl.bytes} bytes)`);
  t.assert(unlockedDl.magic === 'pdf', `correct: unlocked magic is pdf (got ${unlockedDl.magic})`);
  const unlockedPath = path.join(process.cwd(), '.scratch', 'downloads', t.slug, unlockedDl.name);
  t.assert(fs.existsSync(unlockedPath), `correct: unlocked file on disk ${unlockedPath}`);
  if (!fs.existsSync(unlockedPath)) return;
  const unlockedBuf = fs.readFileSync(unlockedPath);
  const unlockedRaw = unlockedBuf.toString('latin1');
  t.assert(unlockedRaw.startsWith('%PDF'), 'correct: unlocked starts with %PDF');
  t.assert(unlockedRaw.includes('%%EOF'), 'correct: unlocked contains %%EOF');
  t.assert(!/\/Encrypt\b/.test(unlockedRaw), 'correct: unlocked has no /Encrypt dictionary');

  try {
    const { PDFDocument } = await import('pdf-lib');
    const protParsed = await PDFDocument.load(new Uint8Array(fs.readFileSync(protPath)), { ignoreEncryption: true }).catch((e) => ({ __err: String(e) }));
    t.note(`protected parsed encrypted=${protParsed && protParsed.isEncrypted} err=${protParsed && protParsed.__err || ''}`);
    t.assert(protParsed && protParsed.isEncrypted === true, 'setup: protected PDF parses as encrypted (pdf-lib)');
    const doc = await PDFDocument.load(new Uint8Array(unlockedBuf));
    t.note(`unlocked parsed: pages=${doc.getPageCount()} encrypted=${doc.isEncrypted}`);
    t.assert(doc.isEncrypted === false, 'correct: unlocked PDF parses as NOT encrypted');
    t.assert(doc.getPageCount() === 2, `correct: unlocked PDF preserves custom 2 pages (got ${doc.getPageCount()})`);
  } catch (e) {
    t.assert(false, `pdf-lib semantic parse failed: ${String(e).slice(0, 200)}`);
  }
}
