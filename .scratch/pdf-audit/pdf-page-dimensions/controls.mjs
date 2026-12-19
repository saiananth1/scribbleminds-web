import { chromium } from 'playwright';

const base = 'http://127.0.0.1:4361';
const corpus = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
await page.goto(base + '/app/pdf-page-dimensions/', { waitUntil: 'networkidle' });
await page.locator('[data-wb-file]').setInputFiles(corpus + '/mixed-sizes.pdf');
await page.waitForTimeout(2000);

const info = await page.evaluate(() => {
  const root = document.querySelector('main');
  const els = [...root.querySelectorAll('button, input, select, textarea, a[href], [role="button"], [tabindex]')];
  return els.filter(el => el.offsetParent !== null || el.getClientRects().length).map(el => ({
    tag: el.tagName.toLowerCase(),
    text: (el.innerText || el.value || el.getAttribute('aria-label') || '').trim().slice(0, 60),
    attrs: [...el.attributes].filter(a => ['data-wb-run','data-wb-file','data-wb-field','data-zoom-in','data-zoom-out','data-fit','name','type','aria-label','id','href'].includes(a.name)).map(a => a.name + '=' + a.value.slice(0, 60)),
  }));
});
console.log(JSON.stringify(info, null, 1));
await browser.close();
