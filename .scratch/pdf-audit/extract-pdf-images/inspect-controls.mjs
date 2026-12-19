import { chromium } from 'playwright';

const BASE = process.env.AUDIT_BASE ?? 'http://127.0.0.1:4321';
const browser = await chromium.launch({ executablePath: process.env.CHROME_HEADLESS });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
await page.goto(`${BASE}/app/extract-pdf-images/`, { waitUntil: 'domcontentloaded' });
await page.locator('input[type=file]').setInputFiles('/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files/images.pdf');
await page.waitForTimeout(1500);
const dump = await page.evaluate(() => {
  const pick = (root, sel) => [...root.querySelectorAll(sel)].map((el) => ({
    tag: el.tagName.toLowerCase(), text: (el.textContent || '').trim().slice(0, 60),
    aria: el.getAttribute('aria-label'), cls: el.className?.toString().slice(0, 80), id: el.id,
    href: el.getAttribute('href'), disabled: el.disabled, hidden: el.hidden,
    visible: !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length),
  }));
  return {
    buttons: pick(document, 'button'),
    links: pick(document, 'a'),
    inputs: pick(document, 'input,select,textarea'),
    landmarks: pick(document, 'main,form,[role=region]').slice(0, 10),
    preview: document.querySelector('[class*=preview]')?.outerHTML.slice(0, 1500),
  };
});
console.log(JSON.stringify(dump, null, 2));
await browser.close();
