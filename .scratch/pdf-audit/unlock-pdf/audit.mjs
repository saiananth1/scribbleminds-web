import { chromium } from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { BASE, CORPUS, DIR, out, choosePdf, attachDiagnostics, shot, overflow } from './helpers.mjs';

const results = [];
let failures = 0;
function check(name, ok, detail = '') {
  results.push({ name, ok, detail });
  if (!ok) failures += 1;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
}

async function readPdf(bytes, password) {
  const task = getDocument({ data: new Uint8Array(bytes), password, useSystemFonts: true });
  try {
    const doc = await task.promise;
    const pages = [];
    for (let i = 1; i <= doc.numPages; i += 1) {
      const content = await (await doc.getPage(i)).getTextContent();
      pages.push(content.items.flatMap((item) => ('str' in item ? [item.str] : [])).join(' '));
    }
    return { numPages: doc.numPages, pages };
  } finally {
    await task.destroy();
  }
}

const fixtures = {
  locked3: out('locked-simple-3p-audit-secret-1.pdf'),
  locked12: out('locked-twelve-pages-audit-secret-1.pdf'),
  lockedOne: out('locked-one-page-audit-secret-1.pdf'),
  lockedUnicode: out('locked-simple-3p-unicode.pdf'),
  password3: 'audit-secret-1',
  password12: 'audit-secret-1',
  passwordUnicode: 'Montréal-étoile-✓',
};

const browser = await chromium.launch();

async function scenario(name, { width = 1440, height = 1000, route = '/app/unlock-pdf/' }, fn) {
  const context = await browser.newContext({ viewport: { width, height }, acceptDownloads: true });
  const page = await context.newPage();
  const diag = await attachDiagnostics(page);
  const failShots = [];
  const origCheck = check;
  const fail = (label, detail) => {
    failures += 1;
    results.push({ name: `${name}: ${label}`, ok: false, detail });
    console.log(`FAIL ${name}: ${label} — ${detail}`);
  };
  try {
    await page.goto(`${BASE}${route}`, { waitUntil: 'networkidle' });
    await fn({ page, fail, diag, failShots, width });
  } catch (error) {
    failShots.push(await shot(page, `fail-${name.replace(/[^a-z0-9]+/gi, '-')}.png`));
    fail('scenario crashed', String(error));
  }
  if (diag.consoleErrors.length) failShots.push(await shot(page, `console-${name.replace(/[^a-z0-9]+/gi, '-')}.png`));
  check(`${name}: no console errors`, diag.consoleErrors.length === 0, diag.consoleErrors.join(' | '));
  check(`${name}: no page errors`, diag.pageErrors.length === 0, diag.pageErrors.join(' | '));
  check(`${name}: no failed requests`, diag.failedRequests.length === 0, diag.failedRequests.join(' | '));
  const of = await overflow(page);
  check(`${name}: no horizontal overflow`, of.docScrollWidth <= width, JSON.stringify(of));
  await context.close();
}

const passwordField = (page) => page.getByLabel('PDF password', { exact: true });
const runButton = (page) => page.getByRole('button', { name: 'Unlock PDF', exact: true });
const downloadLink = (page) => page.getByRole('link', { name: /Download PDF/ });
const alertText = async (page) => (await page.getByRole('alert').textContent())?.trim() ?? '';

async function uploadLocked(page, file) {
  await choosePdf(page, file);
  await page.getByText('Preview unavailable. You can still process this file.').waitFor({ timeout: 15000 });
}

async function expectNoDownload(page, label, fail) {
  const count = await downloadLink(page).count();
  if (count !== 0) fail(label, `download link present x${count}`);
  const resultsHidden = await page.locator('[data-results]').isHidden();
  if (!resultsHidden) fail(`${label} (results hidden)`, 'results section visible');
}

