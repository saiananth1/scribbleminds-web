// Tail probe: mobile initial/selected, reset tool, engine-invalid ZIP named .odt,
// landing controls, and the mobile "All tools" <> "Upload again" overlap check.
import { chromium } from 'playwright';
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const BASE = 'http://127.0.0.1:4361';
const ROOT = new URL('./', import.meta.url).pathname;
const FIX = '/Users/sai/Documents/Scribbleminds/tests/fixtures/office';
const ODT_MIME = 'application/vnd.oasis.opendocument.text';
await mkdir(`${ROOT}shots`, { recursive: true });

const browser = await chromium.launch({ channel: 'chrome' });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const page = await context.newPage();
page.setDefaultTimeout(60_000);

const log = { console: [], pageErrors: [], failedRequests: [], httpErrors: [], posts: [] };
page.on('console', (msg) => log.console.push(`[${msg.type()}] ${msg.text()}`));
page.on('pageerror', (err) => log.pageErrors.push(String(err)));
page.on('requestfailed', (req) => log.failedRequests.push(`${req.method()} ${req.url()} :: ${req.failure()?.errorText}`));
page.on('response', (res) => { if (res.status() >= 400) log.httpErrors.push(`${res.status()} ${res.url()}`); });
page.on('request', (req) => { if (req.method() === 'POST') log.posts.push(`${req.method()} ${req.url()}`); });

const steps = [];
function step(name, detail) {
  steps.push({ name, detail });
  console.log(`\n## ${name}\n${typeof detail === 'string' ? detail : JSON.stringify(detail, null, 2)}`);
}
async function textOf(selector) {
  return (await page.locator(selector).first().innerText().catch(() => '')).trim();
}
async function measure(label) {
  const data = await page.evaluate(() => {
    const visible = (el) => {
      const style = getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    };
    const interactive = [...document.querySelectorAll('a[href], button, input:not([type=hidden]), select, textarea, [tabindex]:not([tabindex="-1"]), [role=button]')]
      .filter(visible)
      .map((el) => {
        const r = el.getBoundingClientRect();
        const text = (el.getAttribute('aria-label') || el.textContent || el.getAttribute('placeholder') || el.getAttribute('name') || el.tagName).trim().replace(/\s+/g, ' ').slice(0, 100);
        return { tag: el.tagName.toLowerCase(), text, x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) };
      });
    const overlaps = [];
    for (let i = 0; i < interactive.length; i++) {
      for (let j = i + 1; j < interactive.length; j++) {
        const a = interactive[i], b = interactive[j];
        const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
        const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
        if (ox > 2 && oy > 2) overlaps.push(`${a.tag} "${a.text}" <> ${b.tag} "${b.text}" overlap ${ox}x${oy}`);
      }
    }
    return { viewport: { w: innerWidth, h: innerHeight }, overflowX: document.documentElement.scrollWidth > innerWidth, overlaps, controls: interactive.map((c) => `${c.tag}[${c.text}]`) };
  });
  await page.screenshot({ path: `${ROOT}shots/${label}.png`, fullPage: true });
  step(`layout ${label}`, data);
  return data;
}
async function reset() {
  await page.locator('[data-app-reset]').click();
  await page.locator('[data-generic-workspace]').waitFor({ state: 'hidden' });
}

