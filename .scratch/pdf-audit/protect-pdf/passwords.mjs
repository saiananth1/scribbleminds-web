import { launch, newPage, openTool, pickPdf, openField, confirmField, clickProtect, waitForOutcome, saveDownload, tryReadPdf, summarizeProblems, screenshot, CORPUS } from './helpers.mjs';
import { readFile } from 'node:fs/promises';

const DIR = new URL('.', import.meta.url).pathname;
const FILE = `${CORPUS}/one-page.pdf`;
const browser = await launch();
const { context, page, problems } = await newPage(browser);

async function fresh() {
  await openTool(page);
  await pickPdf(page, FILE);
}

async function protectAndGet(password, confirm) {
  await fresh();
  if (password !== undefined) await openField(page).fill(password);
  if (confirm !== undefined) await confirmField(page).fill(confirm);
  await clickProtect(page);
  return waitForOutcome(page);
}

async function protectAndVerify(label, password) {
  const outcome = await protectAndGet(password, password);
  const record = { label, passwordBytes: new TextEncoder().encode(password).byteLength, outcome: outcome.kind, message: outcome.message };
  if (outcome.kind === 'download') {
    const { path, suggestedFilename } = await saveDownload(page);
    const bytes = await readFile(path);
    record.filename = suggestedFilename;
    record.noPassword = await tryReadPdf(bytes);
    record.withPassword = await tryReadPdf(bytes, password);
    record.verdict = record.noPassword.ok === false && record.withPassword.ok === true ? 'OK' : 'FAIL';
  } else {
    record.verdict = 'FAIL';
    record.shot = await screenshot(page, DIR, `password-${label.replace(/[^a-z0-9]+/gi, '-')}`);
  }
  console.log(JSON.stringify(record));
}

try {
  // 1. Empty fields.
  let outcome = await protectAndGet('', '');
  const fieldErrors = await page.locator('[data-option-error]:visible').allInnerTexts();
  const summary = await page.locator('[data-error-summary] [data-error]').innerText().catch(() => '');
  const hasDownload = await page.getByRole('link', { name: /Download PDF/ }).count();
  console.log(JSON.stringify({ label: 'empty', outcome, fieldErrors, summary, hasDownload, verdict: outcome.kind !== 'download' && !hasDownload ? 'OK' : 'FAIL' }));

  // 2. Empty open password, filled confirm.
  outcome = await protectAndGet('', 'abc');
  console.log(JSON.stringify({ label: 'empty-open', outcome, hasDownload: await page.getByRole('link', { name: /Download PDF/ }).count() }));

  // 3. Mismatch.
  outcome = await protectAndGet('Audit-Pass-123', 'Audit-Pass-124');
  console.log(JSON.stringify({ label: 'mismatch', outcome, hasDownload: await page.getByRole('link', { name: /Download PDF/ }).count() }));

  // 4. One character.
  await protectAndVerify('one-char', 'a');

  // 5. 127 ASCII characters (127 bytes).
  await protectAndVerify('127-ascii', 'x'.repeat(127));

  // 6. 128+ typed characters: field must cap at 127.
  await fresh();
  await openField(page).pressSequentially('y'.repeat(140), { delay: 0 });
  const openValueLength = (await openField(page).inputValue()).length;
  await confirmField(page).pressSequentially('y'.repeat(140), { delay: 0 });
  const confirmValueLength = (await confirmField(page).inputValue()).length;
  await clickProtect(page);
  outcome = await waitForOutcome(page);
  const capRecord = { label: '128-plus', openValueLength, confirmValueLength, outcome: outcome.kind, verdict: openValueLength === 127 && confirmValueLength === 127 && outcome.kind === 'download' ? 'OK' : 'FAIL' };
  if (outcome.kind === 'download') {
    const { path } = await saveDownload(page);
    const bytes = await readFile(path);
    capRecord.withPassword = (await tryReadPdf(bytes, 'y'.repeat(127))).ok;
    capRecord.noPassword = (await tryReadPdf(bytes)).ok;
    capRecord.verdict = capRecord.openValueLength === 127 && capRecord.withPassword && !capRecord.noPassword ? 'OK' : 'FAIL';
  }
  console.log(JSON.stringify(capRecord));

  // 7. Unicode password within 127 bytes.
  await protectAndVerify('unicode-17-bytes', 'Montréal-étoile');

  // 8. Exact 127 bytes made of multi-byte characters (63 x é + a = 127 bytes, 64 chars).
  await protectAndVerify('unicode-127-bytes', 'é'.repeat(63) + 'a');

  // 9. Unicode over 127 bytes but under 127 characters (64 x é = 128 bytes).
  const over = 'é'.repeat(64);
  outcome = await protectAndGet(over, over);
  console.log(JSON.stringify({ label: 'unicode-128-bytes', chars: over.length, bytes: new TextEncoder().encode(over).byteLength, outcome, hasDownload: await page.getByRole('link', { name: /Download PDF/ }).count() }));
} finally {
  console.log('problems', JSON.stringify(summarizeProblems(problems)));
  await context.close();
  await browser.close();
}
