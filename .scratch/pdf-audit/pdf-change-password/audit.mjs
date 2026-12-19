import { chromium } from 'playwright';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const BASE = 'http://127.0.0.1:4361';
const OUT = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-change-password';
const CORPUS = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const APP = `${BASE}/app/pdf-change-password/`;
const LANDING = `${BASE}/pdf-tools/pdf-change-password/`;

await mkdir(OUT, { recursive: true });
const downloadsDir = path.join(OUT, 'downloads');
await mkdir(downloadsDir, { recursive: true });

const browser = await chromium.launch();
const results = [];

function attach(page) {
  const log = { consoleErrors: [], pageErrors: [], failedRequests: [] };
  page.on('console', (m) => {
    if (m.type() === 'error') log.consoleErrors.push(m.text().slice(0, 500));
  });
  page.on('pageerror', (e) => log.pageErrors.push(String(e).slice(0, 500)));
  page.on('requestfailed', (r) => {
    const failure = r.failure();
    if (failure && !/net::ERR_ABORTED/.test(failure.errorText)) {
      log.failedRequests.push(`${r.method()} ${r.url().slice(0, 300)} :: ${failure.errorText}`);
    }
  });
  return log;
}

async function open(route, viewport) {
  const context = await browser.newContext({ viewport, acceptDownloads: true });
  const page = await context.newPage();
  const log = attach(page);
  await page.goto(route, { waitUntil: 'domcontentloaded' });
  return { context, page, log };
}

const ctl = {
  file: '#wb-pdf-change-password-file',
  old: '#wb-pdf-change-password-oldPassword',
  new: '#wb-pdf-change-password-newPassword',
  run: '[data-wb-run]',
  error: '#wb-error',
  status: '[data-wb-status]',
  meta: '[data-wb-meta]',
  actions: '[data-wb-actions]',
};

async function runTool({ route = APP, viewport = { width: 1440, height: 1000 }, file, oldPassword, newPassword, clickOnly = false, saveAs, label, screenshot = false }) {
  const { context, page, log } = await open(route, viewport);
  const scenario = { label, route, viewport: `${viewport.width}x${viewport.height}`, file: file ? path.basename(file) : null, oldPassword, newPassword, ...log };
  try {
    if (file) {
      await page.locator(ctl.file).setInputFiles(file);
      await page.waitForSelector('form[data-wb-stage="workspace"]', { timeout: 15000 });
    }
    if (oldPassword !== undefined) await page.locator(ctl.old).fill(oldPassword);
    if (newPassword !== undefined) await page.locator(ctl.new).fill(newPassword);
    if (oldPassword !== undefined && newPassword !== undefined) await page.locator(ctl.run).click();

    // Wait for either an error or a download action.
    await page.waitForFunction(() => {
      const err = document.querySelector('#wb-error');
      const dl = document.querySelector('[data-wb-actions] a[download]');
      return (err && !err.hidden && err.textContent.trim()) || dl;
    }, null, { timeout: 30000 });

    scenario.error = await page.locator(ctl.error).evaluate((el) => (el.hidden ? '' : el.textContent.trim())).catch(() => '');
    scenario.status = await page.locator(ctl.status).textContent().catch(() => '');
    scenario.meta = await page.locator(ctl.meta).evaluate((el) => (el.hidden ? '' : el.textContent.trim())).catch(() => '');
    const link = page.locator('[data-wb-actions] a[download]').first();
    scenario.downloadOffered = await link.count() > 0;
    if (scenario.downloadOffered) {
      scenario.filename = await link.getAttribute('download');
      const [download] = await Promise.all([page.waitForEvent('download', { timeout: 15000 }), link.click()]);
      const dest = path.join(downloadsDir, saveAs ?? `${label}.pdf`);
      await download.saveAs(dest);
      scenario.savedAs = dest;
    }
    if (screenshot) {
      scenario.screenshot = path.join(OUT, `${label}.png`);
      await page.screenshot({ path: scenario.screenshot, fullPage: false });
    }
  } catch (e) {
    scenario.harnessError = String(e).slice(0, 800);
    const shot = path.join(OUT, `${label}-harness-error.png`);
    await page.screenshot({ path: shot }).catch(() => {});
    scenario.screenshot = shot;
  } finally {
    results.push(scenario);
    await context.close();
  }
  return scenario;
}