try {
  const odt = await readFile(`${FIX}/notes.odt`);

  // ---------- mobile initial + selected ----------
  await page.goto(`${BASE}/app/odt-to-pdf/`, { waitUntil: 'networkidle' });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(400);
  await measure('app-mobile-initial');
  await page.locator('input[type=file]').first().setInputFiles({ name: 'notes.odt', mimeType: ODT_MIME, buffer: odt });
  await page.locator('[data-generic-workspace]').waitFor({ state: 'visible' });
  await page.waitForTimeout(400);
  await measure('app-mobile-selected');
  await reset();
  step('after Reset tool (mobile)', {
    workspaceHidden: await page.locator('[data-generic-workspace]').isHidden(),
    dropZoneVisible: await page.locator('[data-drop-zone]').isVisible(),
    chooseVisible: await page.getByRole('button', { name: 'Choose ODT', exact: true }).isVisible(),
  });

  // ---------- engine-invalid ZIP named .odt ----------
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.locator('input[type=file]').first().setInputFiles({ name: 'mixed.odt', mimeType: ODT_MIME, buffer: await readFile(`${FIX}/mixed.zip`) });
  await page.locator('[data-run]').click();
  const started = Date.now();
  await page.locator('[data-error]').filter({ hasText: /./ }).waitFor({ timeout: 540_000 });
  step('ZIP-not-ODT mixed.odt converted', {
    seconds: Math.round((Date.now() - started) / 1000),
    summaryError: await textOf('[data-error]'),
    resultsHidden: await page.locator('[data-results]').isHidden(),
    downloadLinks: await page.getByRole('link', { name: /Download PDF/ }).count(),
  });
  await reset();

  // ---------- mobile results overlap: is Upload again clickable? ----------
  await page.locator('input[type=file]').first().setInputFiles({ name: 'notes.odt', mimeType: ODT_MIME, buffer: odt });
  await page.locator('[data-run]').click();
  await page.getByRole('link', { name: 'Download PDF notes.pdf', exact: true }).waitFor({ timeout: 540_000 });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(400);
  await page.evaluate(() => window.scrollTo(0, 0));
  const overlapProbe = await page.evaluate(() => {
    const btn = [...document.querySelectorAll('button')].find((b) => (b.textContent || '').trim() === 'Upload again');
    const link = [...document.querySelectorAll('a[href]')].find((a) => (a.textContent || '').trim() === 'All tools');
    const rect = (el) => { const r = el.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }; };
    const b = btn ? rect(btn) : null;
    const at = b ? document.elementFromPoint(b.x + b.w / 2, b.y + b.h / 2) : null;
    return {
      uploadRect: b,
      allToolsRect: link ? rect(link) : null,
      topElementAtUploadCenter: at ? `${at.tagName.toLowerCase()}[${(at.getAttribute('aria-label') || at.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 80)}]` : null,
      topIsUploadButton: at === btn || (at && btn && at.contains(btn)),
    };
  });
  step('mobile overlap probe', overlapProbe);

  // Try a real click on Upload again at mobile; a file chooser proves it is reachable.
  const chooser = page.waitForEvent('filechooser', { timeout: 5000 }).then(() => 'filechooser opened').catch(() => 'no filechooser');
  await page.getByRole('button', { name: 'Upload again', exact: true }).click({ timeout: 5000 }).catch((e) => console.log('click error', String(e).slice(0, 200)));
  step('mobile Upload again click', { outcome: await chooser });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await reset();

  // ---------- landing ----------
  await page.goto(`${BASE}/pdf-tools/odt-to-pdf/`, { waitUntil: 'networkidle' });
  await measure('landing-desktop');
  const faq = page.locator('main details').first();
  const faqBefore = await faq.evaluate((d) => d.open);
  await faq.locator('summary').first().click();
  const faqAfter = await faq.evaluate((d) => d.open);
  step('landing FAQ toggle', { faqBefore, faqAfter });
  const picker = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose ODT', exact: true }).click();
  await (await picker).setFiles({ name: 'notes.odt', mimeType: ODT_MIME, buffer: odt });
  await page.locator('[data-generic-workspace]').waitFor({ state: 'visible' });
  step('landing Choose ODT', {
    url: page.url(),
    workspaceVisible: await page.locator('[data-generic-workspace]').isVisible(),
    runLabel: await textOf('[data-run]'),
    uploadAgainVisible: await page.getByRole('button', { name: 'Upload again', exact: true }).isVisible(),
    appResetVisible: await page.locator('[data-app-reset]').isVisible(),
  });
  await measure('landing-desktop-selected');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${BASE}/pdf-tools/odt-to-pdf/`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(400);
  await measure('landing-mobile');

  await writeFile(`${ROOT}tail-report.json`, JSON.stringify({ steps, log }, null, 2));
  step('log summary', {
    consoleErrors: log.console.filter((m) => m.startsWith('[error]')),
    consoleWarnings: log.console.filter((m) => m.startsWith('[warning]')),
    pageErrors: log.pageErrors,
    failedRequests: log.failedRequests,
    httpErrors: log.httpErrors,
    posts: log.posts,
  });
  console.log('\nDONE');
} catch (error) {
  console.log('\nERROR', String(error).slice(0, 2000));
  await page.screenshot({ path: `${ROOT}shots/tail-error.png`, fullPage: true }).catch(() => {});
  await writeFile(`${ROOT}tail-report.json`, JSON.stringify({ steps, log, error: String(error) }, null, 2));
} finally {
  await context.close();
  await browser.close();
}
