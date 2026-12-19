import { chromium } from 'playwright';
import path from 'node:path';
import fs from 'node:fs';
import { PDFDocument } from 'pdf-lib';

const base = 'http://127.0.0.1:4361';
const root = '/Users/sai/Documents/Scribbleminds';
const scratch = path.join(root, '.scratch/pdf-audit/fill-pdf-form');
const fixtures = path.join(scratch, 'fixtures');
const downloads = path.join(scratch, 'downloads');
fs.mkdirSync(downloads, { recursive: true });
fs.mkdirSync(path.join(scratch, 'shots'), { recursive: true });

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const page = await context.newPage();
const logs = [];
page.on('console', (m) => { if (m.type() === 'error') logs.push('console: ' + m.text()); });
page.on('pageerror', (e) => logs.push('pageerror: ' + e.message));
page.on('requestfailed', (r) => logs.push('requestfailed: ' + r.url() + ' ' + r.failure()?.errorText));

const report = [];
function rec(name, value) { report.push({ check: name, value }); console.log(name, '=', JSON.stringify(value)); }

async function open(file) {
  await page.goto(base + '/pdf-tools/fill-pdf-form/', { waitUntil: 'networkidle' });
  await page.setInputFiles('[data-picker]', file);
  await page.waitForSelector('[data-workspace]:not([hidden])', { timeout: 20000 });
}

async function controlByLabel(text) {
  const label = page.locator('[data-fields] label', { hasText: text }).first();
  const id = await label.getAttribute('for');
  return page.locator(`[data-fields] #${id}`);
}

async function saveAndDownload(prefix) {
  await page.click('[data-save]');
  const outcome = await Promise.race([
    page.waitForSelector('[data-result]:not([hidden])', { timeout: 20000 }).then(() => 'saved'),
    page.waitForFunction(() => document.querySelector('[data-error]')?.textContent.trim(), null, { timeout: 20000 }).then(() => 'error'),
  ]);
  if (outcome === 'error') return { outcome, error: (await page.textContent('[data-error]')).trim() };
  const errorText = (await page.textContent('[data-error]')).trim();
  const summary = (await page.textContent('[data-summary]')).trim();
  const dl = page.waitForEvent('download');
  await page.click('[data-download]');
  const download = await dl;
  const ext = path.extname(download.suggestedFilename()) || '.pdf';
  const out = path.join(downloads, `${prefix}-${Date.now()}${ext}`);
  await download.saveAs(out);
  return { outcome, errorText, summary, filename: download.suggestedFilename(), path: out };
}

// ---------- multi-field fixture ----------
await open(path.join(fixtures, 'multi-field.pdf'));
rec('multi labels', await page.locator('[data-fields] label').allTextContents());
await (await controlByLabel('Applicant name')).fill('Ada Lovelace');
await (await controlByLabel('Address notes')).fill('Line one\nLine two');
const shortCode = await controlByLabel('Short code');
await shortCode.pressSequentially('ABCDEFGH');
rec('maxlength input value after typing 8 chars', await shortCode.inputValue());
await (await controlByLabel('Subscribe')).check();
await (await controlByLabel('Color choice')).selectOption('Green');
await (await controlByLabel('Size choice')).selectOption('Large');
rec('required field marker/required attr', await (await controlByLabel('Required email')).getAttribute('required'));
rec('skipped notice', (await page.textContent('[data-skipped]')).trim());

const first = await saveAndDownload('multi');
rec('multi save outcome', first);
if (first.outcome === 'saved') {
  const pdf = await PDFDocument.load(fs.readFileSync(first.path));
  const form = pdf.getForm();
  rec('multi pages', pdf.getPageCount());
  rec('multi applicant_name', form.getTextField('applicant_name').getText());
  rec('multi address_notes', form.getTextField('address_notes').getText());
  rec('multi short_code', form.getTextField('short_code').getText());
  rec('multi required_email (left empty)', form.getTextField('required_email').getText() ?? null);
  rec('multi subscribe', form.getCheckBox('subscribe').isChecked());
  rec('multi color_choice', form.getDropdown('color_choice').getSelected());
  rec('multi size_choice', form.getRadioGroup('size_choice').getSelected());
}

