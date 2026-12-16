import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// Installed Playwright types lag the runtime option; timers must keep
// advancing or the workbench stage never opens.
async function installFrozenClock(page: Page, time: string) {
  await (page.clock.install as (options: { time: Date; shouldAdvanceTime: boolean }) => Promise<void>)({
    time: new Date(time),
    shouldAdvanceTime: true,
  });
}

// The processor (src/tools/suite/social-suite.ts, cover-letter-layout branch)
// joins [name, today, '', `Dear ${recipient},`, '', body.trim(), '',
// 'Sincerely,', name] with \n, where today is the current UTC date as
// YYYY-MM-DD, recipient falls back to 'Hiring Manager' only when empty, and
// body falls back to a fixed sentence only when exactly empty. It returns
// that string as both the document preview and a fixed-name
// cover-letter.txt (text/plain) download. Every expected output below was
// verified by replicating that assembly in
// .scratch/cover-letter-layout-probe/probe.mjs, with the clock frozen at
// noon UTC on 2026-05-20 so the date line reads 2026-05-20.
const ROUTE = '/career-tools/cover-letter-layout/';
const ACTION = 'Format Cover Letter';
const META = 'Formatted printable cover letter (use Print / Save as PDF).';
// Probe-generated worked output (.scratch/cover-letter-layout-probe/full.txt):
// 273 bytes, nine lines for the Jordan Patel / Ms Amara Okafor inputs.
const exampleTxt = fileURLToPath(new URL('./fixtures/examples/cover-letter-layout/cover-letter.txt', import.meta.url));
const OUTPUT_BYTES = 273;

const workedOutput = [
  'Jordan Patel',
  '2026-05-20',
  '',
  'Dear Ms Amara Okafor,',
  '',
  'I am applying for the Senior Product Engineer role. Over four years I have built offline-first reporting tools used by 12,000 clinic staff, cutting monthly reporting time from two days to three hours.',
  '',
  'Sincerely,',
  'Jordan Patel',
].join('\n');

const minimalOutput = [
  '',
  '2026-05-20',
  '',
  'Dear Hiring Manager,',
  '',
  'I am excited to apply for the Product Engineer role...',
  '',
  'Sincerely,',
  '',
].join('\n');

const multiParagraphBody = '\n  I am writing to apply for the Senior Product Designer role at Brightpath Analytics.\n\nOver six years I have shipped offline-first analytics dashboards used by 40,000 clinicians, improving task completion by 32 percent.\n\nI would welcome the chance to discuss how that work fits your team.\n  ';
const multiParagraphOutput = [
  'Jordan Patel',
  '2026-05-20',
  '',
  'Dear Hiring Manager at Brightpath Analytics,',
  '',
  'I am writing to apply for the Senior Product Designer role at Brightpath Analytics.',
  '',
  'Over six years I have shipped offline-first analytics dashboards used by 40,000 clinicians, improving task completion by 32 percent.',
  '',
  'I would welcome the chance to discuss how that work fits your team.',
  '',
  'Sincerely,',
  'Jordan Patel',
].join('\n');

const whitespaceOutput = [
  '  Ana Sousa  ',
  '2026-05-20',
  '',
  'Dear  ,',
  '',
  'Short body line.',
  '',
  'Sincerely,',
  '  Ana Sousa  ',
].join('\n');

// Attribute locators: the guide quotes the same field labels as text, so
// label-based lookups could collide with guide copy.
const field = (page: Page, name: string) => page.locator(`form[data-workbench-tool] [data-wb-field][name="${name}"]`);
const nameField = (page: Page) => field(page, 'name');
const recipientField = (page: Page) => field(page, 'recipient');
const bodyField = (page: Page) => field(page, 'input');

// On the landing stage only the Letter body field shows; Your name and
// Recipient or company are secondary fields hidden until the first
// Format Cover Letter selection opens the workspace.
async function openWorkspace(page: Page) {
  if (!(await nameField(page).isVisible())) {
    await page.getByRole('button', { name: ACTION, exact: true }).click();
  }
  await expect(nameField(page)).toBeVisible({ timeout: 20_000 });
  await expect(recipientField(page)).toBeVisible();
}

