import { chromium } from '@playwright/test';
import path from 'node:path';
const BASE = 'http://127.0.0.1:4361';
const CORPUS = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const OUT = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/organize-pdf';
const browser = await chromium.launch({ headless: true });
const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage();
await page.goto(BASE + '/pdf-tools/organize-pdf/');
const choose = page.getByRole('button', { name: 'Choose PDF', exact: true });
await choose.waitFor();
const [chooser] = await Promise.all([page.waitForEvent('filechooser'), choose.click()]);
await chooser.setFiles(path.join(CORPUS, 'twelve-pages.pdf'));
await page.waitForFunction(() => document.querySelectorAll('[data-list] > li').length === 12, undefined, { timeout: 60000 });
await page.getByRole('button', { name: 'Preview page 4' }).click();
const drawer = page.locator('[data-preview-drawer]').first();
await drawer.waitFor({ state: 'visible' });
const prevNext = await page.getByRole('button', { name: /Previous page|Next page/ }).count();
const numberBox = await drawer.locator('input[type="number"], input[type="text"]').count();
const drawerButtons = await drawer.getByRole('button').allTextContents();
await drawer.screenshot({ path: path.join(OUT, 'shots-fresh', 'preview-drawer.png') });
console.log('drawer prev/next:', prevNext, 'number inputs:', numberBox, 'drawer buttons:', drawerButtons);
const faq = page.getByText('Previous page, Next page, and the page number box').first();
const details = faq.locator('xpath=ancestor::details[1]');
console.log('details count:', await details.count());
if (await details.count()) {
  const open = await details.getAttribute('open');
  if (open === null) await details.locator('summary').first().click();
  await details.first().scrollIntoViewIfNeeded();
  await details.first().screenshot({ path: path.join(OUT, 'shots-fresh', 'faq-preview-claim.png') });
} else {
  await faq.scrollIntoViewIfNeeded();
  await faq.screenshot({ path: path.join(OUT, 'shots-fresh', 'faq-preview-claim.png') });
}
console.log('FAQ expanded:', (await details.first().textContent()).replace(/\s+/g, ' ').slice(0, 300));
await browser.close();
