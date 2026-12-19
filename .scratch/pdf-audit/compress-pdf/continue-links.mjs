import { compress, launch, open, selectFile, settle } from './harness.mjs';

const browser = await launch();
const { page } = await open(browser);
await selectFile(page, '.scratch/pdf-edge-corpus/files/acroform.pdf');
await settle(page);
await compress(page, { level: 'basic', savePath: '.scratch/pdf-audit/compress-pdf/continue-out.pdf' });
await page.getByRole('button', { name: 'Show more' }).click();
await page.waitForTimeout(300);
const links = await page.locator('[data-compress-continue] a').evaluateAll((as) => as.map((a) => ({ href: a.getAttribute('href'), label: a.getAttribute('aria-label') })));
console.log(JSON.stringify(links, null, 2));
await browser.close();
