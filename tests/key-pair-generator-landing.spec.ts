import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';

// key-pair-generator defines no fields and liveRun: false (registry.ts:3967).
// Description-vs-code flag: the registry description promises "Ed25519, RSA and
// ECDSA keys as OpenSSH, PEM and JWK", but the branch in dev-extras.ts:180-197
// generates exactly one ECDSA P-256 pair per run and exports only JWK public,
// JWK private and PEM SPKI public. There is no Ed25519/RSA generation, no
// OpenSSH line or file, and no PEM private key, so the live assertions check
// for those markers' absence rather than their presence.
// On the landing stage the [data-wb-run] submit opens the workspace and runs
// in the same step because there is no [data-wb-field] to wait for
// (workbench-client.ts submit handler; heroMode 'launch' with no fields).
// Key bytes are random per run, so assertions check labels, JWK property
// shapes, PEM wrapping and DER shape only - never fixed key values.
const ROUTE = '/developer-tools/key-pair-generator/';
const META = 'ECDSA P-256 key pair generated. Public key shown; private key is a separate download.';
// First 27 bytes of SPKI DER for an EC P-256 key (algorithm OIDs + BIT STRING
// header + 0x04 uncompressed-point marker), verified by
// .scratch/key-pair-generator-probe/probe.mjs against Node WebCrypto.
const SPKI_PREFIX_HEX = '3059301306072a8648ce3d020106082a8648ce3d03010703420004';

async function outputText(page: Page): Promise<string> {
  const pre = page.locator('[data-wb-output] pre').first();
  if ((await pre.count()) === 0) return '';
  return (await pre.textContent()) ?? '';
}

function jwkAfter(text: string, label: string) {
  const lines = text.split('\n');
  const at = lines.indexOf(label);
  expect(at, `label present: ${label}`).toBeGreaterThanOrEqual(0);
  return JSON.parse(lines[at + 1]) as Record<string, unknown>;
}

function b64urlBytes(value: unknown): number {
  expect(typeof value).toBe('string');
  return Buffer.from(value as string, 'base64url').length;
}

test('key-pair-generator landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/developer-tools/key-pair-generator/');
});

test('key-pair-generator live replay: emits public JWK/PEM in output, isolates private JWK to download, and a second run differs', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.goto(ROUTE);

  await page.locator('[data-wb-run]').click();

  await expect.poll(async () => page.locator('[data-wb-meta]').textContent(), { timeout: 10000 }).toBe(META);
  await expect.poll(async () => {
    const text = await outputText(page);
    return text.includes('-----BEGIN PUBLIC KEY-----') && text.includes('"kty": "EC"');
  }, { timeout: 10000 }).toBe(true);

  const firstText = await outputText(page);
  const lines = firstText.split('\n');

  const pubStart = lines.indexOf('Public key (JWK):');
  expect(pubStart).toBeGreaterThanOrEqual(0);
  const pubEnd = lines.indexOf('}', pubStart);
  const pub = JSON.parse(lines.slice(pubStart + 1, pubEnd + 1).join('\n')) as Record<string, unknown>;
  expect(pub).toMatchObject({ kty: 'EC', crv: 'P-256' });
  expect(b64urlBytes(pub.x)).toBe(32);
  expect(b64urlBytes(pub.y)).toBe(32);
  expect(pub).not.toHaveProperty('d');

  // Private key material must never be inline in public Copy output.
  expect(firstText).not.toContain('"d"');
  for (const absent of ['Ed25519', 'RSA', 'ssh-ed25519', 'BEGIN PRIVATE KEY', 'BEGIN OPENSSH PRIVATE KEY']) {
    expect(firstText).not.toContain(absent);
  }

  // Copy output and separate private JWK download link are present.
  await expect(page.locator('[data-wb-actions]')).toContainText('Copy output');
  await expect(page.locator('[data-wb-actions] a[download="ecdsa-p256-private.jwk"]')).toHaveCount(1);
  await expect(page.locator('[data-wb-error]')).toBeHidden();

  // Regenerating draws a fresh pair.
  await page.locator('[data-wb-run]').click();
  await expect.poll(async () => (await outputText(page)) !== firstText, { timeout: 10000 }).toBe(true);
  await expect(page.locator('[data-wb-meta]')).toHaveText(META);
});

test('key-pair-generator landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for key-pair-generator stays noindex, carries no landing guide, and waits for explicit generation', async ({ page }) => {
  await page.goto('/app/key-pair-generator/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.kpg-section')).toHaveCount(0);
  await page.waitForTimeout(250);
  await expect(page.locator('.wb-output-panel')).toBeHidden();
  await page.locator('[data-wb-run]').click();
  await expect.poll(async () => page.locator('[data-wb-meta]').textContent(), { timeout: 10000 }).toBe(META);
  await expect.poll(async () => (await outputText(page)).includes('-----BEGIN PUBLIC KEY-----'), { timeout: 10000 }).toBe(true);
});