// ---------- Desktop: main unlock flow ----------
await scenario('desktop-main', {}, async ({ page, fail }) => {
  const choose = page.getByRole('button', { name: 'Choose PDF', exact: true });
  check('desktop-main: Choose PDF enabled', await choose.isEnabled());
  check('desktop-main: workspace hidden before file', await page.locator('[data-generic-workspace]').isHidden());

  await uploadLocked(page, fixtures.locked3);
  const metaText = async () => (await page.locator('[data-generic-meta]').textContent())?.trim();
  check('desktop-main: selected filename shown', (await metaText()) === 'locked-simple-3p-audit-secret-1.pdf', String(await metaText()));
  check('desktop-main: password field visible after file', await passwordField(page).isVisible());
  check('desktop-main: password field is masked', (await passwordField(page).getAttribute('type')) === 'password');
  check('desktop-main: password hint shown', await page.getByText('For editing restrictions, enter the owner password.').isVisible());
  check('desktop-main: Unlock enabled after file', await runButton(page).isEnabled());
  check('desktop-main: show toggle present', await page.getByRole('button', { name: 'Reveal characters' }).isVisible());

  // Upload again control reopens the picker.
  const chooserPromise = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Upload again' }).click();
  const chooser = await chooserPromise;
  check('desktop-main: Upload again opens the file picker', chooser !== undefined);
  await chooser.setFiles(fixtures.locked3);
  await page.getByText('Preview unavailable. You can still process this file.').waitFor({ timeout: 15000 });

  // Show / hide toggle
  const toggle = page.getByRole('button', { name: 'Reveal characters' });
  await toggle.click();
  check('desktop-main: Show reveals characters', (await passwordField(page).getAttribute('type')) === 'text');
  check('desktop-main: toggle becomes Hide', await page.getByRole('button', { name: 'Mask characters' }).isVisible());
  await page.getByRole('button', { name: 'Mask characters' }).click();
  check('desktop-main: Hide masks characters', (await passwordField(page).getAttribute('type')) === 'password');

  // Empty password
  await runButton(page).click();
  const emptyAlert = await alertText(page);
  check('desktop-main: empty password is rejected with an alert', emptyAlert.length > 0, emptyAlert);
  await expectNoDownload(page, 'empty password', fail);

  // Wrong password
  await passwordField(page).fill('definitely-wrong');
  await runButton(page).click();
  await page.getByRole('alert').filter({ hasText: 'Enter the correct PDF password.' }).waitFor({ timeout: 30000 });
  check('desktop-main: wrong password shows documented error', (await alertText(page)).includes('Enter the correct PDF password.'));
  await expectNoDownload(page, 'wrong password', fail);
  check('desktop-main: file still selected after wrong password', (await metaText()) === 'locked-simple-3p-audit-secret-1.pdf', String(await metaText()));

  // Correct password
  await passwordField(page).fill(fixtures.password3);
  await runButton(page).click();
  await downloadLink(page).waitFor({ timeout: 60000 });
  check('desktop-main: download link appears for correct password', true);
  const [download] = await Promise.all([page.waitForEvent('download'), downloadLink(page).click()]);
  check('desktop-main: download filename', download.suggestedFilename() === 'locked-simple-3p-audit-secret-1-unlocked.pdf', download.suggestedFilename());
  const saved = out('download-desktop-main-unlocked.pdf');
  await download.saveAs(saved);
  const bytes = await fs.readFile(saved);
  const originalLocked = await fs.readFile(fixtures.locked3);
  let opened;
  try {
    opened = await readPdf(bytes);
  } catch (error) {
    fail('downloaded file opens without a password (pdfjs)', String(error));
  }
  let originalPages;
  try {
    originalPages = await readPdf(originalLocked, fixtures.password3);
  } catch (error) {
    originalPages = undefined;
  }
  if (opened) {
    check('desktop-main: unlocked copy has 3 pages', opened.numPages === 3, `got ${opened.numPages}`);
    if (originalPages) check('desktop-main: unlocked copy keeps page text', JSON.stringify(opened.pages) === JSON.stringify(originalPages.pages));
  }
  check('desktop-main: source file untouched', createHash('sha256').update(await fs.readFile(fixtures.locked3)).digest('hex') === createHash('sha256').update(originalLocked).digest('hex'));
  await page.waitForTimeout(1500);
  check('desktop-main: decrypted preview replaces the locked preview',
    !(await page.getByText('Preview unavailable. You can still process this file.').isVisible().catch(() => false)));

  // Preview zoom controls on the decrypted preview.
  const zoomLabel = page.locator('[data-zoom-label]');
  const waitZoom = async (value) => page.waitForFunction(
    (v) => document.querySelector('[data-zoom-label]')?.textContent?.trim() === v, value, { timeout: 20000 },
  ).then(() => true).catch(() => false);
  check('desktop-main: zoom label present', (await zoomLabel.count()) > 0);
  const startZoom = (await zoomLabel.textContent())?.trim();
  await page.getByRole('button', { name: 'Zoom in' }).click();
  check('desktop-main: zoom in updates label', await waitZoom('125%'), `start ${startZoom}; now ${await zoomLabel.textContent()}`);
  await page.getByRole('button', { name: 'Zoom out' }).click();
  check('desktop-main: zoom out updates label', await waitZoom('100%'), String(await zoomLabel.textContent()));
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await waitZoom('125%');
  await page.getByRole('button', { name: 'Fit to width' }).click();
  check('desktop-main: fit resets zoom', await waitZoom('100%'), String(await zoomLabel.textContent()));

  // Start over
  const startOver = page.getByRole('button', { name: 'Start over' });
  if (await startOver.count()) {
    await startOver.click();
    check('desktop-main: Start over clears result', (await downloadLink(page).count()) === 0);
    check('desktop-main: Start over clears selection', (await page.locator('[data-selection]').isHidden()) || (await page.getByText('locked-simple-3p-audit-secret-1.pdf').count()) === 0);
  } else {
    fail('Start over control missing', 'no Start over button after result');
  }
});

