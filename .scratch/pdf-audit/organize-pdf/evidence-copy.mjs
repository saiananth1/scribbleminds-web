import { chromium } from '@playwright/test';
import path from 'node:path';
const BASE = 'http://127.0.0.1:4361';
const CORPUS = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const OUT = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/organize-pdf';
const browser = await chromium.launch({ headless: true });
const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage();
const choose = () => page.getByRole('button', { name: 'Choose PDF', exact: true });
async function load(route, file) {
  await page.goto(BASE + route);
  await choose().waitFor();
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), choose().click()]);
  await chooser.setFiles(path.join(CORPUS, file));
  await page.waitForFunction((n) => document.querySelectorAll('[data-list] > li').length === n, file === 'twelve-pages.pdf' ? 12 : 3, { timeout: 60000 });
}

// Issue A: sidebar hint names Move left / Move right, rows only have Move up / Move down.
await load('/app/organize-pdf/', 'simple-3p.pdf');
const hint = (await page.locator('.pdf-studio-sidebar .pdf-hint').first().textContent()).trim();
const rowButtons = await page.$$eval('[data-list] button', (els) => [...new Set(els.map((e) => e.getAttribute('aria-label').replace(/ page \d+/, '')))]);
const sidebar = page.locator('.pdf-studio-sidebar').first();
await sidebar.screenshot({ path: path.join(OUT, 'shots-fresh', 'hint-sidebar.png') });
console.log('HINT:', JSON.stringify(hint), 'ROW BUTTON KINDS:', rowButtons);

// Issue B: FAQ promises Previous/Next/page-number controls that the preview drawer lacks.
await load('/pdf-tools/organize-pdf/', 'twelve-pages.pdf');
await page.getByRole('button', { name: 'Preview page 4' }).click();
const drawer = page.locator('[data-preview-drawer]').first();
await drawer.waitFor({ state: 'visible' });
const prevNext = await page.getByRole('button', { name: /Previous page|Next page/ }).count();
const numberBox = await drawer.locator('input[type="number"], input[type="text"]').count();
const drawerButtons = await drawer.getByRole('button').allTextContents();
await drawer.screenshot({ path: path.join(OUT, 'shots-fresh', 'preview-drawer.png') });
const faq = page.getByText('Previous page, Next page, and the page number box').first();
await faq.scrollIntoViewIfNeeded();
const faqBlock = faq.locator('xpath=ancestor::details[1] | xpath=ancestor::div[contains(@class,"faq")][1]');
await (await faqBlock.count() ? faqBlock.first() : faq).screenshot({ path: path.join(OUT, 'shots-fresh', 'faq-preview-claim.png') }).catch(async () => {
  await faq.screenshot({ path: path.join(OUT, 'shots-fresh', 'faq-preview-claim.png') });
});
console.log('FAQ CLAIM -> drawer prev/next:', prevNext, 'number inputs:', numberBox, 'drawer buttons:', drawerButtons);
await browser.close();
