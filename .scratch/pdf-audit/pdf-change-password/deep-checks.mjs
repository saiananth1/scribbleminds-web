import { chromium } from 'playwright';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { readFile, writeFile } from 'node:fs/promises';
import { encrypt } from '@arshad-shah/qpdf-wasm';
import path from 'node:path';

const BASE = 'http://127.0.0.1:4361';
const OUT = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-change-password';
const downloadsDir = path.join(OUT, 'downloads');
const APP = `${BASE}/app/pdf-change-password/`;

// Fixtures: encrypted acroform + unicode old password.
const acroformBytes = await readFile('/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files/acroform.pdf');
await writeFile(`${OUT}/acroform-oldpass.pdf`, (await encrypt(acroformBytes, { userPassword: 'oldpass123', ownerPassword: 'owner-secret-xyz' })).bytes);
await writeFile(`${OUT}/simple-3p-unicode-old.pdf`, (await encrypt(await readFile('/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files/simple-3p.pdf'), { userPassword: 'pässwörd-旧-🔑', ownerPassword: 'owner-secret-xyz' })).bytes);

async function fieldsOf(bytes, password) {
  const task = getDocument({ data: new Uint8Array(bytes), password, useSystemFonts: true });
  const pdf = await task.promise;
  const fields = await pdf.getFieldObjects();
  const pages = pdf.numPages;
  await task.destroy();
  return { pages, fields: fields ? Object.entries(fields).map(([k, v]) => `${k}:${(v ?? []).map(f => f.fieldName).join(',')}`) : [] };
}

const browser = await chromium.launch();

async function runAndDownload(file, oldPassword, newPassword, saveAs) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(APP, { waitUntil: 'domcontentloaded' });
  await page.locator('#wb-pdf-change-password-file').setInputFiles(file);
  await page.waitForSelector('form[data-wb-stage="workspace"]');
  await page.locator('#wb-pdf-change-password-oldPassword').fill(oldPassword);
  await page.locator('#wb-pdf-change-password-newPassword').fill(newPassword);
  await page.locator('[data-wb-run]').click();
  await page.waitForFunction(() => {
    const err = document.querySelector('#wb-error');
    const dl = document.querySelector('[data-wb-actions] a[download]');
    return (err && !err.hidden && err.textContent.trim()) || dl;
  }, null, { timeout: 30000 });
  const error = await page.locator('#wb-error').evaluate(el => el.hidden ? '' : el.textContent.trim());
  let saved;
  let continueLinks = [];
  if (await page.locator('[data-wb-actions] a[download]').count()) {
    continueLinks = await page.locator('.wb-pdf-result a[href^="/"]').evaluateAll(links => links.map(a => a.getAttribute('href')));
    const [download] = await Promise.all([page.waitForEvent('download'), page.locator('[data-wb-actions] a[download]').first().click()]);
    saved = path.join(downloadsDir, saveAs);
    await download.saveAs(saved);
  }
  await context.close();
  return { error, saved, continueLinks, errors };
}

// Acroform through the tool.
const before = await fieldsOf(acroformBytes, undefined).catch(e => ({ error: String(e) }));
const acro = await runAndDownload(`${OUT}/acroform-oldpass.pdf`, 'oldpass123', 'formpass999', 'acroform-new.pdf');
const after = acro.saved ? await fieldsOf(await readFile(acro.saved), 'formpass999') : null;
console.log('ACROFORM before:', JSON.stringify(before));
console.log('ACROFORM run:', JSON.stringify(acro));
console.log('ACROFORM after:', JSON.stringify(after));

// Unicode old password.
const uni = await runAndDownload(`${OUT}/simple-3p-unicode-old.pdf`, 'pässwörd-旧-🔑', 'ascii-new-pass', 'unicode-old-changed.pdf');
console.log('UNICODE OLD run:', JSON.stringify(uni));
if (uni.saved) {
  const v = await fieldsOf(await readFile(uni.saved), 'ascii-new-pass').catch(e => ({ error: String(e) }));
  console.log('UNICODE OLD download opens with new pass:', JSON.stringify(v));
  const oldTry = await fieldsOf(await readFile(uni.saved), 'pässwörd-旧-🔑').catch(e => ({ error: String(e) }));
  console.log('UNICODE OLD download with old pass:', JSON.stringify(oldTry));
}

// Control inventory + password field attributes on both routes, both viewports.
for (const route of [APP, `${BASE}/pdf-tools/pdf-change-password/`]) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await page.goto(route, { waitUntil: 'domcontentloaded' });
  const inventory = await page.evaluate(() => {
    const fields = [...document.querySelectorAll('[data-wb-field]')].map(el => ({
      id: el.id, tag: el.tagName, type: el.getAttribute('type'), name: el.getAttribute('name'), visible: !!(el.offsetWidth || el.offsetHeight),
    }));
    return { fields, hasConfirm: !!document.querySelector('[id*=confirm], [name*=confirm]'), hasPermissions: !!document.querySelector('[id*=permission], [name*=permission], [type=checkbox]') };
  });
  console.log('CONTROLS', route, JSON.stringify(inventory));
  await context.close();
}

// Continue links resolve?
{
  const context = await browser.newContext();
  const page = await context.newPage();
  for (const href of ['/pdf-tools/protect-pdf/', '/pdf-tools/unlock-pdf/', '/pdf-tools/pdf-restrict/']) {
    const res = await page.goto(BASE + href, { waitUntil: 'domcontentloaded' });
    console.log('continue link', href, res.status());
  }
  await context.close();
}

await browser.close();
