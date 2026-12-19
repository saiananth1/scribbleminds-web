// 71-tool PDF audit: multi-page continuous scroll, pagination leftovers, sticky/flush toolbar.
// Self-contained: boots `npm run dev` on PORT, audits, then tears the server down.
import { spawn } from 'node:child_process';
import { writeFileSync, appendFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

const ROOT = '/Users/sai/Documents/Scribbleminds';
const PORT = 4363;
const BASE = `http://127.0.0.1:${PORT}`;
const OUT = process.env.AUDIT_OUT ?? '/private/var/folders/35/bqgglvzd4wdbw8ngzj3pdnhr0000gn/T/opencode/pdf-71-audit.txt';

const SLUGS = `compress-pdf crop-pdf-pages csv-to-pdf delete-pdf-pages edit-pdf excel-to-pdf extract-pdf-images extract-pdf-pages fill-pdf-form flatten-pdf html-to-pdf images-to-pdf markdown-to-pdf merge-pdf number-pdf-pages odp-to-pdf ods-to-pdf odt-to-pdf organize-pdf pdf-add-date pdf-annotator pdf-attachments pdf-bates pdf-booklet pdf-change-password pdf-color-space pdf-compare pdf-converter pdf-delete-blank pdf-duplicate pdf-extract-odd-even pdf-fonts pdf-header-footer pdf-inspector pdf-interleave pdf-margins pdf-n-up pdf-ocr pdf-page-counter pdf-page-dimensions pdf-presentation pdf-remove-metadata pdf-resize pdf-restrict pdf-reverse pdf-screenshot pdf-size-analyzer pdf-structure pdf-studio pdf-to-html pdf-to-jpg pdf-to-pdfa pdf-to-png pdf-to-text pdf-to-webp pdf-version pdf-viewer pdf-word-counter powerpoint-to-pdf protect-pdf redact-pdf rotate-pdf-pages rtf-to-pdf scan-to-pdf sign-pdf split-pdf txt-to-pdf unlock-pdf watermark-pdf word-to-pdf zip-to-pdf`.split(/\s+/);

function twoPagePdf() {
  return (async () => {
    const doc = await PDFDocument.create();
    const font = await doc.embedFont(StandardFonts.Helvetica);
    for (const n of [1, 2]) {
      const page = doc.addPage([595, 842]);
      page.drawText(`Audit page ${n}`, { x: 60, y: 760, size: 28, font, color: rgb(0.1, 0.1, 0.1) });
      for (let i = 0; i < 24; i++) {
        page.drawText(`Line ${i + 1} of page ${n}: the quick brown fox jumps over the lazy dog.`, { x: 60, y: 700 - i * 24, size: 12, font });
      }
    }
    return Buffer.from(await doc.save());
  })();
}

async function waitForServer() {
  for (let i = 0; i < 120; i++) {
    try {
      const res = await fetch(`${BASE}/pdf-tools/`);
      if (res.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error('dev server did not start');
}

const LOG = [];
function log(line) {
  LOG.push(line);
  appendFileSync(OUT, line + '\n');
}

const server = spawn('npm', ['run', 'dev', '--', '--ignore-lock', '--host', '127.0.0.1', '--port', String(PORT)], {
  cwd: ROOT, detached: true, stdio: 'ignore', env: { ...process.env, NODE_ENV: 'test' },
});

let browser;
try {
  writeFileSync(OUT, '');
  await waitForServer();
  browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const pdfBuffer = await twoPagePdf();

  const results = [];
  for (const [i, slug] of SLUGS.entries()) {
    const route = `${BASE}/app/${slug}/`;
    const problems = [];
    let uploaded = false;
    let sheets = 0;
    let scrollable = null;
    let page2Reachable = null;
    let toolbar = null;
    const pageErrors = [];
    page.removeAllListeners('pageerror');
    page.on('pageerror', (e) => pageErrors.push(e.message));

    try {
      const res = await page.goto(route, { waitUntil: 'load', timeout: 90000 });
      if (!res || res.status() >= 400) problems.push(`route ${res?.status()}`);
      await page.waitForTimeout(250);

      const accept = await page.locator('input[type=file]').first().getAttribute('accept').catch(() => null);
      if (accept !== null && /pdf/i.test(accept)) {
        await page.locator('input[type=file]').first().setInputFiles({ name: 'audit.pdf', mimeType: 'application/pdf', buffer: pdfBuffer });
        uploaded = true;
        await page.waitForFunction(() => document.querySelectorAll('[data-page-index]').length >= 2
          || document.querySelector('.pdf-studio-toolbar') || document.querySelector('[data-wb-stage="workspace"]')
          || document.querySelector('.pdf-results'), null, { timeout: 20000 }).catch(() => {});
        await page.waitForTimeout(800);

        sheets = await page.locator('[data-page-index]').count();
        if (sheets < 2) problems.push(`pages=${sheets} (expected 2)`);

        const scroll = await page.evaluate(() => {
          const stage = document.querySelector('[data-stage]');
          const scroller = stage ?? document.scrollingElement;
          const before = { top: scroller.scrollTop, max: scroller.scrollHeight - scroller.clientHeight };
          scroller.scrollTop = before.max;
          return { ...before, isStage: Boolean(stage) };
        });
        scrollable = scroll.max > 4;
        if (!scrollable) problems.push(`not scrollable (max=${scroll.max})`);
        await page.waitForTimeout(400);
        page2Reachable = await page.evaluate(() => {
          const second = document.querySelector('[data-page-index="1"]');
          if (!second) return false;
          const r = second.getBoundingClientRect();
          return r.bottom > 0 && r.top < window.innerHeight;
        });
        if (sheets >= 2 && !page2Reachable) problems.push('page 2 not reachable by scrolling');

        // Pagination leftovers inside the preview surface only.
        const pager = await page.evaluate(() => {
          const zones = [...document.querySelectorAll('[data-stage], .preview-toolbar, .pdf-studio-toolbar')];
          const hits = [];
          const bad = /(^|\D)(1|2)\s*(of|\/)\s*2(\D|$)|move to (the )?(first|second|next|previous) page/i;
          for (const zone of zones) {
            const text = (zone.innerText || '').replace(/\s+/g, ' ').trim();
            if (bad.test(text)) hits.push(`text "${text.match(bad)[0]}"`);
            for (const el of zone.querySelectorAll('button, a, [role=button]')) {
              const label = `${el.getAttribute('aria-label') ?? ''} ${el.getAttribute('title') ?? ''} ${el.textContent ?? ''}`.trim();
              if (/^(move to |go to )?(first|second|next|previous|last) page$/i.test(label)) hits.push(`control "${label}"`);
            }
            if (zone.querySelector('[data-page-nav], [data-preview-prev], [data-preview-next]')) hits.push('page-nav node');
          }
          return hits;
        });
        if (pager.length) problems.push(`pagination: ${pager.join(', ')}`);
      }

      // Toolbar geometry (works on empty and workspace screens).
      toolbar = await page.evaluate(() => {
        const header = document.querySelector('.site-header');
        const bar = [...document.querySelectorAll('.preview-toolbar, .pdf-studio-toolbar')].find((el) => el.getBoundingClientRect().height > 0);
        if (!header || !bar) return null;
        const hb = header.getBoundingClientRect().bottom;
        const rb = bar.getBoundingClientRect();
        const cs = getComputedStyle(bar);
        return { position: cs.position, top: cs.top, gap: Math.round(rb.top - hb), height: Math.round(rb.height) };
      });
      if (!toolbar) problems.push('toolbar missing');
      else {
        if (toolbar.position !== 'sticky') problems.push(`toolbar position=${toolbar.position}`);
        if (Math.abs(toolbar.gap) > 2) problems.push(`toolbar gap=${toolbar.gap}px below header`);
      }

      // Frame check: the preview column must not add gray padding around the toolbar.
      const framePad = await page.evaluate(() => {
        const preview = document.querySelector('.converter-preview');
        return preview ? getComputedStyle(preview).padding : null;
      });
      if (framePad && framePad !== '0px') problems.push(`preview padding=${framePad}`);

      if (pageErrors.length) problems.push(`pageerror: ${pageErrors[0].slice(0, 80)}`);
    } catch (error) {
      problems.push(`threw: ${String(error.message ?? error).split('\n')[0].slice(0, 100)}`);
    }

    const status = problems.length ? 'FAIL' : uploaded ? 'PASS' : 'PASS(no-pdf-input)';
    const detail = `uploaded=${uploaded} sheets=${sheets} scroll=${scrollable} page2=${page2Reachable} toolbar=${toolbar ? `${toolbar.position}@${toolbar.top} gap=${toolbar.gap}` : 'none'}`;
    const line = `${String(i + 1).padStart(2)}. ${slug.padEnd(22)} ${status.padEnd(18)} ${detail}${problems.length ? ` :: ${problems.join(' | ')}` : ''}`;
    results.push({ slug, status, problems });
    console.log(line);
    log(line);
  }

  const fails = results.filter((r) => r.problems.length);
  log('');
  log(`SUMMARY ${results.length - fails.length}/${results.length} passed${fails.length ? `; failures: ${fails.map((f) => f.slug).join(', ')}` : ''}`);
  console.log(`SUMMARY ${results.length - fails.length}/${results.length} passed${fails.length ? `; failures: ${fails.map((f) => f.slug).join(', ')}` : ''}`);
} finally {
  await browser?.close();
  try { process.kill(-server.pid, 'SIGTERM'); } catch {}
}
