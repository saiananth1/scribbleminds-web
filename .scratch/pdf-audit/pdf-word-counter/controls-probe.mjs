import { chromium } from '@playwright/test';
const BASE = process.env.BASE || 'http://127.0.0.1:4361';
const CORPUS = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
await page.goto(`${BASE}/app/pdf-word-counter/`, { waitUntil: 'networkidle' });
await page.setInputFiles('input[data-wb-file]', `${CORPUS}/twelve-pages.pdf`);
await page.waitForSelector('table.wb-table');
await page.waitForTimeout(800);
const controls = await page.evaluate(() => {
  const els = [...document.querySelectorAll('button, a, input, select, [role="button"], [tabindex]')];
  return els.map(el => ({
    tag: el.tagName, text: (el.textContent || '').trim().slice(0, 60),
    cls: el.className?.toString().slice(0, 60),
    type: el.getAttribute('type'), attrs: [...el.attributes].map(a => a.name).filter(n => n.startsWith('data-') || n === 'aria-label').join(' '),
  })).filter(e => e.text || e.attrs);
});
console.log(JSON.stringify(controls, null, 1));
const preview = await page.evaluate(() => document.querySelector('[data-wb-preview]')?.innerHTML.slice(0, 3000));
console.log('PREVIEW:', preview?.replace(/<svg[\s\S]*?<\/svg>/g, '<svg/>'));
await browser.close();
