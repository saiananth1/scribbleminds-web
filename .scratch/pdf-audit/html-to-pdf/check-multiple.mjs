import { launch, open } from './harness.mjs';
const browser = await launch();
const { page, context } = await open(browser);
console.log(await page.evaluate(() => {
  const input = document.querySelector('input[data-file]');
  return { multiple: input?.multiple, outer: input?.outerHTML, accept: input?.accept, groups: document.querySelectorAll('input[data-file]').length };
}));
const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.locator('[data-choose]').first().click()]);
console.log('chooser multiple:', chooser.isMultiple());
await context.close();
await browser.close();
