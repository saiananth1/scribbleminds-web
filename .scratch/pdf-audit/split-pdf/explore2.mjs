// Explore split-pdf controls after loading a file.
import { chromium } from 'playwright';
import path from 'node:path';

const BASE = 'http://127.0.0.1:4361';
const CORPUS = '.scratch/pdf-edge-corpus/files';
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const page = await context.newPage();
page.on('console', (m) => { if (m.type() === 'error') console.log('CONSOLE-ERR', m.text()); });
page.on('pageerror', (e) => console.log('PAGEERROR', String(e)));
await page.goto(`${BASE}/app/split-pdf/`);
const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Choose PDF', exact: true }).click()]);
await chooser.setFiles(path.resolve(`${CORPUS}/twelve-pages.pdf`));
await page.locator('[data-split-breaks] button').first().waitFor();
console.log('visible text of body workspace:');
const main = await page.evaluate(() => {
  const ws = document.querySelector('[data-generic-workspace]');
  return ws ? ws.innerText : document.body.innerText;
});
console.log(main);
console.log('--- form controls ---');
const controls = await page.evaluate(() => [...document.querySelectorAll('form[data-browser-tool] select, form[data-browser-tool] input, form[data-browser-tool] button')].map((el) => ({
  tag: el.tagName, type: el.type, name: el.name, value: el.value, text: el.innerText?.trim(), hidden: el.closest('[hidden]') !== null, disabled: el.disabled,
})));
console.log(JSON.stringify(controls, null, 2));
console.log('--- assist html ---');
console.log((await page.evaluate(() => document.querySelector('[data-split-assist]')?.outerHTML ?? '')).slice(0, 4000));
console.log('--- results html initial ---');
console.log(await page.evaluate(() => document.querySelector('[data-results]')?.outerHTML ?? ''));
await page.screenshot({ path: '.scratch/pdf-audit/split-pdf/shots/explore-loaded-desktop.png', fullPage: true });
await browser.close();
