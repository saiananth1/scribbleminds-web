import path from 'node:path';
import { OUT, launch, record, selectFile, settle } from './harness.mjs';

const browser = await launch();
const report = {};
for (const [label, viewport] of [['desktop', { width: 1440, height: 1000 }], ['mobile', { width: 390, height: 844 }]]) {
  const page = await browser.newPage({ viewport, acceptDownloads: true });
  const logs = record(page);
  await page.goto('http://127.0.0.1:4321/pdf-tools/compress-pdf/', { waitUntil: 'networkidle' });
  await page.evaluate(() => document.querySelectorAll('astro-dev-toolbar').forEach((el) => el.remove()));
  const initial = await page.evaluate(() => ({
    overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    hasFileInput: !!document.querySelector('input[type=file]'),
    hasRun: !!document.querySelector('[data-run]'),
    title: document.title,
    h1: document.querySelector('h1')?.innerText,
    buttons: [...document.querySelectorAll('button')].filter((b) => b.getBoundingClientRect().width > 0).map((b) => b.innerText.trim()).slice(0, 20),
  }));
  await page.screenshot({ path: path.join(OUT, `landing-${label}.png`), fullPage: true });

  let selected = null;
  if (initial.hasFileInput) {
    await selectFile(page, '.scratch/pdf-edge-corpus/files/acroform.pdf');
    await settle(page, 60000).catch((e) => { selected = { settleError: String(e) }; });
    selected = selected ?? await page.evaluate(() => ({
      url: location.pathname,
      workspace: !!document.querySelector('[data-generic-workspace]:not([hidden])'),
      estimate: document.querySelector('[data-compress-estimate]:not([hidden])')?.textContent.replace(/\s+/g, ' ').trim(),
      runDisabled: document.querySelector('[data-run]')?.disabled,
      overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    }));
    await page.screenshot({ path: path.join(OUT, `landing-${label}-selected.png`), fullPage: true });
  }
  report[label] = { initial, selected, logs };
  console.log(label, JSON.stringify(report[label]));
  await page.close();
}
await browser.close();
