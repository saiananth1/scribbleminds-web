import { chromium } from 'playwright';

const BASE = process.env.AUDIT_BASE ?? 'http://127.0.0.1:4321';
const root = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/extract-pdf-images';
const browser = await chromium.launch({ executablePath: process.env.CHROME_HEADLESS });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
await page.goto(`${BASE}/app/extract-pdf-images/`, { waitUntil: 'domcontentloaded' });
await page.locator('input[type=file]').setInputFiles('/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files/images.pdf');
const zoomLabel = page.locator('[data-zoom-label]');
await zoomLabel.waitFor({ state: 'visible' });
// wait for preview ready
await page.locator('[data-preview-status]').filter({ hasText: 'ready' }).waitFor({ state: 'visible', timeout: 30000 }).catch(async () => {
  console.log('status text:', await page.locator('[data-preview-status]').innerText());
});
console.log('label before:', await zoomLabel.innerText());
console.log('zoom in disabled:', await page.getByRole('button', { name: 'Zoom in' }).isDisabled());
await page.getByRole('button', { name: 'Zoom in' }).click();
await page.waitForTimeout(500);
console.log('label after +:', await zoomLabel.innerText());
await page.getByRole('button', { name: 'Zoom in' }).click();
await page.waitForTimeout(500);
console.log('label after + +:', await zoomLabel.innerText());
await page.getByRole('button', { name: 'Zoom out' }).click();
await page.waitForTimeout(500);
console.log('label after -:', await zoomLabel.innerText());
await page.getByRole('button', { name: 'Fit to width' }).click();
await page.waitForTimeout(500);
console.log('label after Fit:', await zoomLabel.innerText());

// Upload again flow
const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Upload again' }).click()]);
await chooser.setFiles(`${root}/fixtures/multi-jpeg.pdf`);
await page.waitForTimeout(2500);
console.log('extract count:', await page.getByRole('button', { name: 'Extract JPEGs' }).count());
console.log('meta text:', await page.locator('[data-generic-meta]').allInnerTexts());
console.log('meta visible:', await page.locator('[data-generic-meta]').isVisible());
console.log('preview status:', await page.locator('[data-preview-status]').innerText().catch(() => 'n/a'));
console.log('page figures:', await page.locator('.preview-page').count());
console.log('main text:', (await page.locator('main').innerText()).slice(0, 400).replace(/\n+/g, ' | '));
await page.screenshot({ path: `${root}/shots/debug-upload-again.png`, fullPage: true });
await browser.close();
