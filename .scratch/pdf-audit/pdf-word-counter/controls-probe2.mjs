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
  const root = document.querySelector('.wb-shell') || document.querySelector('main') || document.body;
  const els = [...root.querySelectorAll('button, a, input, select, [role="button"]')];
  return els.map(el => ({
    tag: el.tagName, text: (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 50),
    cls: el.className?.toString().slice(0, 50),
    type: el.getAttribute('type'), aria: el.getAttribute('aria-label'),
    disabled: el.disabled,
    visible: !!(el.getBoundingClientRect().width && el.getBoundingClientRect().height),
  }));
});
console.log(JSON.stringify(controls, null, 1));
const preview = await page.evaluate(() => document.querySelector('[data-wb-preview]')?.innerHTML.slice(0, 5000));
console.log('PREVIEW:', preview?.replace(/<svg[\s\S]*?<\/svg>/g, '<svg/>'));
await browser.close();
