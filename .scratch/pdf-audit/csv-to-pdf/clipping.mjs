import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';
const base = process.env.BASE ?? 'http://127.0.0.1:4361';
const corpus = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const browser = await chromium.launch({ channel: 'chrome' });

async function clipped(page, label) {
  const out = await page.evaluate(() => {
    const bad = [];
    const els = [...document.querySelectorAll('main *')];
    for (const el of els) {
      const s = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      if (r.width < 8 || r.height < 8) continue;
      if (s.display === 'none' || s.visibility === 'hidden') continue;
      const clipsX = s.overflowX === 'hidden' || s.overflowX === 'clip';
      if (clipsX && el.scrollWidth > el.clientWidth + 2) {
        bad.push({ kind: 'self', tag: el.tagName, cls: String(el.className).slice(0, 40), text: (el.innerText || '').trim().slice(0, 60), scrollWidth: el.scrollWidth, clientWidth: el.clientWidth });
        continue;
      }
      // ancestor clip check for leaf text
      if (el.children.length === 0 && (el.textContent || '').trim()) {
        let a = el.parentElement;
        while (a && a !== document.body) {
          const as = getComputedStyle(a);
          if (as.overflowX === 'hidden' || as.overflowX === 'clip') {
            const ar = a.getBoundingClientRect();
            if (r.right > ar.right + 1 || r.left < ar.left - 1) {
              bad.push({ kind: 'ancestor', tag: el.tagName, text: (el.textContent || '').trim().slice(0, 60), ancestor: a.tagName + '.' + String(a.className).slice(0, 30), elRight: Math.round(r.right), clipRight: Math.round(ar.right) });
            }
            break;
          }
          a = a.parentElement;
        }
      }
    }
    return bad.slice(0, 20);
  });
  console.log(`[${label}] clipped: ${JSON.stringify(out)}`);
}

async function audit(viewport, tag) {
  const context = await browser.newContext({ viewport, acceptDownloads: true });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
  await page.goto(`${base}/app/csv-to-pdf/`, { waitUntil: 'networkidle' });
  await page.addStyleTag({ content: 'astro-dev-toolbar{display:none!important}' });
  await clipped(page, `${tag} app initial`);
  const picker = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose CSV', exact: true }).click();
  await (await picker).setFiles({ name: 'wide-200.csv', mimeType: 'text/csv', buffer: await readFile(`${corpus}/wide-200.csv`) });
  await page.getByRole('button', { name: 'Convert CSV to PDF', exact: true }).waitFor();
  await page.waitForTimeout(300);
  await clipped(page, `${tag} app wide chosen`);
  await page.getByRole('button', { name: 'Convert CSV to PDF', exact: true }).click();
  await page.locator('a[download$=".pdf"]').first().waitFor({ state: 'visible', timeout: 120000 });
  await clipped(page, `${tag} app wide converted`);
  console.log(`[${tag}] errors: ${errors.length ? errors.join(' | ') : 'none'}`);
  await context.close();

  const context2 = await browser.newContext({ viewport });
  const page2 = await context2.newPage();
  await page2.goto(`${base}/pdf-tools/csv-to-pdf/`, { waitUntil: 'networkidle' });
  await page2.addStyleTag({ content: 'astro-dev-toolbar{display:none!important}' });
  await clipped(page2, `${tag} landing`);
  await context2.close();
}

await audit({ width: 1440, height: 1000 }, 'desktop');
await audit({ width: 390, height: 844 }, 'mobile');
await browser.close();