// ---------- Non-encrypted input ----------
await scenario('desktop-already-unencrypted', {}, async ({ page, fail }) => {
  await choosePdf(page, `${CORPUS}/simple-3p.pdf`);
  await passwordField(page).fill('anything');
  await runButton(page).click();
  await page.getByRole('alert').filter({ hasText: 'This PDF already opens without encryption.' }).waitFor({ timeout: 30000 });
  check('already-unencrypted: documented message', true);
  await expectNoDownload(page, 'already unencrypted', fail);
});

// ---------- Twelve pages ----------
await scenario('desktop-twelve-pages', {}, async ({ page, fail }) => {
  await uploadLocked(page, fixtures.locked12);
  await passwordField(page).fill(fixtures.password12);
  await runButton(page).click();
  await downloadLink(page).waitFor({ timeout: 60000 });
  const [download] = await Promise.all([page.waitForEvent('download'), downloadLink(page).click()]);
  const saved = out('download-twelve-pages-unlocked.pdf');
  await download.saveAs(saved);
  const opened = await readPdf(await fs.readFile(saved));
  check('twelve-pages: unlocked copy has 12 pages', opened.numPages === 12, `got ${opened.numPages}`);
});

// ---------- Unicode password ----------
await scenario('desktop-unicode-password', {}, async ({ page, fail }) => {
  await uploadLocked(page, fixtures.lockedUnicode);
  await passwordField(page).fill(fixtures.passwordUnicode);
  await runButton(page).click();
  const appeared = await downloadLink(page).waitFor({ timeout: 60000 }).then(() => true).catch(() => false);
  if (!appeared) {
    fail('unicode password unlock', `no download; alert: ${await alertText(page)}`);
    return;
  }
  const [download] = await Promise.all([page.waitForEvent('download'), downloadLink(page).click()]);
  const saved = out('download-unicode-unlocked.pdf');
  await download.saveAs(saved);
  const opened = await readPdf(await fs.readFile(saved));
  check('unicode password: unlocked copy opens', opened.numPages === 3, `got ${opened.numPages}`);
});

// ---------- Unknown-password corpus file ----------
await scenario('desktop-corpus-protected', {}, async ({ page, fail }) => {
  await uploadLocked(page, `${CORPUS}/protected.pdf`);
  await passwordField(page).fill('not-the-password');
  await runButton(page).click();
  const alertAppeared = await page.getByRole('alert').filter({ hasText: 'Enter the correct PDF password.' }).waitFor({ timeout: 30000 }).then(() => true).catch(() => false);
  check('corpus protected.pdf: wrong password rejected', alertAppeared, await alertText(page));
  await expectNoDownload(page, 'corpus protected.pdf', fail);
});

