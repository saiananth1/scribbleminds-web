import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// Expected outputs are the exact template strings the processor returns
// (src/tools/suite/dev-suite.ts). The fixtures under
// tests/fixtures/examples/gitignore-generator/ are byte-for-byte those
// strings, trailing newline included; they are test assets, not published
// example downloads.
const fixture = (name: string) =>
  readFile(fileURLToPath(new URL(`./fixtures/examples/gitignore-generator/${name}.gitignore`, import.meta.url)), 'utf8');

const BANNED_PHRASES = [
  /runs in your browser/i,
  /no sign-?up required/i,
  /original stays intact/i,
  /no uploads? required/i,
  /zero uploads?/i,
];

const STACK_LABEL = 'Tech stack';
const ACTION = 'Generate .gitignore';

async function generate(page: Page, stack: string) {
  const select = page.getByLabel(STACK_LABEL);
  // On the landing stage only primary fields show; enter the workspace first if needed.
  if (!(await select.isVisible())) {
    await page.getByRole('button', { name: ACTION, exact: true }).click();
  }
  await select.selectOption(stack);
  await page.getByRole('button', { name: ACTION, exact: true }).click();
}

async function expectOutput(page: Page, stack: string, expected: string) {
  const output = page.locator('[data-wb-output] pre');
  await expect.poll(async () => (await output.textContent()) ?? '').toBe(expected);
  await expect(page.locator('[data-wb-meta]')).toHaveText(`.gitignore template (${stack})`);
}

test('gitignore-generator landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/developer-tools/gitignore-generator/');
});

test('gitignore-generator selections replay through the real controls: all six templates, copy only', async ({ page }) => {
  test.setTimeout(90_000);
  const uploads: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.goto('/developer-tools/gitignore-generator/');

  // Worked example: python output matches the fixture byte-for-byte.
  await generate(page, 'python');
  await expectOutput(page, 'python', await fixture('python'));
  await expect(page.getByRole('button', { name: 'Copy output', exact: true })).toBeVisible();
  await expect(page.locator('[data-wb-actions] a')).toHaveCount(0);

  // The other defined templates, exact node/go/rust strings.
  await generate(page, 'node');
  await expectOutput(page, 'node', await fixture('node'));
  await generate(page, 'go');
  await expectOutput(page, 'go', await fixture('go'));
  await generate(page, 'rust');
  await expectOutput(page, 'rust', await fixture('rust'));

  // java and macos each have their own defined template.
  await generate(page, 'java');
  await expectOutput(page, 'java', await fixture('java'));
  await generate(page, 'macos');
  await expectOutput(page, 'macos', await fixture('macos'));

  expect(uploads).toEqual([]);
});

test('gitignore-generator landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/developer-tools/gitignore-generator/');
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for gitignore-generator stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/gitignore-generator/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.gg-section')).toHaveCount(0);
});
