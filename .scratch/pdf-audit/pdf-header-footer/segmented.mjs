// Segmented-control indicator must track the checked alignment.
import { CORPUS, launch, newPage, gotoApp, upload } from './lib.mjs';
import path from 'node:path';

const browser = await launch();
const { context, page } = await newPage(browser);
try {
  await gotoApp(page);
  await upload(page, path.join(CORPUS, 'simple-3p.pdf'));
  for (const part of ['Header', 'Footer']) {
    const group = page.getByRole('radiogroup', { name: `${part} alignment` });
    const control = group;
    for (const align of ['Left', 'Center', 'Right']) {
      await group.getByRole("radio", { name: align }).check(); await page.waitForTimeout(600);
      const transform = await control.evaluate((el) => getComputedStyle(el, '::before').transform);
      const box = await control.boundingBox();
      console.log(JSON.stringify({ part, align, transform, width: box?.width, checked: await group.getByRole('radio', { name: align }).isChecked() }));
    }
  }
} finally {
  await context.close();
  await browser.close();
}