// ---------- Invalid inputs ----------
for (const [label, file] of [
  ['corrupt', `${CORPUS}/corrupt.pdf`],
  ['zero-byte', `${CORPUS}/zero-byte.pdf`],
  ['not-a-pdf', `${CORPUS}/not-a-pdf.pdf`],
]) {
  await scenario(`desktop-invalid-${label}`, {}, async ({ page, fail }) => {
    await choosePdf(page, file);
    const workspaceShown = await page.locator('[data-generic-workspace]').isVisible().catch(() => false);
    if (!workspaceShown) {
      const groupError = (await page.locator('[data-group-error]').first().textContent())?.trim() ?? '';
      check(`invalid ${label}: rejected at selection with a message`, groupError.length > 0, groupError);
      check(`invalid ${label}: no password field shown`, await passwordField(page).isHidden());
      await expectNoDownload(page, `invalid ${label}`, fail);
      return;
    }
    await passwordField(page).fill('audit-secret-1');
    await runButton(page).click();
    const settled = await Promise.race([
      page.getByRole('alert').waitFor({ timeout: 90000 }).then(() => 'alert'),
      page.locator('[data-group-error]').filter({ hasText: /./ }).waitFor({ timeout: 90000 }).then(() => 'group-error'),
    ]).catch(() => 'timeout');
    const alert = await alertText(page);
    const groupError = (await page.locator('[data-group-error]').first().textContent())?.trim() ?? '';
    check(`invalid ${label}: shows an error`, settled !== 'timeout', `${settled}; alert="${alert}"; group="${groupError}"`);
    await expectNoDownload(page, `invalid ${label}`, fail);
    check(`invalid ${label}: Unlock button re-enabled`, await runButton(page).isEnabled());
    check(`invalid ${label}: no stuck busy state`, (await page.locator('form[aria-busy="true"]').count()) === 0);
  });
}

// ---------- Input guards and drag-drop ----------
await scenario('desktop-input-guards', {}, async ({ page, fail }) => {
  // More than one file is rejected (drag-and-drop can carry several).
  const twoFiles = await page.evaluateHandle(({ a, b }) => {
    const dt = new DataTransfer();
    dt.items.add(new File([new Uint8Array(a.data)], a.name, { type: 'application/pdf' }));
    dt.items.add(new File([new Uint8Array(b.data)], b.name, { type: 'application/pdf' }));
    return dt;
  }, {
    a: { data: [...await fs.readFile(fixtures.locked3)], name: 'a.pdf' },
    b: { data: [...await fs.readFile(fixtures.locked12)], name: 'b.pdf' },
  });
  await page.dispatchEvent('[data-drop-zone]', 'drop', { dataTransfer: twoFiles });
  await page.waitForTimeout(800);
  const multiError = (await page.locator('[data-group-error]').first().textContent())?.trim() ?? '';
  check('input-guards: two files rejected with a message', multiError.length > 0, multiError);
  check('input-guards: no workspace for two files', await page.locator('[data-generic-workspace]').isHidden());

  // Unsupported file type is rejected.
  const chooser2 = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose PDF', exact: true }).click();
  await (await chooser2).setFiles(`${CORPUS}/unicode.txt`);
  await page.waitForTimeout(800);
  const typeError = (await page.locator('[data-group-error]').first().textContent())?.trim() ?? '';
  check('input-guards: non-PDF rejected with a message', typeError.length > 0, typeError);

  // Drag-and-drop a valid file onto the drop zone.
  const bytes = [...await fs.readFile(fixtures.locked3)];
  const dataTransfer = await page.evaluateHandle(({ data, name }) => {
    const dt = new DataTransfer();
    dt.items.add(new File([new Uint8Array(data)], name, { type: 'application/pdf' }));
    return dt;
  }, { data: bytes, name: 'locked-simple-3p-audit-secret-1.pdf' });
  await page.dispatchEvent('[data-drop-zone]', 'drop', { dataTransfer });
  const dropped = await page.getByText('Preview unavailable. You can still process this file.').waitFor({ timeout: 15000 }).then(() => true).catch(() => false);
  check('input-guards: drag-and-drop selects the file', dropped);
  check('input-guards: drag-and-drop enables Unlock', await runButton(page).isEnabled());

  // Real typing is capped at the 127-character maxlength.
  await passwordField(page).click();
  await page.keyboard.insertText('a'.repeat(200));
  const typed = await passwordField(page).inputValue();
  check('input-guards: maxlength caps typing at 127', typed.length === 127, `len ${typed.length}`);
  await runButton(page).click();
  await page.getByRole('alert').filter({ hasText: 'Enter the correct PDF password.' }).waitFor({ timeout: 30000 });
  check('input-guards: 127-char password reaches the engine', (await alertText(page)).includes('Enter the correct PDF password.'), await alertText(page));

  // A multibyte password over 127 UTF-8 bytes is explained.
  await passwordField(page).fill('é'.repeat(100));
  await runButton(page).click();
  const byteAlert = await page.getByRole('alert').waitFor({ timeout: 30000 }).then(() => alertText(page)).catch(() => '');
  check('input-guards: over-127-byte password explained', byteAlert.includes('Enter a password of 1 to 127 UTF-8 bytes.'), byteAlert);
  await expectNoDownload(page, 'over-long password', fail);
});

