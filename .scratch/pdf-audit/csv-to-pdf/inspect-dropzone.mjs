import { chromium } from 'playwright';
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
await page.goto((process.env.BASE ?? 'http://127.0.0.1:4361') + '/app/csv-to-pdf/', { waitUntil: 'networkidle' });
console.log(await page.evaluate(() => {
  const walker = document.createTreeWalker(document.querySelector('main'), NodeFilter.SHOW_TEXT);
  let node;
  while ((node = walker.nextNode())) {
    if (node.textContent.includes('drag files here')) {
      let el = node.parentElement;
      const chain = [];
      for (let i = 0; i < 6 && el; i++, el = el.parentElement) chain.push({ tag: el.tagName, cls: el.className, id: el.id, text: el.innerText.slice(0, 120) });
      return JSON.stringify(chain, null, 1);
    }
  }
  return 'not found';
}));
await browser.close();
