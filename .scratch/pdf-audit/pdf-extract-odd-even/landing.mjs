import { chromium } from 'playwright';

const base = process.env.BASE_URL || 'http://127.0.0.1:4361';
const browser = await chromium.launch();
for (const viewport of [{ width: 1440, height: 1000, label: 'desktop' }, { width: 390, height: 844, label: 'mobile' }]) {
  const page = await browser.newPage({ viewport });
  await page.goto(`${base}/pdf-tools/pdf-extract-odd-even/`, { waitUntil: 'networkidle' });
  const info = await page.evaluate(() => ({
    title: document.title,
    h1: document.querySelector('h1')?.textContent?.trim(),
    links: [...document.querySelectorAll('main a')].map((a) => ({ text: a.textContent.trim().slice(0, 50), href: a.getAttribute('href') })).filter((l) => l.href),
    buttons: [...document.querySelectorAll('main button')].map((b) => ({ text: b.textContent.trim().slice(0, 50), data: [...b.attributes].filter((a) => a.name.startsWith('data-')).map((a) => a.name) })),
    overflow: { scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth },
    hasFileInput: !!document.querySelector('main input[type=file]'),
    sections: [...document.querySelectorAll('h2, h3')].map((h) => h.textContent.trim()).slice(0, 30),
  }));
  console.log(`--- ${viewport.label} landing ---`);
  console.log(JSON.stringify(info, null, 1));
  await page.screenshot({ path: `.scratch/pdf-audit/pdf-extract-odd-even/landing-${viewport.label}.png`, fullPage: true });
  await page.close();
}
await browser.close();
