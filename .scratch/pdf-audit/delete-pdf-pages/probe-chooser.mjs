import { chromium } from 'playwright';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
page.on('filechooser', (fc) => console.log('FILECHOOSER EVENT', fc.element() ? 'element' : 'none'));
await page.goto('http://127.0.0.1:4321/app/delete-pdf-pages/', { waitUntil: 'networkidle' });
console.log('choose disabled?', await page.locator('[data-choose]').isDisabled());
await page.locator('[data-choose]').click();
await page.waitForTimeout(1500);
console.log('clicked choose, waiting done');
// try upload again button
await page.locator('input[type=file]').setInputFiles('/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files/simple-3p.pdf');
await page.waitForFunction(() => document.querySelectorAll('[data-list] li').length > 0, null, { timeout: 15000 });
await page.waitForTimeout(500);
console.log('reupload disabled?', await page.getByRole('button', { name: 'Upload again' }).isDisabled());
await page.getByRole('button', { name: 'Upload again' }).click();
await page.waitForTimeout(1500);
console.log('clicked upload again, waiting done');
await browser.close();
