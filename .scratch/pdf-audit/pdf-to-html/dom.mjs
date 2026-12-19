import { chromium } from 'playwright';

const base = 'http://127.0.0.1:4361';
const corpus = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
await page.goto(base + '/app/pdf-to-html/', { waitUntil: 'networkidle' });
await page.locator('input[type="file"]').setInputFiles(corpus + '/simple-3p.pdf');
await page.waitForTimeout(1000);
const html = await page.evaluate(() => {
  const input = document.querySelector('input[type="file"]');
  let root = input;
  for (let i = 0; i < 6 && root.parentElement; i++) root = root.parentElement;
  return root.outerHTML;
});
console.log(html.slice(0, 6000));
await browser.close();
