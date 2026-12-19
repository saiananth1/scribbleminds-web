import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';
import { PDFDocument } from 'pdf-lib';
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage();
await page.goto('http://127.0.0.1:4361/app/fill-pdf-form/');
await page.locator('input[type=file]').first().setInputFiles('.scratch/pdf-audit/fill-pdf-form/fixtures/dropdown-display.pdf');
await page.waitForTimeout(1500);
const select = page.locator('select').first();
console.log('shown value:', await select.inputValue(), 'label:', await select.locator('option:checked').innerText());
const download = async (label) => {
  const link = page.locator('[data-wb-actions] a, [data-actions] a, a[download]').first();
  const [d] = await Promise.all([page.waitForEvent('download'), link.click()]);
  const bytes = await readFile(await d.path());
  const doc = await PDFDocument.load(bytes);
  const f = doc.getForm().getFields()[0];
  console.log(label, '-> /V:', JSON.stringify(f.acroField.dict.lookup ? String(f.acroField.dict.get(doc.context.obj('V') ?? '') ?? '') : ''));
  return bytes;
};
// Save untouched
await page.getByRole('button', { name: /Save filled PDF/ }).click().catch(e => console.log('save click', e.message.slice(0,60)));
await page.waitForTimeout(2500);
const links = await page.locator('a[download]').count();
console.log('download links:', links);
if (links) {
  const [d] = await Promise.all([page.waitForEvent('download'), page.locator('a[download]').first().click()]);
  const bytes = await readFile(await d.path());
  const doc = await PDFDocument.load(bytes);
  const form = doc.getForm();
  console.log('untouched save /V:', JSON.stringify(form.getDropdown('state')?.getSelected()));
}
await browser.close();
