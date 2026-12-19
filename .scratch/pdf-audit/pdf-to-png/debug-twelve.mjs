import { resolve } from 'node:path';
import { base, corpus, launch, openPage, pickPdf, waitForOutcome, waitForWorkspace, outDir } from './lib.mjs';

const browser = await launch();
const { context, page, logs } = await openPage(browser);
page.on('download', (d) => console.log('DOWNLOAD EVENT:', d.suggestedFilename()));
await page.goto(base + '/app/pdf-to-png/', { waitUntil: 'networkidle' });
await pickPdf(page, resolve(corpus, 'twelve-pages.pdf'));
await waitForWorkspace(page);
await page.getByRole('button', { name: 'Convert to PNG' }).click();
await waitForOutcome(page);
const links = page.locator('[data-results] a[download]');
const count = await links.count();
console.log('links:', count);
const zip = page.getByRole('button', { name: /Download all/i });
const [zipDl] = await Promise.all([page.waitForEvent('download'), zip.click()]);
console.log('zip ok:', zipDl.suggestedFilename());
for (let i = 0; i < count; i++) {
  const link = links.nth(i);
  const info = await link.evaluate((el) => ({ name: el.getAttribute('download'), href: el.href, rect: el.getBoundingClientRect().toJSON(), visible: Boolean(el.offsetParent) }));
  console.log(`#${i}`, info.name, 'href?', info.href.startsWith('blob:'), 'visible', info.visible, 'rect', Math.round(info.rect.x), Math.round(info.rect.y), Math.round(info.rect.width), Math.round(info.rect.height));
  try {
    const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 8000 }), link.click({ timeout: 8000 })]);
    console.log(`  -> downloaded ${dl.suggestedFilename()}`);
  } catch (e) {
    console.log(`  -> FAILED ${i}: ${e.message.split('\n')[0]}`);
    await page.screenshot({ path: resolve(outDir, 'debug-twelve-download-fail.png') });
    const state = await page.evaluate(() => {
      const links = [...document.querySelectorAll('[data-results] a[download]')];
      return {
        count: links.length,
        hrefs: links.map((a) => ({ name: a.getAttribute('download'), href: a.href.slice(0, 40) })),
        elementAt: (() => {
          const a = links[9];
          if (!a) return null;
          const r = a.getBoundingClientRect();
          const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
          return top ? `${top.tagName}.${top.className}` : null;
        })(),
        status: document.querySelector('[data-status]')?.textContent,
        error: document.querySelector('[data-error]')?.textContent,
      };
    });
    console.log('STATE:', JSON.stringify(state, null, 1));
    break;
  }
}
console.log('LOGS:', JSON.stringify(logs));
await context.close();
await browser.close();
