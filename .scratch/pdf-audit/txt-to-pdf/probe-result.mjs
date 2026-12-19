import { chromium } from '@playwright/test';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';

const BASE = 'http://127.0.0.1:4361';
const OUT = '.scratch/pdf-audit/txt-to-pdf';
await mkdir(OUT, { recursive: true });
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const page = await context.newPage();
const log = [];
page.on('console', (m) => { if (m.type() === 'error') log.push(`console: ${m.text()}`); });
page.on('pageerror', (e) => log.push(`pageerror: ${e.message}`));

async function goto(route = '/app/txt-to-pdf/') {
  await page.goto(BASE + route, { waitUntil: 'load' });
  await page.waitForFunction(() => !document.querySelector('[data-choose]')?.disabled);
}
async function choose(name, content, mime = 'text/plain') {
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose TXT', exact: true }).click();
  await (await chooser).setFiles({ name, mimeType: mime, buffer: Buffer.from(content) });
}
async function convert() {
  await page.getByRole('button', { name: 'Convert TXT to PDF' }).click();
  await page.waitForFunction(() => document.querySelector('[data-results] a[download]') || document.querySelector('[data-error]')?.textContent?.trim(), null, { timeout: 120_000 });
}

await goto();
await choose('result.txt', 'Result state\n');
await convert();
const resultHtml = await page.locator('[data-results]').first().innerHTML();
await writeFile(path.join(OUT, 'result-state.html'), resultHtml);
console.log('RESULT HTML saved, length', resultHtml.length);
console.log('result text:', (await page.locator('[data-results]').first().innerText()).replace(/\s+/g, ' ').slice(0, 400));

// Buttons in result state
console.log('buttons:', await page.locator('[data-results] button').allTextContents());
console.log('links:', (await page.locator('[data-results] a').evaluateAll((els) => els.map((el) => ({ text: el.textContent.trim(), href: el.getAttribute('href')?.slice(0, 60), download: el.getAttribute('download') })))));

// Mobile: long-line preview overflow
await page.setViewportSize({ width: 390, height: 844 });
await goto();
await choose('long.txt', ('lorem ipsum dolor sit amet '.repeat(200)).trimEnd());
const previewOverflow = await page.evaluate(() => ({
  scroll: document.documentElement.scrollWidth,
  inner: window.innerWidth,
  pre: (() => { const pre = document.querySelector('.doc-preview-pre'); if (!pre) return null; const r = pre.getBoundingClientRect(); return { width: r.width, scrollWidth: pre.scrollWidth, clientWidth: pre.clientWidth, overflowX: getComputedStyle(pre).overflowX }; })(),
}));
console.log('long-line preview mobile:', JSON.stringify(previewOverflow));

// Mobile: wrong-type error with a very long filename
await goto();
const longBadName = 'b'.repeat(110) + '.pdf';
const chooser = page.waitForEvent('filechooser');
await page.getByRole('button', { name: 'Choose TXT', exact: true }).click();
await (await chooser).setFiles({ name: longBadName, mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4') });
await page.waitForTimeout(300);
const errorOverflow = await page.evaluate(() => {
  const el = document.querySelector('[data-group-error]');
  return {
    scroll: document.documentElement.scrollWidth,
    inner: window.innerWidth,
    message: el?.textContent?.trim(),
    rect: el ? el.getBoundingClientRect().toJSON() : null,
    overflowWrap: el ? getComputedStyle(el).overflowWrap : null,
  };
});
console.log('long-name error mobile:', JSON.stringify(errorOverflow));

// Mobile: 50-page result card
await goto();
await choose('fifty.txt', Array.from({ length: 2400 }, (_, i) => `Line ${i + 1}`).join('\n'));
await convert();
const fiftyOverflow = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, inner: window.innerWidth }));
console.log('50-page result mobile:', JSON.stringify(fiftyOverflow));

// Desktop: 50-page result inner text
console.log('fifty result text:', (await page.locator('[data-results]').first().innerText()).replace(/\s+/g, ' ').slice(0, 300));

console.log('log:', log);
await browser.close();
