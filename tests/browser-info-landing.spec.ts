import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';

// browser-info defines no fields and liveRun: false (src/tools/suite/registry.ts).
// On the public landing stage the "Open tool" submit both opens the workspace
// and executes, because there is no [data-wb-field] to wait for
// (src/tools/workbench-client.ts submit handler). Values are read once per run
// by the browser-info branch in src/tools/suite/dev-extras.ts, so assertions
// check labels, shapes and agreement with this browser's own properties,
// never fixed example values. The local server was not running during authoring
// (connection refused on http://127.0.0.1:49995), so the field list and run
// behaviour above come from code, not from a browser probe.
const ROUTE = '/developer-tools/browser-info/';

const ROW_LABELS = [
  'User agent',
  'Platform',
  'Language',
  'Languages',
  'Online',
  'Cores',
  'Device memory',
  'Viewport',
  'Screen',
  'Device pixel ratio',
  'Cookies enabled',
  'Touch points',
  'WebGL',
  'WebGPU',
  'Clipboard',
  'Camera/mic (getUserMedia)',
] as const;

async function outputRows(page: Page) {
  return page.locator('[data-wb-output] table tr').evaluateAll((trs) =>
    trs.map((tr) => [...tr.querySelectorAll('th, td')].map((cell) => cell.textContent?.trim() ?? '')),
  );
}

function rowValue(rows: string[][], label: string) {
  return rows.find(([name]) => name === label)?.[1] ?? '';
}

test('browser-info landing presents the guide without downloads or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/developer-tools\/browser-info\/$/);
  await expect(page.getByRole('heading', { name: 'Browser Info', level: 1 })).toBeVisible();

  for (const id of ['read-values', 'row-guide', 'limits-and-privacy']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Steps quote the real controls; there is no example download anywhere in the guide.
  const steps = page.locator('.bi-steps');
  await expect(steps).toContainText('Open tool');
  await expect(steps).toContainText('Browser Info');
  await expect(page.locator('.tool-marketing-stack a[href^="/examples/"], .tool-marketing-stack [download]')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(
    /runs in your browser|no sign-?up required|original stays intact|no uploads? required|zero uploads|100% local/i,
  );

  // The row guide names every row the branch emits, in branch order.
  const guide = page.locator('section[aria-labelledby="row-guide"]');
  for (const label of ROW_LABELS) {
    await expect(guide).toContainText(label);
  }
  await expect(page.locator('section[aria-labelledby="limits-and-privacy"]')).toContainText('— GB (approx.)');
  await expect(page.locator('section[aria-labelledby="limits-and-privacy"]')).toContainText('makes no network request of its own');

  // Technical detail stays in a closed disclosure.
  const details = page.locator('.bi-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);

  // No FAQ marketing content exists for this tool: no visible FAQs, no FAQPage node.
  await expect(page.locator('.faq-item')).toHaveCount(0);
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const appNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'WebApplication');
  expect(appNode).toMatchObject({ name: 'Browser Info', isAccessibleForFree: true });
  expect(jsonLd['@graph'].some((node: { '@type': string }) => node['@type'] === 'FAQPage')).toBe(false);

  expect(uploads).toEqual([]);
});

test('browser-info live replay: one run lists every code row with this browser’s values, and a resize alone changes nothing', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.goto(ROUTE);

  const liveUserAgent = await page.evaluate(() => navigator.userAgent);
  const firstViewport = await page.evaluate(() => `${window.innerWidth} × ${window.innerHeight}`);
  const firstScreen = await page.evaluate(() => `${window.screen.width} × ${window.screen.height}`);

  // No fields exist, so the landing-stage submit opens the workspace and runs.
  await page.locator('[data-wb-run]').click();

  await expect(page.locator('[data-wb-meta]')).toHaveText(liveUserAgent);
  await expect(page.locator('[data-wb-output] table')).toBeVisible();

  const rows = await outputRows(page);
  expect(rows[0]).toEqual(['Property', 'Value']);
  expect(rows.slice(1).map(([label]) => label)).toEqual([...ROW_LABELS]);
  for (const [, value] of rows.slice(1)) {
    expect(value.length).toBeGreaterThan(0);
  }

  // Shape and agreement with this browser, never fixed strings.
  const userAgent = rowValue(rows, 'User agent');
  expect(userAgent).toBe(liveUserAgent);
  expect(userAgent).toMatch(/Mozilla|AppleWebKit|Chromium/);
  expect(rowValue(rows, 'Viewport')).toBe(firstViewport);
  expect(rowValue(rows, 'Viewport')).toMatch(/^\d+ × \d+$/);
  expect(rowValue(rows, 'Screen')).toBe(firstScreen);
  expect(rowValue(rows, 'Screen')).toMatch(/^\d+ × \d+$/);
  expect(rowValue(rows, 'Online')).toMatch(/^(yes|no)$/);
  expect(rowValue(rows, 'Cookies enabled')).toMatch(/^(yes|no)$/);
  for (const label of ['WebGL', 'WebGPU', 'Clipboard', 'Camera/mic (getUserMedia)'] as const) {
    expect(rowValue(rows, label)).toMatch(/^(supported|unavailable)$/);
  }
  expect(Number(rowValue(rows, 'Device pixel ratio'))).toBeGreaterThan(0);
  expect(rowValue(rows, 'Cores')).toMatch(/^(\d+|—)$/);
  expect(rowValue(rows, 'Device memory')).toMatch(/GB \(approx\.\)$/);

  // Rows-only output: no Copy or Download affordance is rendered for this tool.
  await expect(page.locator('[data-wb-actions] button, [data-wb-actions] a')).toHaveCount(0);
  await expect(page.locator('[data-wb-error]')).toBeHidden();

  // Snapshot semantics: resizing after the run leaves the table unchanged...
  await page.setViewportSize({ width: 800, height: 600 });
  const resizedViewport = await page.evaluate(() => `${window.innerWidth} × ${window.innerHeight}`);
  await page.waitForTimeout(300);
  expect(rowValue(await outputRows(page), 'Viewport')).toBe(firstViewport);

  // ...until Browser Info is selected again, which re-reads this window size.
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-output] table')).toBeVisible();
  await expect.poll(async () => rowValue(await outputRows(page), 'Viewport')).toBe(resizedViewport);
});

test('browser-info landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for browser-info stays noindex, carries no landing guide, and reads values on load', async ({ page }) => {
  await page.goto('/app/browser-info/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.bi-section')).toHaveCount(0);
  // Direct /app/ pages start in the workspace stage, where the workbench
  // auto-runs a field-less tool shortly after load.
  await expect(page.locator('[data-wb-output] table')).toContainText('User agent', { timeout: 10000 });
});