// clear dropdown + uncheck + save again
await (await controlByLabel('Color choice')).selectOption('');
await (await controlByLabel('Subscribe')).uncheck();
const second = await saveAndDownload('multi-cleared');
rec('multi cleared save outcome', second);
if (second.outcome === 'saved') {
  const pdf = await PDFDocument.load(fs.readFileSync(second.path));
  const form = pdf.getForm();
  rec('multi cleared color_choice', form.getDropdown('color_choice').getSelected());
  rec('multi cleared subscribe', form.getCheckBox('subscribe').isChecked());
}

// ---------- unicode / long ----------
await open(path.join(fixtures, 'unicode-long.pdf'));
const longText = 'Long value '.repeat(50).trim();
await (await controlByLabel('Full name')).fill('José Müller');
await (await controlByLabel('Long note')).fill(longText);
await (await controlByLabel('Country')).selectOption('United Kingdom');
const uni = await saveAndDownload('unicode-ok');
rec('unicode latin save outcome', uni);
if (uni.outcome === 'saved') {
  const pdf = await PDFDocument.load(fs.readFileSync(uni.path));
  const form = pdf.getForm();
  rec('unicode full_name', form.getTextField('full_name').getText());
  rec('unicode long_note length', form.getTextField('long_note').getText()?.length);
  rec('unicode country', form.getDropdown('country').getSelected());
  rec('unicode pages', pdf.getPageCount());
}

// unencodable CJK in text
await (await controlByLabel('Full name')).fill('日本語テスト');
const cjk = await saveAndDownload('unicode-cjk');
rec('CJK text save outcome', cjk);
// unencodable CJK dropdown option
await (await controlByLabel('Full name')).fill('José Müller');
await (await controlByLabel('Country')).selectOption('日本');
const cjkDrop = await saveAndDownload('unicode-cjk-drop');
rec('CJK dropdown save outcome', cjkDrop);

// ---------- unsupported controls ----------
await open(path.join(fixtures, 'unsupported-controls.pdf'));
rec('unsupported labels', await page.locator('[data-fields] label').allTextContents());
rec('unsupported skipped', (await page.textContent('[data-skipped]')).trim());
await (await controlByLabel('Plain text')).fill('hello');
const unsup = await saveAndDownload('unsupported');
rec('unsupported save outcome', unsup);
if (unsup.outcome === 'saved') {
  const pdf = await PDFDocument.load(fs.readFileSync(unsup.path));
  rec('unsupported pages', pdf.getPageCount());
  rec('unsupported plain_text', pdf.getForm().getTextField('plain_text').getText());
}

// ---------- readonly ----------
await open(path.join(fixtures, 'readonly.pdf'));
rec('readonly labels', await page.locator('[data-fields] label').allTextContents());
rec('readonly skipped', (await page.textContent('[data-skipped]')).trim());
await (await controlByLabel('Editable')).fill('editable value');
const ro = await saveAndDownload('readonly');
rec('readonly save outcome', ro);
if (ro.outcome === 'saved') {
  const pdf = await PDFDocument.load(fs.readFileSync(ro.path));
  const form = pdf.getForm();
  rec('readonly locked_field (should stay empty)', form.getTextField('locked_field').getText() ?? null);
  rec('readonly editable', form.getTextField('editable').getText());
}

// ---------- acroform: dropdown clear + checkbox uncheck + long text ----------
await open(path.join(root, '.scratch/pdf-edge-corpus/files/acroform.pdf'));
await (await controlByLabel('Person name')).fill('X'.repeat(400));
await (await controlByLabel('Person agree')).check();
await (await controlByLabel('Person country')).selectOption('IN');
const acroLong = await saveAndDownload('acro-long');
rec('acro long save outcome', acroLong);
if (acroLong.outcome === 'saved') {
  const pdf = await PDFDocument.load(fs.readFileSync(acroLong.path));
  const form = pdf.getForm();
  rec('acro long name length', form.getTextField('person.name').getText()?.length);
  rec('acro long agree', form.getCheckBox('person.agree').isChecked());
  rec('acro long country', form.getDropdown('person.country').getSelected());
  rec('acro long pages', pdf.getPageCount());
}

// reset / start over
rec('workspace visible before reset', await page.locator('[data-workspace]').isVisible());
await page.click('[data-start-over]');
rec('workspace visible after start over', await page.locator('[data-workspace]').isVisible());
rec('fields after start over', await page.locator('[data-fields] .fill-control').count());
rec('pick error after start over', (await page.textContent('[data-pick-error]')).trim());

fs.writeFileSync(path.join(scratch, 'fields-flow-report.json'), JSON.stringify({ report, logs }, null, 2));
console.log('LOGS:', logs.length ? logs : 'none');
await browser.close();
