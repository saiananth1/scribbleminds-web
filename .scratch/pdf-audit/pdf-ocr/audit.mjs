import { chromium } from 'playwright';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const BASE = process.env.BASE ?? 'http://127.0.0.1:4361';
const ROOT = '/Users/sai/Documents/Scribbleminds';
const OUT = path.join(ROOT, '.scratch/pdf-audit/pdf-ocr');
const CORPUS = path.join(ROOT, '.scratch/pdf-edge-corpus/files');
const SHOTS = path.join(OUT, 'screens');
const DOWNLOADS = path.join(OUT, 'downloads');
await mkdir(SHOTS, { recursive: true });
await mkdir(DOWNLOADS, { recursive: true });

const only = process.argv.slice(2);
const OCR_TIMEOUT = 240_000;

async function verifyPdfText(filePath) {
  const data = new Uint8Array(await readFile(filePath));
  const task = getDocument({ data, useSystemFonts: true, stopAtErrors: true });
  try {
    const doc = await task.promise;
    const pages = [];
    for (let i = 1; i <= doc.numPages; i += 1) {
      const page = await doc.getPage(i);
      const content = await page.getTextContent();
      pages.push(content.items.flatMap((item) => ('str' in item ? [item.str] : [])).join(' ').trim());
      page.cleanup();
    }
    return { pages: doc.numPages, text: pages };
  } catch (error) {
    return { error: `${error?.name}: ${error?.message}` };
  } finally {
    await task.destroy().catch(() => {});
  }
}

function attachCapture(page) {
  const captured = { console: [], pageerrors: [], requestfailed: [] };
  page.on('console', (message) => {
    if (message.type() === 'error') captured.console.push(message.text());
  });
  page.on('pageerror', (error) => captured.pageerrors.push(`${error.name}: ${error.message}`));
  page.on('requestfailed', (request) => {
    captured.requestfailed.push(`${request.method()} ${request.url()} :: ${request.failure()?.errorText ?? 'unknown'}`);
  });
  return captured;
}

async function pickPdf(page, filePath) {
  const chooserPromise = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose PDF', exact: true }).click();
  const chooser = await chooserPromise;
  await chooser.setFiles(filePath);
}

async function waitOutcome(page, timeout = OCR_TIMEOUT) {
  await page.waitForFunction(() => {
    const form = document.querySelector('form[data-browser-tool]');
    const busy = form?.getAttribute('aria-busy') === 'true';
    if (busy) return false;
    const link = [...document.querySelectorAll('a')].find((a) => /^Download PDF/.test(a.getAttribute('aria-label') ?? ''));
    const err = document.querySelector('[data-error]')?.textContent?.trim() ?? '';
    const groupErr = document.querySelector('[data-group-error]')?.textContent?.trim() ?? '';
    return Boolean(link) || Boolean(err) || Boolean(groupErr);
  }, { timeout, polling: 500 });
  return page.evaluate(() => {
    const link = [...document.querySelectorAll('a')].find((a) => /^Download PDF/.test(a.getAttribute('aria-label') ?? ''));
    return {
      error: document.querySelector('[data-error]')?.textContent?.trim() ?? '',
      groupError: document.querySelector('[data-group-error]')?.textContent?.trim() ?? '',
      status: document.querySelector('[data-status]')?.textContent?.trim() ?? '',
      downloadLabel: link?.getAttribute('aria-label') ?? null,
      downloadName: link?.getAttribute('download') ?? null,
      resultsVisible: !document.querySelector('[data-results]')?.hidden,
      hasOptions: document.querySelectorAll('[data-option]').length,
    };
  });
}

async function downloadResult(page, label) {
  const pending = page.waitForEvent('download');
  await page.getByRole('link', { name: label ? new RegExp(`^${escapeRe(label)}`) : /^Download PDF/ }).click();
  const download = await pending;
  const suggested = download.suggestedFilename();
  const target = path.join(DOWNLOADS, suggested);
  await download.saveAs(target);
  return { suggested, target };
}

const escapeRe = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

