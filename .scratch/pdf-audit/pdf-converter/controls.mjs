import { chromium } from 'playwright';
import { readFile, mkdir } from 'node:fs/promises';
import path from 'node:path';

const OUT = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-converter';
const CORPUS = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const APP = 'http://127.0.0.1:4361/app/pdf-converter/';
await mkdir(path.join(OUT, 'controls'), { recursive: true });

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const page = await context.newPage();
const events = [];
page.on('console', (m) => { if (m.type() === 'error') events.push(`console: ${m.text()}`); });
page.on('pageerror', (e) => events.push(`pageerror: ${e.message}`));

async function chooseFiles(files, trigger = 'Choose file') {
  const chooser = page.waitForEvent('filechooser', { timeout: 20000 });
  await page.getByRole('button', { name: trigger }).click();
  await (await chooser).setFiles(files);
}
async function fresh() {
  await page.goto(APP, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: 'Choose file' }).waitFor();
}
const panels = () => page.evaluate(() => {
  const visible = (sel) => { const el = document.querySelector(sel); return Boolean(el && !el.hidden && el.offsetParent !== null); };
  return { pdfPanel: visible('[data-panel="pdf"]'), imagePanel: visible('[data-panel="image"]'), margin: visible('[data-converter-margin]') };
});
const waitWorkspace = () => page.waitForFunction(() => { const ws = document.querySelector('.converter-workspace'); return Boolean(ws && !ws.hidden); }, null, { timeout: 60000 });
const waitDone = () => page.waitForFunction(() => {
  const results = document.querySelector('.results');
  const alert = document.querySelector('.form-error [role="alert"]');
  return Boolean((results && !results.hidden) || (alert && alert.textContent.trim()));
}, null, { timeout: 180000 });
const alertText = () => page.locator('.form-error [role="alert"]').textContent();

// 1. PDF selected: only the PDF output panel.
await fresh();
await chooseFiles([{ name: 'simple-3p.pdf', mimeType: 'application/pdf', buffer: await readFile(path.join(CORPUS, 'simple-3p.pdf')) }]);
await waitWorkspace();
console.log('PDF selected panels:', JSON.stringify(await panels()));

// 2. Upload again takes a TXT and hides all option panels.
await chooseFiles([{ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('Second document check') }], 'Upload again');
await page.waitForFunction(() => document.querySelector('.converter-preview-meta')?.textContent.includes('notes.txt'), null, { timeout: 30000 });
console.log('TXT selected panels:', JSON.stringify(await panels()));

// 3. Image selected: image panel with paper/orientation tiles + margin select.
await fresh();
await chooseFiles([{ name: 'rgb.jpg', mimeType: 'image/jpeg', buffer: await readFile('/Users/sai/Documents/Scribbleminds/tests/fixtures/image-tools/rgb.jpg') }]);
await waitWorkspace();
console.log('Image selected panels:', JSON.stringify(await panels()));

// 4. Start over after a result.
await page.locator('button[type="submit"]').click();
await waitDone();
await page.getByRole('button', { name: 'Start over' }).click();
await page.getByRole('button', { name: 'Choose file' }).waitFor({ timeout: 15000 });
console.log('after start over, choose visible:', await page.getByRole('button', { name: 'Choose file' }).isVisible());

// 5. Two files dropped at once -> maxFiles error (the picker input is single-file).
await fresh();
const pdfBase64 = (await readFile(path.join(CORPUS, 'simple-3p.pdf'))).toString('base64');
const pdfBase64b = (await readFile(path.join(CORPUS, 'one-page.pdf'))).toString('base64');
await page.evaluate(({ a, b }) => {
  const toFile = (b64, name) => {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    return new File([bytes], name, { type: 'application/pdf' });
  };
  const dt = new DataTransfer();
  dt.items.add(toFile(a, 'simple-3p.pdf'));
  dt.items.add(toFile(b, 'one-page.pdf'));
  const zone = document.querySelector('.drop-zone');
  zone.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt }));
  zone.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
}, { a: pdfBase64, b: pdfBase64b });
await page.waitForTimeout(1200);
console.log('two files error:', JSON.stringify((await page.locator('.group-error').first().textContent())?.trim()));

// 6. Oversized PDF (> 10 MB) -> fileTooLarge.
await fresh();
const big = Buffer.alloc(10.5 * 1024 * 1024, 0x20);
big.write('%PDF-1.4\n', 0);
await chooseFiles([{ name: 'big.pdf', mimeType: 'application/pdf', buffer: big }]);
await page.waitForTimeout(1200);
console.log('oversize error:', JSON.stringify((await page.locator('.group-error').first().textContent())?.trim()));

// 7. TXT over the 256 KiB text cap -> converter error notice.
await fresh();
const longTxt = Buffer.from('A word line that is repeated.\n'.repeat(12000));
await chooseFiles([{ name: 'long.txt', mimeType: 'text/plain', buffer: longTxt }]);
await waitWorkspace();
await page.locator('button[type="submit"]').click();
await waitDone();
console.log('long txt alert:', JSON.stringify((await alertText())?.trim()));

// 8. Tiles drive the hidden selects both ways.
await fresh();
await chooseFiles([{ name: 'one-page.pdf', mimeType: 'application/pdf', buffer: await readFile(path.join(CORPUS, 'one-page.pdf')) }]);
await waitWorkspace();
await page.locator('button[data-format-field="pdf-output"][data-format-value="png"]').first().click();
console.log('png tile -> select:', await page.locator('select[name="pdf-output"]').inputValue());
await page.locator('button[data-format-field="pdf-output"][data-format-value="jpg"]').first().click();
console.log('jpg tile -> select:', await page.locator('select[name="pdf-output"]').inputValue());

await page.screenshot({ path: path.join(OUT, 'controls', 'final.png'), fullPage: false });
console.log('events:', JSON.stringify(events));
await browser.close();