// ---------- Result-area controls ----------
async function unlockAndWait(page) {
  await uploadLocked(page, fixtures.locked3);
  await passwordField(page).fill(fixtures.password3);
  await runButton(page).click();
  await downloadLink(page).waitFor({ timeout: 60000 });
}

await scenario('desktop-result-controls', {}, async ({ page, fail }) => {
  await unlockAndWait(page);

  // Download-options chevron.
  const chevron = page.getByRole('button', { name: /Download options for/ });
  await chevron.click();
  check('result-controls: download menu expands', (await chevron.getAttribute('aria-expanded')) === 'true');
  const downloadMenu = page.getByRole('menu', { name: /Download options for/ });
  check('result-controls: download menu visible', await downloadMenu.isVisible());
  const [menuDownload] = await Promise.all([
    page.waitForEvent('download'),
    downloadMenu.getByRole('menuitem', { name: 'Download PDF', exact: true }).click(),
  ]);
  check('result-controls: menu Download PDF downloads', menuDownload.suggestedFilename().endsWith('-unlocked.pdf'), menuDownload.suggestedFilename());

  // Export As -> JPG/PNG (multi-page PDFs export as a zip of page images).
  const exportTrigger = page.getByRole('button', { name: 'Export As', exact: true });
  const exportMenu = page.getByRole('menu', { name: /as another format/ });
  for (const [format, magic, ext] of [['jpg', '504b0304', 'zip'], ['png', '504b0304', 'zip']]) {
    await exportTrigger.click();
    check(`result-controls: export menu expands (${format})`, (await exportTrigger.getAttribute('aria-expanded')) === 'true');
    const [dl] = await Promise.all([
      page.waitForEvent('download'),
      exportMenu.getByRole('menuitem', { name: `Image (.${format})` }).click(),
    ]);
    const saved = out(`export-multipage-${format}.${ext}`);
    await dl.saveAs(saved);
    const bytes = await fs.readFile(saved);
    const hex = bytes.subarray(0, 4).toString('hex');
    check(`result-controls: ${format.toUpperCase()} export downloads a valid archive`,
      hex === magic && dl.suggestedFilename().endsWith(`-${format}-pages.zip`), `${dl.suggestedFilename()} ${bytes.length}B ${hex}`);
  }

  // Single-page export produces a single image, not a zip.
  await page.goto(`${BASE}/app/unlock-pdf/`, { waitUntil: 'networkidle' });
  await uploadLocked(page, fixtures.lockedOne);
  await passwordField(page).fill(fixtures.password3);
  await runButton(page).click();
  await downloadLink(page).waitFor({ timeout: 60000 });
  const singleTrigger = page.getByRole('button', { name: 'Export As', exact: true });
  const singleMenu = page.getByRole('menu', { name: /as another format/ });
  for (const [format, magic] of [['jpg', 'ffd8'], ['png', '8950']]) {
    await singleTrigger.click();
    const [dl] = await Promise.all([
      page.waitForEvent('download'),
      singleMenu.getByRole('menuitem', { name: `Image (.${format})` }).click(),
    ]);
    const saved = out(`export-single-page.${format}`);
    await dl.saveAs(saved);
    const bytes = await fs.readFile(saved);
    const hex = bytes.subarray(0, 2).toString('hex');
    check(`result-controls: single-page ${format.toUpperCase()} export is an image`,
      hex === magic && dl.suggestedFilename().endsWith(`.${format}`), `${dl.suggestedFilename()} ${hex}`);
  }

  // Print icon: stub window.print, then wait for the print flow to invoke it.
  await page.evaluate(() => { window.__printCalls = 0; window.print = () => { window.__printCalls += 1; }; });
  await page.getByRole('button', { name: /Print result/ }).click();
  const printed = await page.waitForFunction(() => window.__printCalls > 0, undefined, { timeout: 90000 }).then(() => true).catch(() => false);
  const printStatus = (await page.locator('[data-status]').textContent())?.trim();
  check('result-controls: print icon reaches window.print', printed, `status="${printStatus}"`);
  check('result-controls: print status confirms the dialog', /Print dialog requested/.test(printStatus ?? ''), String(printStatus));

  // Continue links all resolve.
  const continueLinks = await page.locator('[data-results] a[href^="/"]').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
  check('result-controls: continue links present', continueLinks.length > 0, continueLinks.join(','));
  for (const href of continueLinks) {
    const res = await page.request.get(new URL(href, BASE).toString());
    if (res.status() !== 200) fail('continue link status', `${href} -> ${res.status()}`);
  }
  const showMore = page.getByRole('button', { name: 'Show more' });
  if (await showMore.count()) {
    const before = await page.locator('[data-results] a[href^="/"]').count();
    await showMore.click();
    const after = await page.locator('[data-results] a[href^="/"]').count();
    check('result-controls: Show more reveals links', after >= before, `${before} -> ${after}`);
    check('result-controls: Show more button toggles label', (await page.getByRole('button', { name: 'Show less' }).count()) === 1);
  }

  // Delete result: resets the whole form (same as Start over).
  await page.getByRole('button', { name: /Delete result/ }).click();
  await page.waitForTimeout(500);
  check('result-controls: Delete result removes the download', (await downloadLink(page).count()) === 0);
  check('result-controls: Delete result hides results', await page.locator('[data-results]').isHidden());
  check('result-controls: Delete result resets to the chooser', await page.locator('[data-generic-workspace]').isHidden());
  check('result-controls: Delete result announces the reset', /Cleared/.test((await page.locator('[data-status]').textContent()) ?? ''));
});