async function overflow(page) {
  return page.evaluate(() => ({
    innerWidth: window.innerWidth,
    docScroll: document.documentElement.scrollWidth,
    bodyScroll: document.body.scrollWidth,
    overflowing: document.documentElement.scrollWidth > window.innerWidth,
    devToolbar: Boolean(document.querySelector('astro-dev-toolbar')),
  }));
}

async function screenshot(page, name, fullPage = false) {
  const file = path.join(SHOTS, `${name}.png`);
  await page.screenshot({ path: file, fullPage });
  return file;
}

const scenarios = {
  async landingDesktop(browser) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    const captured = attachCapture(page);
    await page.goto(`${BASE}/pdf-tools/pdf-ocr/`, { waitUntil: 'networkidle' });
    const title = await page.title();
    const layout = await overflow(page);
    const shot = await screenshot(page, 'landing-desktop', true);
    await page.close();
    return { title, layout, captured, shot };
  },

  async landingMobile(browser) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const captured = attachCapture(page);
    await page.goto(`${BASE}/pdf-tools/pdf-ocr/`, { waitUntil: 'networkidle' });
    const layout = await overflow(page);
    const shot = await screenshot(page, 'landing-mobile', true);
    await page.close();
    return { layout, captured, shot };
  },

  async appDesktop(browser) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    const captured = attachCapture(page);
    await page.goto(`${BASE}/app/pdf-ocr/`, { waitUntil: 'networkidle' });
    const title = await page.title();
    const layout = await overflow(page);
    const shot = await screenshot(page, 'app-desktop', true);
    await page.close();
    return { title, layout, captured, shot };
  },

  async appMobile(browser) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const captured = attachCapture(page);
    await page.goto(`${BASE}/app/pdf-ocr/`, { waitUntil: 'networkidle' });
    const layout = await overflow(page);
    const shot = await screenshot(page, 'app-mobile', true);
    await page.close();
    return { layout, captured, shot };
  },

  async scannedCorpus(browser) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    const captured = attachCapture(page);
    await page.goto(`${BASE}/app/pdf-ocr/`, { waitUntil: 'networkidle' });
    await pickPdf(page, path.join(CORPUS, 'scanned.pdf'));
    await page.locator('[data-run]').waitFor({ state: 'visible' });
    await page.locator('[data-run]').click();
    const outcome = await waitOutcome(page);
    const shot = await screenshot(page, 'corpus-scanned-outcome');
    const layout = await overflow(page);
    let download;
    if (outcome.downloadLabel) {
      const saved = await downloadResult(page, outcome.downloadLabel);
      download = { ...saved, verified: await verifyPdfText(saved.target) };
    }
    await page.close();
    return { outcome, layout, captured, shot, download };
  },

  async scanText1p(browser) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    const captured = attachCapture(page);
    await page.goto(`${BASE}/app/pdf-ocr/`, { waitUntil: 'networkidle' });
    await pickPdf(page, path.join(OUT, 'fixture-scan-text-1p.pdf'));
    const uploaded = await page.evaluate(() => ({
      hasOptions: document.querySelectorAll('[data-option]').length,
      status: document.querySelector('[data-status]')?.textContent?.trim() ?? '',
      runVisible: !document.querySelector('[data-run]')?.hidden,
      previewStatus: document.querySelector('[data-preview-status]')?.textContent?.trim() ?? '',
    }));
    await page.locator('[data-run]').click();
    const outcome = await waitOutcome(page);
    const shot = await screenshot(page, 'scan-text-1p-result');
    let download;
    if (outcome.downloadLabel) {
      const saved = await downloadResult(page, outcome.downloadLabel);
      download = { ...saved, verified: await verifyPdfText(saved.target) };
    }
    const layout = await overflow(page);
    await page.close();
    return { uploaded, outcome, layout, captured, shot, download };
  },

  async scanText2p(browser) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    const captured = attachCapture(page);
    await page.goto(`${BASE}/app/pdf-ocr/`, { waitUntil: 'networkidle' });
    await pickPdf(page, path.join(OUT, 'fixture-scan-text-2p.pdf'));
    await page.locator('[data-run]').click();
    const outcome = await waitOutcome(page);
    const shot = await screenshot(page, 'scan-text-2p-result');
    let download;
    if (outcome.downloadLabel) {
      const saved = await downloadResult(page, outcome.downloadLabel);
      download = { ...saved, verified: await verifyPdfText(saved.target) };
    }
    await page.close();
    return { outcome, captured, shot, download };
  },

  async scanMixed(browser) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    const captured = attachCapture(page);
    await page.goto(`${BASE}/app/pdf-ocr/`, { waitUntil: 'networkidle' });
    await pickPdf(page, path.join(OUT, 'fixture-scan-mixed.pdf'));
    await page.locator('[data-run]').click();
    const outcome = await waitOutcome(page);
    const shot = await screenshot(page, 'scan-mixed-result');
    let download;
    if (outcome.downloadLabel) {
      const saved = await downloadResult(page, outcome.downloadLabel);
      download = { ...saved, verified: await verifyPdfText(saved.target) };
    }
    await page.close();
    return { outcome, captured, shot, download };
  },

  async textPlusScan(browser) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    const captured = attachCapture(page);
    await page.goto(`${BASE}/app/pdf-ocr/`, { waitUntil: 'networkidle' });
    await pickPdf(page, path.join(OUT, 'fixture-text-plus-scan.pdf'));
    await page.locator('[data-run]').click();
    const outcome = await waitOutcome(page);
    const shot = await screenshot(page, 'text-plus-scan-result');
    let download;
    if (outcome.downloadLabel) {
      const saved = await downloadResult(page, outcome.downloadLabel);
      download = { ...saved, verified: await verifyPdfText(saved.target) };
    }
    await page.close();
    return { outcome, captured, shot, download };
  },

  async oversized(browser) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    const captured = attachCapture(page);
    await page.goto(`${BASE}/app/pdf-ocr/`, { waitUntil: 'networkidle' });
    await pickPdf(page, path.join(OUT, 'fixture-oversized.pdf'));
    await page.waitForTimeout(1200);
    const state = await page.evaluate(() => ({
      groupError: document.querySelector('[data-group-error]')?.textContent?.trim() ?? '',
      error: document.querySelector('[data-error]')?.textContent?.trim() ?? '',
    }));
    const shot = await screenshot(page, 'oversized');
    await page.close();
    return { state, captured, shot };
  },

  async repeatRun(browser) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    const captured = attachCapture(page);
    await page.goto(`${BASE}/app/pdf-ocr/`, { waitUntil: 'networkidle' });
    const runs = [];
    for (let attempt = 1; attempt <= 2; attempt += 1) {
      await pickPdf(page, path.join(OUT, 'fixture-scan-text-1p.pdf'));
      await page.locator('[data-run]').click();
      const outcome = await waitOutcome(page);
      runs.push({ attempt, downloadLabel: outcome.downloadLabel, error: outcome.error });
      if (outcome.downloadLabel) {
        const saved = await downloadResult(page, outcome.downloadLabel);
        runs[attempt - 1].verified = await verifyPdfText(saved.target);
      }
      await page.getByRole('button', { name: 'Start over' }).click();
      await page.waitForFunction(() => !document.querySelector('[data-results]') || document.querySelector('[data-results]').hidden);
    }
    const shot = await screenshot(page, 'repeat-run-end');
    await page.close();
    return { runs, captured, shot };
  },

  async textCorpus(browser) {
    const names = ['simple-3p.pdf', 'mixed-sizes.pdf', 'rotated.pdf', 'images.pdf', 'tables.pdf'];
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    const captured = attachCapture(page);
    const runs = [];
    for (const name of names) {
      await page.goto(`${BASE}/app/pdf-ocr/`, { waitUntil: 'networkidle' });
      await pickPdf(page, path.join(CORPUS, name));
      await page.locator('[data-run]').click();
      const outcome = await waitOutcome(page, 60_000);
      runs.push({ name, ...outcome });
      if (outcome.downloadLabel) await screenshot(page, `corpus-${name}-UNEXPECTED-result`);
    }
    const shot = await screenshot(page, 'corpus-text-last');
    await page.close();
    return { runs, captured, shot };
  },

  async twelvePages(browser) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    const captured = attachCapture(page);
    await page.goto(`${BASE}/app/pdf-ocr/`, { waitUntil: 'networkidle' });
    await pickPdf(page, path.join(CORPUS, 'twelve-pages.pdf'));
    await page.locator('[data-run]').click();
    const outcome = await waitOutcome(page, 90_000);
    const shot = await screenshot(page, 'corpus-twelve-pages');
    await page.close();
    return { outcome, captured, shot };
  },

  async blankMixed(browser) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    const captured = attachCapture(page);
    await page.goto(`${BASE}/app/pdf-ocr/`, { waitUntil: 'networkidle' });
    await pickPdf(page, path.join(CORPUS, 'blank-mixed.pdf'));
    await page.locator('[data-run]').click();
    const outcome = await waitOutcome(page);
    const shot = await screenshot(page, 'corpus-blank-mixed');
    await page.close();
    return { outcome, captured, shot };
  },

  async corruptPdf(browser) {
    return invalidCase(browser, 'corrupt.pdf', 'corpus-corrupt');
  },

  async zeroByte(browser) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    const captured = attachCapture(page);
    await page.goto(`${BASE}/app/pdf-ocr/`, { waitUntil: 'networkidle' });
    await pickPdf(page, path.join(CORPUS, 'zero-byte.pdf'));
    await page.waitForTimeout(1500);
    const state = await page.evaluate(() => ({
      groupError: document.querySelector('[data-group-error]')?.textContent?.trim() ?? '',
      status: document.querySelector('[data-status]')?.textContent?.trim() ?? '',
      error: document.querySelector('[data-error]')?.textContent?.trim() ?? '',
    }));
    const shot = await screenshot(page, 'corpus-zero-byte');
    await page.close();
    return { state, captured, shot };
  },

  async notAPdf(browser) {
    return invalidCase(browser, 'not-a-pdf.pdf', 'corpus-not-a-pdf');
  },

  async protectedPdf(browser) {
    return invalidCase(browser, 'protected.pdf', 'corpus-protected');
  },

  async mobileResult(browser) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const captured = attachCapture(page);
    await page.goto(`${BASE}/pdf-tools/pdf-ocr/`, { waitUntil: 'networkidle' });
    await pickPdf(page, path.join(OUT, 'fixture-scan-text-1p.pdf'));
    const uploadedLayout = await overflow(page);
    await page.locator('[data-run]').click();
    const outcome = await waitOutcome(page);
    const resultLayout = await overflow(page);
    const shot = await screenshot(page, 'mobile-public-result', true);
    let download;
    if (outcome.downloadLabel) {
      const saved = await downloadResult(page, outcome.downloadLabel);
      download = { ...saved, verified: await verifyPdfText(saved.target) };
    }
    await page.close();
    return { uploadedLayout, outcome, resultLayout, captured, shot, download };
  },
};

async function invalidCase(browser, name, shotName) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const captured = attachCapture(page);
  await page.goto(`${BASE}/app/pdf-ocr/`, { waitUntil: 'networkidle' });
  await pickPdf(page, path.join(CORPUS, name));
  await page.locator('[data-run]').click();
  const outcome = await waitOutcome(page, 90_000);
  const shot = await screenshot(page, shotName);
  await page.close();
  return { outcome, captured, shot };
}

const browser = await chromium.launch();
const report = {};
try {
  for (const [name, run] of Object.entries(scenarios)) {
    if (only.length && !only.includes(name)) continue;
    const started = Date.now();
    try {
      report[name] = await run(browser);
      console.error(`[done] ${name} in ${Math.round((Date.now() - started) / 1000)}s`);
    } catch (error) {
      report[name] = { scenarioError: `${error?.name}: ${error?.message}` };
      console.error(`[FAIL] ${name}: ${error?.message}`);
    }
    await writeFile(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2));
  }
} finally {
  await browser.close();
}
console.log(JSON.stringify(report, null, 2));