async function verifyWithPdfjs(file, password) {
  const bytes = await readFile(file);
  try {
    const pdf = await getDocument({ data: new Uint8Array(bytes), password, useSystemFonts: true }).promise;
    const pages = pdf.numPages;
    await pdf.destroy();
    return { ok: true, pages };
  } catch (e) {
    return { ok: false, name: e?.name, code: e?.code, message: String(e?.message).slice(0, 200) };
  }
}

// ---------- A. corpus acceptance ----------
const corpus = ['simple-3p.pdf', 'twelve-pages.pdf', 'corrupt.pdf', 'zero-byte.pdf', 'not-a-pdf.pdf', 'protected.pdf', 'attachment.pdf', 'acroform.pdf'];
for (const name of corpus) {
  await runTool({ file: `${CORPUS}/${name}`, oldPassword: 'oldpass123', newPassword: 'newpass456', label: `corpus-${name.replace(/\.pdf$/, '')}` });
}

// ---------- B. happy path: simple-3p encrypted, desktop, app route ----------
const happy = await runTool({ file: `${OUT}/simple-3p-oldpass.pdf`, oldPassword: 'oldpass123', newPassword: 'newpass456', label: 'happy-simple-3p', saveAs: 'simple-3p-new.pdf' });
if (happy.savedAs) {
  happy.reopenNew = await verifyWithPdfjs(happy.savedAs, 'newpass456');
  happy.reopenOld = await verifyWithPdfjs(happy.savedAs, 'oldpass123');
    happy.reopenOwnerSecret = await verifyWithPdfjs(happy.savedAs, 'owner-secret-xyz');
  happy.reopenEmpty = await verifyWithPdfjs(happy.savedAs, '');
}

// ---------- C. happy path: twelve-pages encrypted, mobile, landing route ----------
const happyMobile = await runTool({
  route: LANDING,
  viewport: { width: 390, height: 844 },
  file: `${OUT}/twelve-pages-oldpass.pdf`,
  oldPassword: 'oldpass123',
  newPassword: 'mobilepass789',
  label: 'happy-mobile-twelve-pages',
  saveAs: 'twelve-pages-new.pdf',
});
if (happyMobile.savedAs) {
  happyMobile.reopenNew = await verifyWithPdfjs(happyMobile.savedAs, 'mobilepass789');
  happyMobile.reopenOld = await verifyWithPdfjs(happyMobile.savedAs, 'oldpass123');
}

// ---------- D. unicode new password ----------
const unicodeNew = 'pässwörd-日本語-🔐';
const happyUnicode = await runTool({ file: `${OUT}/attachment-oldpass.pdf`, oldPassword: 'oldpass123', newPassword: unicodeNew, label: 'happy-unicode-new', saveAs: 'attachment-unicode-new.pdf' });
if (happyUnicode.savedAs) {
  happyUnicode.reopenNew = await verifyWithPdfjs(happyUnicode.savedAs, unicodeNew);
  happyUnicode.reopenOld = await verifyWithPdfjs(happyUnicode.savedAs, 'oldpass123');
}