async function formatWith(page: Page, values: { name: string; recipient: string; body: string }) {
  await openWorkspace(page);
  await nameField(page).fill(values.name);
  await recipientField(page).fill(values.recipient);
  await bodyField(page).fill(values.body);
  await page.getByRole('button', { name: ACTION, exact: true }).click();
}

// toContainText normalises whitespace, which would hide the blank lines this
// tool exists to produce — compare the raw textContent instead.
async function expectExactOutput(page: Page, expected: string) {
  await expect
    .poll(
      () => page.evaluate(() => document.querySelector('[data-wb-output] pre')?.textContent ?? ''),
      { timeout: 20_000 },
    )
    .toBe(expected);
}

test('cover-letter-layout landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/career-tools/cover-letter-layout/');
});

test('cover-letter-layout worked example replays through the real controls: exact preview, meta and cover-letter.txt download', async ({ page }) => {
  test.setTimeout(90_000);
  const uploads: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await installFrozenClock(page, '2026-05-20T12:00:00Z');
  await page.goto(ROUTE);
  // Letter body is the primary field on the landing stage; format once to
  // open the workspace, then fill the secondary name/recipient fields.
  await bodyField(page).fill('I am applying for the Senior Product Engineer role. Over four years I have built offline-first reporting tools used by 12,000 clinic staff, cutting monthly reporting time from two days to three hours.');
  await openWorkspace(page);
  await nameField(page).fill('Jordan Patel');
  await recipientField(page).fill('Ms Amara Okafor');
  await page.getByRole('button', { name: ACTION, exact: true }).click();

  await expectExactOutput(page, workedOutput);
  await expect(page.locator('[data-wb-meta]')).toHaveText(META);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
  await expect(page.getByRole('button', { name: 'Print / Save as PDF', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Copy output', exact: true })).toHaveCount(0);

  // The download is the same string as the preview, under the fixed name.
  const link = page.getByRole('link', { name: 'Download cover-letter.txt', exact: true });
  await expect(link).toBeVisible({ timeout: 20_000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe('cover-letter.txt');
  const downloaded = await readFile((await download.path())!);
  expect(downloaded.toString('utf-8')).toBe(workedOutput);
  expect(downloaded.equals(await readFile(exampleTxt))).toBe(true);

  expect(uploads).toEqual([]);
});

test('cover-letter-layout keeps internal paragraph breaks and trims only the body ends', async ({ page }) => {
  await installFrozenClock(page, '2026-05-20T12:00:00Z');
  await page.goto(ROUTE);
  await formatWith(page, {
    name: 'Jordan Patel',
    recipient: 'Hiring Manager at Brightpath Analytics',
    body: multiParagraphBody,
  });
  await expectExactOutput(page, multiParagraphOutput);
  await expect(page.locator('[data-wb-meta]')).toHaveText(META);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('cover-letter-layout does not trim the name or a whitespace-only recipient', async ({ page }) => {
  await installFrozenClock(page, '2026-05-20T12:00:00Z');
  await page.goto(ROUTE);
  await formatWith(page, { name: '  Ana Sousa  ', recipient: ' ', body: 'Short body line.' });
  await expectExactOutput(page, whitespaceOutput);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('cover-letter-layout defines no refusal for blank fields: fallbacks produce the minimal letter', async ({ page }) => {
  await installFrozenClock(page, '2026-05-20T12:00:00Z');
  await page.goto(ROUTE);
  await openWorkspace(page);
  await page.getByRole('button', { name: ACTION, exact: true }).click();
  await expectExactOutput(page, minimalOutput);
  await expect(page.locator('[data-wb-meta]')).toHaveText(META);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('cover-letter-layout landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for cover-letter-layout stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/cover-letter-layout/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.cl-section')).toHaveCount(0);
});
