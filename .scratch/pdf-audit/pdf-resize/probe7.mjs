import { chromium } from '@playwright/test';

const base = 'http://127.0.0.1:4361';
const corpus = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
await page.goto(base + '/pdf-tools/pdf-resize/', { waitUntil: 'networkidle' });
const counts = await page.evaluate(() => ({
  roots: [...document.querySelectorAll('[data-workbench-tool]')].map((n) => ({ slug: n.getAttribute('data-workbench-tool')?.slice(0, 80), visible: n.offsetParent !== null, h: n.getBoundingClientRect().height })),
  runs: [...document.querySelectorAll('[data-wb-run]')].map((n) => ({ visible: n.offsetParent !== null, text: n.textContent?.trim() })),
  outs: [...document.querySelectorAll('[data-wb-output]')].map((n) => ({ visible: n.offsetParent !== null })),
  inputs: [...document.querySelectorAll('input[type=file]')].map((n) => ({ id: n.id, visible: n.offsetParent !== null })),
}));
console.log(JSON.stringify(counts, null, 1));
await browser.close();