// ---------- E. invalid inputs ----------
await runTool({ file: `${OUT}/simple-3p-oldpass.pdf`, oldPassword: '', newPassword: 'newpass456', label: 'invalid-empty-old' });
await runTool({ file: `${OUT}/simple-3p-oldpass.pdf`, oldPassword: 'oldpass123', newPassword: '', label: 'invalid-empty-new' });
await runTool({ file: `${OUT}/simple-3p-oldpass.pdf`, oldPassword: 'oldpass123', newPassword: 'oldpass123', label: 'invalid-same-password' });
await runTool({ file: `${CORPUS}/protected.pdf`, oldPassword: 'definitely-wrong', newPassword: 'newpass456', label: 'invalid-wrong-old-protected' });
await runTool({ file: `${OUT}/simple-3p-oldpass.pdf`, oldPassword: 'wrongpass', newPassword: 'newpass456', label: 'invalid-wrong-old' });
await runTool({ file: `${OUT}/simple-3p-oldpass.pdf`, oldPassword: 'oldpass123', newPassword: 'x', label: 'short-new-password-1char', saveAs: 'short-new.pdf' });
await runTool({ oldPassword: 'a', newPassword: 'b', label: 'invalid-no-file' });

// ---------- F. layout overflow ----------
async function layoutCheck(route, viewport, label, withFile) {
  const { context, page, log } = await open(route, viewport);
  const scenario = { label, route, viewport: `${viewport.width}x${viewport.height}`, ...log };
  try {
    if (withFile) {
      await page.locator(ctl.file).setInputFiles(`${OUT}/simple-3p-oldpass.pdf`);
      await page.waitForSelector('form[data-wb-stage="workspace"]', { timeout: 15000 });
      await page.locator(ctl.old).fill('oldpass123');
      await page.locator(ctl.new).fill('newpass456');
      await page.locator(ctl.run).click();
      await page.waitForFunction(() => document.querySelector('[data-wb-actions] a[download]'), null, { timeout: 30000 });
    } else if (route === APP) {
      await page.waitForSelector('form[data-wb-stage="app-empty"]', { timeout: 15000 });
    }
    scenario.overflow = await page.evaluate(() => {
      const doc = document.documentElement;
      const offenders = [];
      for (const el of document.querySelectorAll('body *')) {
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) continue;
        if (r.right > window.innerWidth + 1 || r.left < -1) {
          const style = getComputedStyle(el);
          if (style.position === 'fixed' || style.visibility === 'hidden' || style.display === 'none') continue;
          offenders.push(`${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}${el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).join('.') : ''} [${Math.round(r.left)}..${Math.round(r.right)}]`);
        }
      }
      return { docScrollWidth: doc.scrollWidth, innerWidth: window.innerWidth, horizontal: doc.scrollWidth > window.innerWidth + 1, offenders: offenders.slice(0, 15) };
    });
    scenario.screenshot = path.join(OUT, `${label}.png`);
    await page.screenshot({ path: scenario.screenshot, fullPage: false });
  } catch (e) {
    scenario.harnessError = String(e).slice(0, 800);
  } finally {
    results.push(scenario);
    await context.close();
  }
}

await layoutCheck(APP, { width: 1440, height: 1000 }, 'layout-app-empty-desktop', false);
await layoutCheck(APP, { width: 390, height: 844 }, 'layout-app-empty-mobile', false);
await layoutCheck(APP, { width: 1440, height: 1000 }, 'layout-workspace-desktop', true);
await layoutCheck(APP, { width: 390, height: 844 }, 'layout-workspace-mobile', true);
await layoutCheck(LANDING, { width: 1440, height: 1000 }, 'layout-landing-desktop', false);
await layoutCheck(LANDING, { width: 390, height: 844 }, 'layout-landing-mobile', false);

await browser.close();
await writeFile(path.join(OUT, 'audit-results.json'), JSON.stringify(results, null, 2));
for (const r of results) {
  console.log(JSON.stringify({ label: r.label, error: r.error, download: r.downloadOffered, filename: r.filename, meta: r.meta,
    reopenNew: r.reopenNew, reopenOld: r.reopenOld, reopenOwnerSecret: r.reopenOwnerSecret, reopenEmpty: r.reopenEmpty,
    overflow: r.overflow ? r.overflow.horizontal : undefined,
    consoleErrors: r.consoleErrors?.length, pageErrors: r.pageErrors?.length, failedRequests: r.failedRequests?.length,
    harnessError: r.harnessError }));
}
