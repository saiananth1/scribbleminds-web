import { chromium } from 'playwright';
import path from 'node:path';

const base = process.env.BASE_URL || 'http://127.0.0.1:4361';
const corpus = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const browser = await chromium.launch();
for (const viewport of [{ width: 1440, height: 1000, label: 'desktop' }, { width: 390, height: 844, label: 'mobile' }]) {
  const page = await browser.newPage({ viewport, acceptDownloads: true });
  const logs = [];
  page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') logs.push(`console.error: ${m.text().slice(0, 250)}`); });
  await page.goto(`${base}/app/pdf-extract-odd-even/`, { waitUntil: 'networkidle' });
  await page.locator('input[type=file]').setInputFiles(path.join(corpus, 'simple-3p.pdf'));
  await page.locator('[data-wb-run]').click();
  await page.waitForFunction(() => document.querySelector('[data-wb-meta]')?.textContent.trim());
  const controls = await page.evaluate(() => [...document.querySelectorAll('button, a, select, input')].filter((e) => e.offsetParent !== null).map((e) => ({
    tag: e.tagName.toLowerCase(),
    text: (e.textContent || '').trim().slice(0, 40),
    aria: e.getAttribute('aria-label'),
    title: e.getAttribute('title'),
    data: [...e.attributes].filter((a) => a.name.startsWith('data-')).map((a) => a.name).join(','),
  })));
  console.log(`--- ${viewport.label} post-run controls ---`);
  console.log(JSON.stringify(controls, null, 0));
  // Try the clear/delete button if present
  const clear = page.locator('button[aria-label*="Clear" i], button[aria-label*="Delete" i], button[aria-label*="Remove" i], button[title*="Clear" i], [data-clear]').first();
  if (await clear.count()) {
    const label = await clear.getAttribute('aria-label') || await clear.getAttribute('title');
    await clear.click();
    await page.waitForTimeout(600);
    console.log(`after clear (${label}): meta=${JSON.stringify(await page.locator('[data-wb-meta]').innerText())} err=${JSON.stringify(await page.locator('[data-wb-error]').innerText())} links=${await page.locator('[data-wb-actions] a').count()} fileInputVisible=${await page.locator('input[type=file]').isVisible()}`);
  } else {
    console.log('no clear button found');
  }
  console.log('logs=', JSON.stringify(logs));
  await page.close();
}
await browser.close();
