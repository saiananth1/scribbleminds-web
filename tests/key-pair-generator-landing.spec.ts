import { expectPublicGuide } from './public-guide';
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
const META = 'ECDSA P-256 key pair generated in this tab.';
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

test('key-pair-generator landing presents the guide without downloads or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/developer-tools\/key-pair-generator\/$/);
  await expect(page.getByRole('heading', { name: 'Key Pair Generator', level: 1 })).toBeVisible();

  for (const id of ['generate-a-pair', 'output-anatomy', 'limits']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Steps quote the real controls and the verbatim meta line.
  const steps = page.locator('.kpg-steps');
  await expect(steps).toContainText('Open tool');
  await expect(steps).toContainText('Key Pair Generator');
  await expect(steps).toContainText(META);

  // The guide names the code-verified anatomy and flags the missing formats.
  const anatomy = page.locator('section[aria-labelledby="output-anatomy"]');
  for (const label of ['Public (JWK)', 'Private (JWK) — keep secret:', '-----BEGIN PUBLIC KEY-----', '-----END PUBLIC KEY-----']) {
    await expect(anatomy).toContainText(label);
  }
  await expect(anatomy).toContainText('no PEM private-key block');
  await expect(anatomy).toContainText('never commit a generated private key');
  await expect(page.locator('section[aria-labelledby="limits"]')).toContainText('no private PEM');

  // No example download anywhere in the guide.
  await expect(page.locator('.tool-marketing-stack a[href^="/examples/"], .tool-marketing-stack [download]')).toHaveCount(0);
  await expect(page.locator('.tool-guide-content')).not.toContainText(
    /runs in your browser|no sign-?up required|original stays intact|no uploads? required|zero uploads|100% local/i,
  );

  // Technical detail stays in a closed disclosure.
  const details = page.locator('.kpg-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);

  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const appNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'WebApplication');
  expect(appNode).toMatchObject({ name: 'Key Pair Generator', isAccessibleForFree: true });

  expect(uploads).toEqual([]);
});

test('key-pair-generator live replay: one run emits ECDSA P-256 JWK public/private and PEM SPKI public only, and a second run differs', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.goto(ROUTE);

  // No fields exist, so the landing-stage submit opens the workspace and runs.
  await page.locator('[data-wb-run]').click();

  await expect.poll(async () => page.locator('[data-wb-meta]').textContent(), { timeout: 10000 }).toBe(META);
  await expect.poll(async () => {
    const text = await outputText(page);
    return text.includes('-----BEGIN PUBLIC KEY-----') && text.includes('"kty":"EC"');
  }, { timeout: 10000 }).toBe(true);

  const firstText = await outputText(page);
  const lines = firstText.split('\n');
  expect(lines[0]).toBe('ECDSA P-256 key pair (sign/verify)');

  // JWK markers: EC / P-256, 32-byte x/y, private adds a 32-byte d, public has none.
  const pub = jwkAfter(firstText, 'Public (JWK):');
  expect(pub).toMatchObject({ kty: 'EC', crv: 'P-256' });
  expect(b64urlBytes(pub.x)).toBe(32);
  expect(b64urlBytes(pub.y)).toBe(32);
  expect(pub).not.toHaveProperty('d');

  const priv = jwkAfter(firstText, 'Private (JWK) — keep secret:');
  expect(priv).toMatchObject({ kty: 'EC', crv: 'P-256' });
  expect(priv.x).toBe(pub.x);
  expect(priv.y).toBe(pub.y);
  expect(b64urlBytes(priv.d)).toBe(32);

  // PEM headers and shape: 64-char wrap (64 + 60), 91-byte SPKI DER with the
  // fixed EC P-256 prefix. No OpenSSH, RSA, Ed25519 or private PEM anywhere.
  const beginAt = lines.indexOf('-----BEGIN PUBLIC KEY-----');
  const endAt = lines.indexOf('-----END PUBLIC KEY-----');
  expect(beginAt).toBeGreaterThanOrEqual(0);
  expect(endAt).toBe(beginAt + 3);
  const body = lines.slice(beginAt + 1, endAt);
  expect(body.map((line) => line.length)).toEqual([64, 60]);
  const der = Buffer.from(body.join(''), 'base64');
  expect(der.length).toBe(91);
  expect(der.toString('hex').startsWith(SPKI_PREFIX_HEX)).toBe(true);
  for (const absent of ['Ed25519', 'RSA', 'ssh-ed25519', 'BEGIN PRIVATE KEY', 'BEGIN OPENSSH PRIVATE KEY']) {
    expect(firstText).not.toContain(absent);
  }

  // Text-only output: Copy output is offered, no download link is rendered.
  await expect(page.locator('[data-wb-actions]')).toContainText('Copy output');
  await expect(page.locator('[data-wb-actions] a')).toHaveCount(0);
  await expect(page.locator('[data-wb-error]')).toBeHidden();

  // Regenerating draws a fresh pair: the whole block changes, meta stays verbatim.
  await page.locator('[data-wb-run]').click();
  await expect.poll(async () => (await outputText(page)) !== firstText, { timeout: 10000 }).toBe(true);
  await expect(page.locator('[data-wb-meta]')).toHaveText(META);
  const secondText = await outputText(page);
  expect(secondText).toContain('-----BEGIN PUBLIC KEY-----');
  expect(jwkAfter(secondText, 'Private (JWK) — keep secret:').d).not.toBe(priv.d);
});

test('key-pair-generator landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for key-pair-generator stays noindex, carries no landing guide, and generates on load', async ({ page }) => {
  await page.goto('/app/key-pair-generator/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.kpg-section')).toHaveCount(0);
  // Direct /app/ pages start in the workspace stage, where the workbench
  // auto-runs this field-less tool shortly after load
  // (workbench-client.ts: stage workspace + no textarea schedules a run).
  await expect.poll(async () => page.locator('[data-wb-meta]').textContent(), { timeout: 10000 }).toBe(META);
  await expect.poll(async () => (await outputText(page)).includes('-----BEGIN PUBLIC KEY-----'), { timeout: 10000 }).toBe(true);
});
