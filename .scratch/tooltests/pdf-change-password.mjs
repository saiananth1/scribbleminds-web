import fs from 'node:fs';
import path from 'node:path';

const BASE = 'http://127.0.0.1:4361';
const OLD_PASS = 'OldPass-7741-QA';
const NEW_PASS = 'NewPass-8842-QA';

export default async function run(t) {
  const page = t.page;

  async function gotoPath(p) {
    await page.goto(`${BASE}${p}`, { timeout: 45000, waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(700);
  }

  async function fillNamed(name, value) {
    const loc = page.locator(`input[name="${name}"], textarea[name="${name}"], select[name="${name}"]`).first();
    const cnt = await loc.count().catch(() => 0);
    t.assert(cnt > 0, `field name=${name} present`);
    let ok = false;
    try {
      await loc.fill(String(value), { timeout: 6000 });
      ok = true;
    } catch (e) {
      t.note(`direct fill ${name} failed, falling back to evaluate: ${String(e).slice(0, 160)}`);
    }
    if (!ok) {
      await page.evaluate(([n, v]) => {
        const el = document.querySelector(`input[name="${n}"], textarea[name="${n}"]`);
        if (el) {
          el.focus();
          el.value = v;
          el.dispatchEvent(new Event('input', { bubbles: true }));
          el.dispatchEvent(new Event('change', { bubbles: true }));
          el.dispatchEvent(new Event('blur', { bubbles: true }));
        }
      }, [name, String(value)]);
      await page.waitForTimeout(400);
    }
    const val = await loc.inputValue().catch(() => '');
    t.assert(val === value, `field ${name} has expected custom value`);
    return val;
  }

  async function waitRunEnabled(selector, label) {
    const loc = page.locator(selector).first();
    const start = Date.now();
    let enabled = false;
    while (Date.now() - start < 20000) {
      enabled = await loc.isEnabled().catch(() => false);
      if (enabled) break;
      await page.waitForTimeout(400);
    }
    t.note(`${label} run enabled=${enabled}`);
    t.assert(enabled, `${label} primary run button becomes enabled`);
    return enabled;
  }

  // Poll BrowserWorkflow (protect/unlock) pages for a result download or an error.
  async function pollBrowserResult(label, timeoutMs = 60000) {
    const start = Date.now();
    let info = { links: [], err: '', status: '' };
    while (Date.now() - start < timeoutMs) {
      info = await page.evaluate(() => {
        const results = [...document.querySelectorAll('[data-results]')].find((s) => !s.hidden && s.offsetParent !== null || !s.hidden);
        const visibleResults = [...document.querySelectorAll('[data-results]')].filter((s) => !s.hidden);
        const links = [];
        for (const s of visibleResults) {
          for (const a of s.querySelectorAll('a[download]')) {
            links.push({ text: (a.textContent || '').trim(), download: a.getAttribute('download') || '', aria: a.getAttribute('aria-label') || '' });
          }
        }
        const errEl = document.querySelector('[data-error]');
        const statusEl = document.querySelector('[data-status]');
        const roleAlert = document.querySelector('[role="alert"]');
        return {
          links,
          err: [errEl ? (errEl.textContent || '').trim() : '', roleAlert ? (roleAlert.textContent || '').trim() : ''].filter(Boolean).join(' | '),
          status: statusEl ? (statusEl.textContent || '').trim() : '',
          resultsVisible: visibleResults.length > 0,
        };
      }).catch(() => ({ links: [], err: '', status: '' }));
      if (info.links.length) break;
      if (info.err && /password|correct|invalid|wrong|could not|choose|enter/i.test(info.err)) break;
      await page.waitForTimeout(500);
    }
    t.note(`${label} poll: links=${JSON.stringify(info.links)} err=${info.err} status=${info.status}`);
    return info;
  }

  async function waitForBodyText(pattern, label, timeoutMs = 20000) {
    const start = Date.now();
    let found = false;
    let txt = '';
    while (Date.now() - start < timeoutMs) {
      txt = (await page.locator('body').textContent().catch(() => '')) || '';
      if (pattern.test(txt)) { found = true; break; }
      await page.waitForTimeout(400);
    }
    t.assert(found, label);
    if (!found) t.note(`body tail: ${(txt || '').slice(-600)}`);
    return found;
  }

  // ---------- (1) Target page loads with right heading/controls ----------
  await t.goto();
  const heading0 = ((await t.heading()) || '').trim();
  t.note(`target heading=${heading0}`);
  t.assert(/PDF Change Password/i.test(heading0), `heading names PDF Change Password (got "${heading0}")`);
  const hasFile = await page.locator('input[type="file"][data-wb-file]').count();
  const hasOld = await page.locator('input[name="oldPassword"][data-wb-field]').count();
  const hasNew = await page.locator('input[name="newPassword"][data-wb-field]').count();
  const hasRun = await page.locator('button[data-wb-run]').count();
  const hasSample = await page.locator('button[data-wb-sample]').count();
  const runText = hasRun ? ((await page.locator('button[data-wb-run]').first().textContent()) || '').trim() : '';
  t.assert(hasFile > 0, 'target: file input present');
  t.assert(hasOld > 0, 'target: Current password (oldPassword) field present');
  t.assert(hasNew > 0, 'target: New password (newPassword) field present');
  t.assert(hasRun > 0 && /PDF Change Password/i.test(runText), `target: primary run button labelled PDF Change Password (got "${runText}")`);
  t.assert(hasSample > 0, 'target: Try sample button present');
  const body0 = (await page.locator('body').textContent()) || '';
  t.assert(/Current password/i.test(body0), 'target: Current password label visible');
  t.assert(/New password/i.test(body0), 'target: New password label visible');

  // ---------- (2) Protect sample.pdf with OLD_PASS on pdf-protect page ----------
  await gotoPath('/pdf-tools/protect-pdf/');
  const protHeading = ((await t.heading()) || '').trim();
  t.assert(/protect/i.test(protHeading), `protect page heading present: ${protHeading}`);
  await t.uploadFirst(['sample.pdf']);
  await waitForBodyText(/sample\.pdf/i, 'protect: uploaded sample.pdf filename shown');
  await fillNamed('password', OLD_PASS);
  await fillNamed('confirm-password', OLD_PASS);
  await waitRunEnabled('button[data-run]', 'protect');
  await t.clickButton(/Protect PDF/i);
  const protInfo = await pollBrowserResult('protect');
  t.assert(protInfo.links.length > 0, `protect produced a download link (links=${JSON.stringify(protInfo.links)})`);
  t.assert(!protInfo.err, `protect: no visible error${protInfo.err ? ': ' + protInfo.err : ''}`);
  const protClicked = await t.clickDownloadLink(/Download/i);
  t.assert(protClicked, 'protect: clicked Download PDF link');
  await page.waitForTimeout(900);
  let saved = await t.saveDownloads();
  t.note(`after protect downloads=${JSON.stringify(saved)}`);
  const protDl = [...saved].reverse().find((d) => /-protected\.pdf$/i.test(d.name || '')) || saved[saved.length - 1];
  t.assert(!!protDl, 'protect: download captured via saveDownloads');
  if (!protDl) return;
  t.assert(protDl.bytes > 500, `protected download non-empty (${protDl.bytes} bytes)`);
  t.assert(protDl.magic === 'pdf', `protected download magic is pdf (got ${protDl.magic})`);
  t.assert(/-protected\.pdf$/i.test(protDl.name || ''), `protected download named *-protected.pdf (got ${protDl.name})`);
  const protPath = path.join(process.cwd(), '.scratch', 'downloads', 'pdf-change-password', protDl.name);
  const protBuf = fs.readFileSync(protPath);
  const protRaw = protBuf.toString('latin1');
  t.assert(protRaw.startsWith('%PDF'), 'protected file starts with %PDF');
  t.assert(/\/Encrypt\b/.test(protRaw), 'protected file carries /Encrypt dictionary (password-protected)');

  // ---------- (3) Change password on target page: OLD -> NEW ----------
  await t.goto();
  const heading1 = ((await t.heading()) || '').trim();
  t.assert(/PDF Change Password/i.test(heading1), `target heading on return: ${heading1}`);
  await t.upload('input[type="file"][data-wb-file]', [protPath]);
  // Poll file label until it reflects OUR protected file (not placeholder/default)
  {
    const start = Date.now();
    let label = '';
    while (Date.now() - start < 20000) {
      label = ((await page.locator('[data-wb-file-label]').textContent().catch(() => '')) || '').trim();
      if (new RegExp(protDl.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i').test(label)) break;
      await page.waitForTimeout(400);
    }
    t.note(`change-pw file label=${label}`);
    t.assert(/protected\.pdf/i.test(label), `change-pw: file label shows protected upload (got "${label}")`);
  }
  await fillNamed('oldPassword', OLD_PASS);
  await fillNamed('newPassword', NEW_PASS);
  const oldVal = await page.locator('input[name="oldPassword"]').inputValue().catch(() => '');
  const newVal = await page.locator('input[name="newPassword"]').inputValue().catch(() => '');
  t.assert(oldVal === OLD_PASS, 'oldPassword field holds custom old password');
  t.assert(newVal === NEW_PASS, 'newPassword field holds custom new password');
  t.assert(oldVal !== newVal, 'old and new passwords differ (custom values)');

  await t.clickButton(/PDF Change Password/i);

  // Poll until output reflects OUR change (meta text), not placeholder output.
  let meta = '';
  let err1 = '';
  let dlInfo = '';
  {
    const start = Date.now();
    while (Date.now() - start < 60000) {
      meta = ((await page.locator('[data-wb-meta]').textContent().catch(() => '')) || '').trim();
      err1 = await t.errorText();
      if (err1) break;
      dlInfo = await page.evaluate(() => {
        const a = [...document.querySelectorAll('[data-wb-actions] a, [data-wb-output] a')].find((x) => /download/i.test(x.textContent || '') || (x.getAttribute('download') || ''));
        return a ? `${(a.textContent || '').trim()}|${a.getAttribute('download') || ''}` : '';
      }).catch(() => '');
      if (/Password changed/i.test(meta) && dlInfo) break;
      await page.waitForTimeout(500);
    }
  }
  t.note(`change-pw meta=${meta} err=${err1} dl=${dlInfo}`);
  t.assert(!err1, `change-pw: no tool error${err1 ? ': ' + err1 : ''}`);
  t.assert(/Password changed.*old password no longer opens/i.test(meta), `change-pw meta confirms password changed (got "${meta}")`);
  t.assert(!!dlInfo, 'change-pw: download link appeared in output actions');

  const changedClicked = await t.clickDownloadLink(/Download/i);
  t.assert(changedClicked, 'change-pw: clicked download link');
  await page.waitForTimeout(900);
  saved = await t.saveDownloads();
  t.note(`after change-pw downloads=${JSON.stringify(saved)}`);
  const changedDl = [...saved].reverse().find((d) => /-new-password\.pdf$/i.test(d.name || ''));
  t.assert(!!changedDl, 'change-pw: *-new-password.pdf download captured');
  if (!changedDl) return;
  t.assert(changedDl.bytes > 500, `changed download non-empty (${changedDl.bytes} bytes)`);
  t.assert(changedDl.magic === 'pdf', `changed download magic is pdf (got ${changedDl.magic})`);
  t.assert(/-new-password\.pdf$/i.test(changedDl.name || ''), `changed download named *-new-password.pdf (got ${changedDl.name})`);
  const changedPath = path.join(process.cwd(), '.scratch', 'downloads', 'pdf-change-password', changedDl.name);
  const changedBuf = fs.readFileSync(changedPath);
  const changedRaw = changedBuf.toString('latin1');
  t.assert(changedRaw.startsWith('%PDF'), 'changed file starts with %PDF');
  t.assert(/\/Encrypt\b/.test(changedRaw), 'changed file is still encrypted (/Encrypt present)');
  t.assert(Buffer.compare(protBuf, changedBuf) !== 0, 'changed file bytes differ from protected file (re-encrypted with new password)');

  // ---------- (4a) Old password must NO LONGER unlock it (pdf-unlock page) ----------
  const downloadsBeforeOldTry = (t.downloads || []).length;
  await gotoPath('/pdf-tools/unlock-pdf/');
  const unlockHeading1 = ((await t.heading()) || '').trim();
  t.assert(/Unlock PDF/i.test(unlockHeading1), `unlock page heading present: ${unlockHeading1}`);
  await t.uploadFirst([changedPath]);
  await waitForBodyText(/new-password\.pdf/i, 'unlock(old): changed filename shown');
  await fillNamed('password', OLD_PASS);
  await waitRunEnabled('button[data-run]', 'unlock-old');
  await t.clickButton(/Unlock PDF/i);
  const oldTry = await pollBrowserResult('unlock-old', 45000);
  const oldErr = oldTry.err || oldTry.status || '';
  t.note(`unlock-old err=${oldErr} links=${JSON.stringify(oldTry.links)} downloadsBefore=${downloadsBeforeOldTry} now=${(t.downloads || []).length}`);
  t.assert(oldTry.links.length === 0, 'unlock with OLD password produced no download link');
  t.assert(/correct.*password|invalid|wrong|could not/i.test(oldErr), `unlock with OLD password rejected with password error (got "${oldErr}")`);
  t.assert((t.downloads || []).length === downloadsBeforeOldTry, 'unlock with OLD password captured no new download');

  // ---------- (4b) New password unlocks it (pdf-unlock page) ----------
  await gotoPath('/pdf-tools/unlock-pdf/');
  await t.uploadFirst([changedPath]);
  await waitForBodyText(/new-password\.pdf/i, 'unlock(new): changed filename shown');
  await fillNamed('password', NEW_PASS);
  await waitRunEnabled('button[data-run]', 'unlock-new');
  await t.clickButton(/Unlock PDF/i);
  const newTry = await pollBrowserResult('unlock-new', 60000);
  t.assert(newTry.links.length > 0, `unlock with NEW password produced a download link (links=${JSON.stringify(newTry.links)})`);
  t.assert(!/correct.*password|invalid password/i.test(newTry.err || ''), `unlock-new: no password error${newTry.err ? ': ' + newTry.err : ''}`);
  const unlockedClicked = await t.clickDownloadLink(/Download/i);
  t.assert(unlockedClicked, 'unlock-new: clicked Download PDF link');
  await page.waitForTimeout(900);
  saved = await t.saveDownloads();
  t.note(`after unlock downloads=${JSON.stringify(saved)}`);
  const unlockedDl = [...saved].reverse().find((d) => /-unlocked\.pdf$/i.test(d.name || ''));
  t.assert(!!unlockedDl, 'unlock-new: *-unlocked.pdf download captured');
  if (!unlockedDl) return;
  t.assert(unlockedDl.bytes > 500, `unlocked download non-empty (${unlockedDl.bytes} bytes)`);
  t.assert(unlockedDl.magic === 'pdf', `unlocked download magic is pdf (got ${unlockedDl.magic})`);
  t.assert(/-unlocked\.pdf$/i.test(unlockedDl.name || ''), `unlocked download named *-unlocked.pdf (got ${unlockedDl.name})`);
  const unlockedPath = path.join(process.cwd(), '.scratch', 'downloads', 'pdf-change-password', unlockedDl.name);
  const unlockedBuf = fs.readFileSync(unlockedPath);
  const unlockedRaw = unlockedBuf.toString('latin1');
  t.assert(unlockedRaw.startsWith('%PDF'), 'unlocked file starts with %PDF');
  t.assert(!/\/Encrypt\b/.test(unlockedRaw), 'unlocked file has no /Encrypt dictionary (password removed with NEW password)');

  // Semantic parse: unlocked copy opens without encryption, 2 pages preserved.
  try {
    const { PDFDocument } = await import('pdf-lib');
    const doc = await PDFDocument.load(unlockedBuf);
    t.note(`unlocked parsed: pages=${doc.getPageCount()} encrypted=${doc.isEncrypted}`);
    t.assert(doc.isEncrypted === false, 'unlocked PDF parses as NOT encrypted (new password was correct)');
    t.assert(doc.getPageCount() === 2, `unlocked PDF preserves 2 pages (got ${doc.getPageCount()})`);
  } catch (e) {
    t.assert(false, `pdf-lib semantic parse of unlocked download failed: ${String(e).slice(0, 200)}`);
  }
}
