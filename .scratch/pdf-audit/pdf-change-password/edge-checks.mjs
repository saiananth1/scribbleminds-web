import { chromium } from 'playwright';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { readFile, writeFile } from 'node:fs/promises';
import { encrypt } from '@arshad-shah/qpdf-wasm';
import path from 'node:path';

const BASE = 'http://127.0.0.1:4361';
const OUT = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-change-password';
const APP = `${BASE}/app/pdf-change-password/`;
const downloadsDir = path.join(OUT, 'downloads');

// Owner-password-only file (empty user password): opens with no prompt.
await writeFile(`${OUT}/owner-only.pdf`, (await encrypt(await readFile('/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files/simple-3p.pdf'), { userPassword: '', ownerPassword: 'ownerpass777' })).bytes);

async function opensWith(file, password) {
  const bytes = await readFile(file);
  const task = getDocument({ data: new Uint8Array(bytes), password, useSystemFonts: true });
  try { const pdf = await task.promise; const n = pdf.numPages; await task.destroy(); return { ok: true, pages: n }; }
  catch (e) { await task.destroy(); return { ok: false, name: e?.name, message: String(e?.message).slice(0, 100) }; }
}

const browser = await chromium.launch();

async function scenario(label, fn) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
  await page.goto(APP, { waitUntil: 'domcontentloaded' });
  try {
    await fn(page, context);
  } catch (e) {
    console.log(label, 'HARNESS ERROR', String(e).slice(0, 400));
  }
  console.log(label, 'errors:', JSON.stringify(errors));
  await context.close();
}

async function loadFile(page, file) {
  await page.locator('#wb-pdf-change-password-file').setInputFiles(file);
  await page.waitForSelector('form[data-wb-stage="workspace"]');
}

// 1. Very long new password (200 chars).
await scenario('long-password', async (page, context) => {
  await loadFile(page, `${OUT}/simple-3p-oldpass.pdf`);
  const long = 'L'.repeat(200);
  await page.locator('#wb-pdf-change-password-oldPassword').fill('oldpass123');
  await page.locator('#wb-pdf-change-password-newPassword').fill(long);
  await page.locator('[data-wb-run]').click();
  await page.waitForFunction(() => {
    const err = document.querySelector('#wb-error');
    const dl = document.querySelector('[data-wb-actions] a[download]');
    return (err && !err.hidden && err.textContent.trim()) || dl;
  }, null, { timeout: 30000 });
  const err = await page.locator('#wb-error').evaluate(el => el.hidden ? '' : el.textContent.trim());
  console.log('long-password error:', JSON.stringify(err), 'download:', await page.locator('[data-wb-actions] a[download]').count());
  if (await page.locator('[data-wb-actions] a[download]').count()) {
    const [d] = await Promise.all([page.waitForEvent('download'), page.locator('[data-wb-actions] a[download]').first().click()]);
    const dest = path.join(downloadsDir, 'long-password.pdf');
    await d.saveAs(dest);
    console.log('long-password download opens with long:', JSON.stringify(await opensWith(dest, long)));
  }
});

// 2. Owner-only protected file, old = owner password.
await scenario('owner-only-with-owner-pass', async (page) => {
  console.log('owner-only fixture opens with empty:', JSON.stringify(await opensWith(`${OUT}/owner-only.pdf`, '')));
  await loadFile(page, `${OUT}/owner-only.pdf`);
  await page.locator('#wb-pdf-change-password-oldPassword').fill('ownerpass777');
  await page.locator('#wb-pdf-change-password-newPassword').fill('brandnew123');
  await page.locator('[data-wb-run]').click();
  await page.waitForFunction(() => {
    const err = document.querySelector('#wb-error');
    const dl = document.querySelector('[data-wb-actions] a[download]');
    return (err && !err.hidden && err.textContent.trim()) || dl;
  }, null, { timeout: 30000 });
  const err = await page.locator('#wb-error').evaluate(el => el.hidden ? '' : el.textContent.trim());
  console.log('owner-only error:', JSON.stringify(err), 'download:', await page.locator('[data-wb-actions] a[download]').count());
});

// 3. Owner-only protected file with empty old password (blocked client-side?).
await scenario('owner-only-empty-old', async (page) => {
  await loadFile(page, `${OUT}/owner-only.pdf`);
  await page.locator('#wb-pdf-change-password-newPassword').fill('brandnew123');
  await page.locator('[data-wb-run]').click();
  await page.waitForTimeout(800);
  const err = await page.locator('#wb-error').evaluate(el => el.hidden ? '' : el.textContent.trim());
  console.log('owner-only-empty-old error:', JSON.stringify(err));
});

// 4. Enter key submits.
await scenario('enter-key-submit', async (page) => {
  await loadFile(page, `${OUT}/simple-3p-oldpass.pdf`);
  await page.locator('#wb-pdf-change-password-oldPassword').fill('oldpass123');
  await page.locator('#wb-pdf-change-password-newPassword').fill('enterkey999');
  await page.locator('#wb-pdf-change-password-newPassword').press('Enter');
  await page.waitForFunction(() => {
    const err = document.querySelector('#wb-error');
    const dl = document.querySelector('[data-wb-actions] a[download]');
    return (err && !err.hidden && err.textContent.trim()) || dl;
  }, null, { timeout: 30000 }).catch(() => {});
  console.log('enter-key download:', await page.locator('[data-wb-actions] a[download]').count(),
    'error:', JSON.stringify(await page.locator('#wb-error').evaluate(el => el.hidden ? '' : el.textContent.trim())));
});

// 5. Double click run.
await scenario('double-click-run', async (page) => {
  await loadFile(page, `${OUT}/simple-3p-oldpass.pdf`);
  await page.locator('#wb-pdf-change-password-oldPassword').fill('oldpass123');
  await page.locator('#wb-pdf-change-password-newPassword').fill('doubleclick1');
  await page.locator('[data-wb-run]').click();
  await page.locator('[data-wb-run]').click({ force: true }).catch(() => {});
  await page.waitForFunction(() => document.querySelector('[data-wb-actions] a[download]'), null, { timeout: 30000 });
  await page.waitForTimeout(1500);
  console.log('double-click downloads:', await page.locator('[data-wb-actions] a[download]').count(), 'status:', JSON.stringify(await page.locator('[data-wb-status]').textContent()));
});

// 6. Drop a non-PDF via file input? input accept limits picker but setInputFiles bypasses. Use a .txt.
await scenario('non-pdf-extension', async (page) => {
  await page.locator('#wb-pdf-change-password-file').setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('not a pdf') });
  await page.waitForSelector('form[data-wb-stage="workspace"]');
  await page.locator('#wb-pdf-change-password-oldPassword').fill('a');
  await page.locator('#wb-pdf-change-password-newPassword').fill('b');
  await page.locator('[data-wb-run]').click();
  await page.waitForFunction(() => {
    const err = document.querySelector('#wb-error');
    const dl = document.querySelector('[data-wb-actions] a[download]');
    return (err && !err.hidden && err.textContent.trim()) || dl;
  }, null, { timeout: 30000 });
  console.log('non-pdf error:', JSON.stringify(await page.locator('#wb-error').evaluate(el => el.hidden ? '' : el.textContent.trim())),
    'filename:', await page.locator('[data-wb-actions] a[download]').first().getAttribute('download').catch(() => null));
});

await browser.close();