// ---------- Mobile main flow ----------
await scenario('mobile-main', { width: 390, height: 844 }, async ({ page, fail }) => {
  await uploadLocked(page, fixtures.locked3);
  await passwordField(page).fill('wrong');
  await runButton(page).click();
  await page.getByRole('alert').filter({ hasText: 'Enter the correct PDF password.' }).waitFor({ timeout: 30000 });
  await expectNoDownload(page, 'mobile wrong password', fail);
  await passwordField(page).fill(fixtures.password3);
  await runButton(page).click();
  await downloadLink(page).waitFor({ timeout: 60000 });
  check('mobile-main: download link appears', true);
  await page.screenshot({ path: out('mobile-result.png'), fullPage: true });
});

// ---------- Landing route layout (both viewports) ----------
for (const [label, width, height] of [['landing-desktop', 1440, 1000], ['landing-mobile', 390, 844]]) {
  await scenario(label, { width, height, route: '/pdf-tools/unlock-pdf/' }, async ({ page, fail }) => {
    const h1 = page.getByRole('heading', { level: 1 }).first();
    check(`${label}: H1 visible`, await h1.isVisible());
    const choose = page.getByRole('button', { name: 'Choose PDF', exact: true });
    check(`${label}: tool embed has Choose PDF`, (await choose.count()) > 0 && (await choose.isEnabled()));
    await page.screenshot({ path: out(`${label}.png`), fullPage: true });
  });
}

// ---------- App route mobile overflow with selected file + error ----------
await scenario('mobile-error-state', { width: 390, height: 844 }, async ({ page, fail }) => {
  await uploadLocked(page, fixtures.locked3);
  await passwordField(page).fill('wrong');
  await runButton(page).click();
  await page.getByRole('alert').filter({ hasText: 'Enter the correct PDF password.' }).waitFor({ timeout: 30000 });
  await page.screenshot({ path: out('mobile-error-state.png'), fullPage: true });
});

await browser.close();

console.log(`\n${results.length - failures}/${results.length} checks passed; ${failures} failed`);
process.exitCode = failures ? 1 : 0;
