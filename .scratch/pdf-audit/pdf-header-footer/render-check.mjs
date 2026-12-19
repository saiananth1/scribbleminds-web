// Visual check of stamped rotated pages: hide the live overlay, screenshot the rendered canvas.
import { ROOT, launch, newPage, gotoApp, upload, screenshot } from './lib.mjs';
import path from 'node:path';

const file = process.argv[2];
const name = path.basename(file).replace(/\.pdf$/i, '');
const browser = await launch();
const { context, page } = await newPage(browser);
try {
  await gotoApp(page);
  const preview = await upload(page, file);
  console.log('preview', preview);
  await page.addStyleTag({ content: '.preview-paper svg { display: none !important; }' });
  const papers = page.locator('.preview-paper');
  const count = await papers.count();
  for (let i = 0; i < count; i += 1) {
    const shot = path.join(ROOT, `render-${name}-p${i + 1}.png`);
    await papers.nth(i).screenshot({ path: shot });
    console.log(shot);
  }
} finally {
  await context.close();
  await browser.close();
}
