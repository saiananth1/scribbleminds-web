import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';
import { jpegInfo, unzipEntries } from './helpers.mjs';

const BASE = process.env.AUDIT_BASE ?? 'http://127.0.0.1:4321';
const root = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/extract-pdf-images';
const browser = await chromium.launch({ executablePath: process.env.CHROME_HEADLESS });

async function setup() {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
  await page.goto(`${BASE}/app/extract-pdf-images/`, { waitUntil: 'domcontentloaded' });
  await page.locator('input[type=file]').setInputFiles(`${root}/fixtures/thirty-jpegs.pdf`);
  await page.getByRole('button', { name: 'Extract JPEGs' }).click();
  await page.getByRole('link', { name: /Download JPG/ }).first().waitFor({ state: 'visible', timeout: 60000 });
  return page;
}

// A) Click the 11th link first, in a fresh run.
{
  const page = await setup();
  const links = page.getByRole('link', { name: /Download JPG/ });
  const [d] = await Promise.all([page.waitForEvent('download', { timeout: 15000 }).catch((e) => e.message), links.nth(10).click()]);
  console.log('A) first click is link #11:', typeof d === 'string' ? `NO DOWNLOAD (${d.split('\n')[0]})` : d.suggestedFilename());
  await page.close();
}

// B) Verify every download link's blob is a valid JPEG via fetch in-page.
{
  const page = await setup();
  const info = await page.evaluate(async () => {
    const links = [...document.querySelectorAll('a[download]')];
    const out = [];
    for (const link of links) {
      const res = await fetch(link.href);
      const buf = new Uint8Array(await res.arrayBuffer());
      out.push({ name: link.download, size: buf.length, head: [...buf.slice(0, 3)], tail: [...buf.slice(-2)] });
    }
    return out;
  });
  const bad = info.filter((i) => !(i.head[0] === 255 && i.head[1] === 216 && i.head[2] === 255 && i.tail[0] === 255 && i.tail[1] === 217));
  console.log('B) blob links:', info.length, 'invalid:', bad.length, bad.slice(0, 3));
  console.log('   sizes:', info.map((i) => i.size).join(','));
  await page.close();
}

// C) ZIP download of all 30 and entry verification.
{
  const page = await setup();
  const zip = page.getByRole('button', { name: 'Download all (.zip)' });
  const [d] = await Promise.all([page.waitForEvent('download'), zip.click()]);
  const p = `${root}/downloads/thirty-jpegs.zip`;
  await d.saveAs(p);
  const bytes = await readFile(p);
  const entries = unzipEntries(bytes);
  console.log('C) zip:', d.suggestedFilename(), bytes.length, 'entries:', entries.length,
    'validJpegs:', entries.filter((e) => jpegInfo(e.data).ok).length,
    'names:', entries.slice(0, 3).map((e) => e.name), '...', entries.slice(-1).map((e) => e.name));
  await page.close();
}
await browser.close();
