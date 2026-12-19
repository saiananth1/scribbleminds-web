import path from 'node:path';
import { launch, open, selectFile, convert, FIXTURES } from './harness.mjs';

const browser = await launch();
const { context, page, logs } = await open(browser);
await selectFile(page, path.join(FIXTURES, 'rich-western.html'));
await page.waitForTimeout(700);
await convert(page, { savePath: path.join('.scratch/pdf-audit/html-to-pdf', 'more.pdf') });

const before = await page.locator('[data-result-list] .compress-continue').innerText();
const showMore = page.getByRole('button', { name: 'Show more', exact: true });
const hasShowMore = await showMore.count();
if (hasShowMore) await showMore.first().click();
await page.waitForTimeout(300);
const after = await page.locator('[data-result-list] .compress-continue').innerText();
const showLess = await page.getByRole('button', { name: 'Show less', exact: true }).count();

// Follow one continue link.
const link = page.locator('.compress-continue-list a').first();
const href = await link.getAttribute('href');
await link.click();
await page.waitForLoadState('networkidle');
const url = page.url();

console.log(JSON.stringify({ hasShowMore, showLessAfter: showLess, before: before.replace(/\n/g, ' | '), after: after.replace(/\n/g, ' | '), continueHref: href, navigatedTo: url, logs }, null, 2));
await context.close();
await browser.close();
