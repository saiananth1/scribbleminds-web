import { execFile, spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { promisify } from 'node:util';
import { expect, test as base, type Page } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';

const startTime = '2028-01-31T12:00:00.000Z';

const test = base.extend<{ app: { origin: string; code: (email: string) => Promise<string>; data: string; clock: (iso: string) => Promise<void> } }>({
  app: async ({}, use) => {
    const data = await mkdtemp(join(tmpdir(), 'scribbleminds-sharing-'));
    const clockFile = join(data, 'clock');
    const outbox = join(data, 'outbox.jsonl');
    const clock = async (iso: string) => { await writeFile(clockFile, iso); };
    const listener = createServer().listen(0, '127.0.0.1');
    await once(listener, 'listening');
    const { port } = listener.address() as { port: number };
    await new Promise<void>((resolve) => listener.close(() => resolve()));
    const origin = `http://127.0.0.1:${port}`;
    await clock(startTime);
    const server = spawn(process.execPath, ['dist/server/entry.mjs'], {
      env: {
        ...process.env,
        HOST: '127.0.0.1', PORT: String(port), NODE_ENV: 'test',
        SHARING_ORIGIN: origin, SHARING_DATA_DIR: data,
        SHARING_SECRET: '0LDPVl4wzxL89o9-TqzPwu81jKhHI0fh_m2crGse8Xk',
        SHARING_TEST_OUTBOX: outbox, SHARING_TEST_CLOCK: clockFile,
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const exited = once(server, 'exit');
    let diagnostics = '';
    server.stdout.on('data', (chunk) => { diagnostics += chunk; });
    server.stderr.on('data', (chunk) => { diagnostics += chunk; });
    try {
      await expect.poll(async () => {
        if (server.exitCode !== null) throw new Error(diagnostics);
        return (await fetch(origin).catch(() => undefined))?.status;
      }).toBe(200);
      await use({ origin, data, clock, code: async (email) => {
        const entries = (await readFile(outbox, 'utf8')).trim().split('\n').map((line) => JSON.parse(line) as { email: string; code: string });
        return entries.findLast((entry) => entry.email === email)!.code;
      } });
    } finally {
      server.kill();
      await exited;
      await rm(data, { recursive: true, force: true });
    }
  },
});

async function requestCode(page: Page, email: string) {
  await page.getByLabel('Email address').fill(email);
  await page.getByRole('button', { name: 'Send sign-in code' }).click();
  await expect(page.getByLabel('Sign-in code')).toBeVisible();
}

async function signIn(page: Page, app: { code: (email: string) => Promise<string> }, email: string) {
  await requestCode(page, email);
  await page.getByLabel('Sign-in code').fill(await app.code(email));
  await page.getByRole('button', { name: 'Verify and sign in' }).click();
}

test('email verification opens Shared files and consumes the code', async ({ page, app }) => {
  await page.goto(`${app.origin}/shared-files/`);
  await page.getByRole('main').getByRole('link', { name: 'Sign in' }).click();
  await requestCode(page, 'Sender@example.test');
  const code = await app.code('sender@example.test');
  const challenge = (await page.context().cookies()).find(({ name }) => name === 'scribbleminds_challenge')!;
  await page.getByLabel('Sign-in code').fill(code === '12345678' ? '00000000' : '12345678');
  await page.getByRole('button', { name: 'Verify and sign in' }).click();
  await expect(page.getByRole('alert')).toContainText('could not verify');
  await page.getByLabel('Sign-in code').fill(code);
  await page.getByRole('button', { name: 'Verify and sign in' }).click();
  await expect(page.getByRole('heading', { name: 'Shared files' })).toBeVisible();
  await expect(page.getByText('sender@example.test')).toBeVisible();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('main').getByRole('link', { name: 'Sign in' })).toBeVisible();
  const replay = await page.request.post(`${app.origin}/sign-in/`, {
    form: { intent: 'verify', code },
    headers: { Origin: app.origin, 'Sec-Fetch-Site': 'same-origin', Cookie: `${challenge.name}=${challenge.value}` },
  });
  expect(replay.status()).toBe(400);
  await page.goto(`${app.origin}/sign-in/`);
  await expect(page.getByLabel('Sign-in code')).toBeHidden();
  await requestCode(page, 'sender@example.test');
  const secondCode = await app.code('sender@example.test');
  for (let attempt = 0; attempt < 5; attempt++) {
    await page.getByLabel('Sign-in code').fill(secondCode === '12345678' ? '00000000' : '12345678');
    await page.getByRole('button', { name: 'Verify and sign in' }).click();
  }
  await expect(page.getByRole('alert')).toContainText('Request a new one');
});

const pngPath = 'tests/fixtures/red-and-transparent.png';
const filename = 'private-invitation.png';
const recipientEmail = 'recipient@example.test';

async function createShare(page: Page, recipient: string, preset = '24h', name = filename) {
  await page.getByLabel('File to share').setInputFiles({ name, mimeType: 'image/png', buffer: await readFile(pngPath) });
  await page.getByLabel('Recipient email').fill(recipient);
  await page.getByLabel('Link expires after').selectOption(preset);
  const previousPage = page.url();
  await page.getByRole('button', { name: 'Upload and create link' }).click();
  await expect.poll(() => page.url()).not.toBe(previousPage);
  await expect(page.getByLabel('Private link', { exact: true })).toBeVisible();
  return page.getByLabel('Private link', { exact: true }).inputValue();
}

test('only the intended verified recipient can see, preview or download until the sender revokes', async ({ page, browser, app }) => {
  await page.goto(`${app.origin}/sign-in/`);
  await signIn(page, app, 'sender@example.test');
  await expect(page.getByRole('heading', { name: 'Share a file' })).toBeVisible();
  const shareUrl = await createShare(page, recipientEmail.toUpperCase());
  const fileUrl = new URL('file/', shareUrl).href;
  await expect(page.getByText(recipientEmail, { exact: true })).toBeVisible();
  await expect(page.getByText('Active', { exact: true })).toBeVisible();
  expect(shareUrl.startsWith(`${app.origin}/shared/`)).toBe(true);
  expect(await (await page.request.get(fileUrl)).status()).toBe(404);
  expect(await (await page.request.get(`${app.origin}/sharing.sqlite`)).status()).toBe(404);

  const context = await browser.newContext();
  try {
    const recipient = await context.newPage();
    const guest = await recipient.goto(shareUrl);
    expect(guest?.status()).toBe(401);
    expect(guest?.headers()['x-robots-tag']).toContain('noindex');
    await expect(recipient.getByText(filename)).toBeHidden();
    expect((await recipient.request.get(fileUrl)).status()).toBe(404);
    await recipient.getByRole('main').getByRole('link', { name: 'Sign in' }).click();
    await requestCode(recipient, 'wrong@example.test');
    expect((await recipient.request.get(fileUrl)).status()).toBe(404);
    await recipient.getByLabel('Sign-in code').fill(await app.code('wrong@example.test'));
    await recipient.getByRole('button', { name: 'Verify and sign in' }).click();
    await expect(recipient.getByRole('heading', { name: 'File unavailable' })).toBeVisible();
    await expect(recipient.getByText(filename)).toBeHidden();
    expect((await recipient.request.get(fileUrl)).status()).toBe(404);
    await recipient.goto(`${app.origin}/shared-files/`);
    await expect(recipient.getByText(filename)).toBeHidden();
    await recipient.goto(`${app.origin}/sign-in/?next=${encodeURIComponent(new URL(shareUrl).pathname)}`);
    await signIn(recipient, app, recipientEmail);
    await expect(recipient.getByRole('heading', { name: filename })).toBeVisible();
    const preview = recipient.getByRole('img', { name: 'Preview of private-invitation.png' });
    await expect.poll(() => preview.evaluate((element: HTMLImageElement) => element.naturalWidth)).toBeGreaterThan(0);
    const [download] = await Promise.all([recipient.waitForEvent('download'), recipient.getByRole('link', { name: 'Download file' }).click()]);
    expect(download.suggestedFilename()).toBe(filename);
    expect(await readFile((await download.path())!)).toEqual(await readFile(pngPath));
    const bytes = await recipient.request.get(fileUrl);
    expect(bytes.headers()['cache-control']).toContain('no-store');
    expect(bytes.headers()['x-content-type-options']).toBe('nosniff');
    expect(bytes.headers()['content-security-policy']).toContain("default-src 'none'");
    const shareId = new URL(shareUrl).pathname.split('/')[2].split('.')[0];
    const revoke = `${app.origin}/api/sharing/revoke/`;
    expect((await recipient.request.post(revoke, { form: { id: shareId }, headers: { Origin: app.origin, 'Sec-Fetch-Site': 'same-origin' } })).status()).toBe(404);
    expect((await page.request.post(revoke, { form: { id: shareId }, headers: { Origin: 'https://unrelated.example' } })).status()).toBe(403);
    expect((await recipient.request.get(fileUrl)).status()).toBe(200);

    await page.getByText('Revoke access', { exact: true }).click();
    await page.getByRole('button', { name: 'Revoke this link' }).click();
    await expect(page.getByText('Revoked', { exact: true })).toBeVisible();
    expect((await recipient.request.get(fileUrl)).status()).toBe(404);
    await recipient.reload();
    await expect(recipient.getByRole('heading', { name: 'File unavailable' })).toBeVisible();
    await expect(recipient.getByText(filename)).toBeHidden();
  } finally {
    await context.close();
  }
});

test('expiry presets use exact UTC instants, including month-end, and cron removes expired bytes', async ({ page, browser, app }) => {
  await page.goto(`${app.origin}/sign-in/`);
  await signIn(page, app, 'sender@example.test');
  const expected = {
    '24h': '2028-02-01T12:00:00.000Z', '48h': '2028-02-02T12:00:00.000Z', '72h': '2028-02-03T12:00:00.000Z',
    '7d': '2028-02-07T12:00:00.000Z', '14d': '2028-02-14T12:00:00.000Z', '30d': '2028-03-01T12:00:00.000Z',
    '3m': '2028-04-30T12:00:00.000Z',
  };
  const links: string[] = [];
  for (const [preset, expires] of Object.entries(expected)) {
    links.push(await createShare(page, recipientEmail, preset, `${preset}.png`));
    await expect(page.getByRole('region', { name: 'Private link created' }).locator('time')).toHaveAttribute('datetime', expires);
  }
  const fileUrl = new URL('file/', links[0]).href;
  const context = await browser.newContext();
  try {
    const recipient = await context.newPage();
    await recipient.goto(`${app.origin}/sign-in/`);
    await signIn(recipient, app, recipientEmail);
    await expect(recipient.getByRole('heading', { name: 'Shared files' })).toBeVisible();
    await app.clock('2028-02-01T11:59:59.999Z');
    expect((await recipient.request.get(fileUrl)).status()).toBe(200);
    await app.clock('2028-02-01T12:00:00.000Z');
    expect((await recipient.request.get(fileUrl)).status()).toBe(404);
    expect((await recipient.request.head(fileUrl)).status()).toBe(404);
    expect((await recipient.request.get(new URL('file/', links[1]).href)).status()).toBe(200);
    await page.reload();
    await expect(page.getByRole('listitem').filter({ hasText: '24h.png' }).getByText('Expired', { exact: true })).toBeVisible();
  } finally {
    await context.close();
  }
  const db = new DatabaseSync(join(app.data, 'sharing.sqlite'), { readOnly: true });
  try {
    const count = () => db.prepare('SELECT COUNT(*) AS count FROM shared_objects').get()!.count;
    expect(count()).toBe(7);
    const cron = () => promisify(execFile)(process.execPath, [
      '--import=data:text/javascript,Date.now=()=>1833019200000', 'scripts/cleanup-sharing.mjs',
    ], { env: { ...process.env, SHARING_DATA_DIR: app.data } });
    expect((await cron()).stdout).toContain('Deleted 1 expired or revoked share objects.');
    expect(count()).toBe(6);
    expect((await cron()).stdout).toContain('Deleted 0 expired or revoked share objects.');
  } finally {
    db.close();
  }
  await app.clock('2028-11-30T06:00:00.000Z');
  await page.goto(`${app.origin}/sign-in/`);
  await signIn(page, app, 'sender@example.test');
  await createShare(page, recipientEmail, '3m', 'winter.png');
  await expect(page.getByRole('region', { name: 'Private link created' }).locator('time')).toHaveAttribute('datetime', '2029-02-28T06:00:00.000Z');
});

test('a browser tool result stays local through sign-in until the sender chooses to upload', async ({ page, app }) => {
  const uploads: string[] = [];
  page.on('request', (request) => { if (request.method() === 'POST') uploads.push(request.url()); });
  await page.goto(`${app.origin}/image-tools/png-to-jpg/`);
  const picker = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose PNG' }).click();
  await (await picker).setFiles(pngPath);
  await page.getByRole('button', { name: 'Convert PNG to JPG' }).click();
  await expect(page.getByRole('link', { name: 'Download JPG' })).toBeVisible();
  expect(uploads).toEqual([]);
  await page.getByRole('button', { name: 'Share privately red-and-transparent.jpg' }).click();
  const dialog = page.getByRole('dialog', { name: 'Share this result' });
  await expect(dialog.getByText(/We’ll upload and host this file/)).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Upload and create link' })).toBeHidden();
  const [signInPage] = await Promise.all([
    page.context().waitForEvent('page'), dialog.getByRole('link', { name: 'Sign in in a new tab' }).click(),
  ]);
  await signIn(signInPage, app, 'sender@example.test');
  await expect(signInPage.getByRole('heading', { name: 'Shared files' })).toBeVisible();
  await signInPage.close();
  await dialog.getByRole('button', { name: 'Check sign-in' }).click();
  await dialog.getByLabel('Recipient email').fill(recipientEmail);
  expect(uploads).toEqual([]);
  await dialog.getByRole('button', { name: 'Upload and create link' }).click();
  await expect(dialog.getByLabel('Private link', { exact: true })).toBeVisible();
  expect(uploads).toEqual([`${app.origin}/api/sharing/shares/`]);
  await dialog.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(page.getByRole('link', { name: 'Download JPG' })).toBeVisible();
  await page.goto(`${app.origin}/shared-files/`);
  await expect(page.getByRole('heading', { name: 'red-and-transparent.jpg' })).toBeVisible();
});

test('a signed PDF stays local until shared and the verified recipient downloads the signed bytes', async ({ page, browser, app }) => {
  await page.goto(`${app.origin}/sign-in/`);
  await signIn(page, app, 'sender@example.test');
  const uploads: string[] = [];
  page.on('request', (request) => { if (request.method() === 'POST') uploads.push(request.url()); });
  const source = await PDFDocument.create();
  source.addPage().drawText('A document to sign.');
  await page.goto(`${app.origin}/app/sign-pdf/`);
  const picking = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose PDF', exact: true }).click();
  await (await picking).setFiles({ name: 'agreement.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await source.save()) });
  await page.getByLabel('Full name', { exact: true }).fill('Amelia Reyes');
  await page.getByRole('button', { name: 'Sign PDF', exact: true }).click();
  const downloading = page.waitForEvent('download');
  await page.getByRole('link', { name: /Download PDF/ }).click();
  const localBytes = await readFile((await (await downloading).path())!);
  expect(uploads).toEqual([]);
  await page.getByRole('button', { name: 'Share privately', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Share this result' });
  await dialog.getByLabel('Recipient email').fill(recipientEmail);
  await dialog.getByRole('button', { name: 'Upload and create link' }).click();
  const shareLink = dialog.getByLabel('Private link', { exact: true });
  await expect(shareLink).toBeVisible();
  const link = await shareLink.inputValue();
  expect(uploads).toEqual([`${app.origin}/api/sharing/shares/`]);

  const recipient = await browser.newPage();
  try {
    expect((await recipient.goto(link))?.status()).toBe(401);
    await recipient.getByRole('main').getByRole('link', { name: 'Sign in' }).click();
    await signIn(recipient, app, recipientEmail);
    const received = recipient.waitForEvent('download');
    await recipient.getByRole('link', { name: 'Download file' }).click();
    expect(await readFile((await (await received).path())!)).toEqual(localBytes);
  } finally {
    await recipient.close();
  }
});

test('the server requires sign-in and rejects cross-origin, oversized, and mismatched uploads', async ({ page, app }) => {
  const action = `${app.origin}/api/sharing/shares/`;
  const headers = { Origin: app.origin, 'Sec-Fetch-Site': 'same-origin' };
  const png = { name: filename, mimeType: 'image/png', buffer: await readFile(pngPath) };
  const multipart = { recipient: recipientEmail, expiry: '24h', file: png };
  expect((await page.request.post(action, { headers, multipart })).status()).toBe(401);
  await page.goto(`${app.origin}/sign-in/`);
  await signIn(page, app, 'sender@example.test');
  await expect(page.getByRole('heading', { name: 'Shared files' })).toBeVisible();
  expect((await page.request.post(action, { headers: { Origin: 'https://elsewhere.test' }, multipart })).status()).toBe(403);
  expect((await page.request.post(action, { headers, multipart: {
    ...multipart, file: { ...png, buffer: Buffer.alloc(10 * 1024 * 1024 + 1) },
  } })).status()).toBe(413);
  expect((await page.request.post(action, { headers, multipart: { ...multipart, file: { ...png, name: 'image.html' } } })).status()).toBe(415);
  expect((await page.request.post(action, { headers, multipart: { ...multipart, recipient: `${recipientEmail},wrong@example.test` } })).status()).toBe(400);
  await page.reload();
  await expect(page.getByText('No shared files yet.')).toBeVisible();
});

test('a valid original PDF has an authorized inline preview and a separate download', async ({ page, browser, app }) => {
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 144 144] >>',
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = objects.map((object, index) => {
    const start = pdf.length;
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
    return `${String(start).padStart(10, '0')} 00000 n \n`;
  });
  const start = pdf.length;
  pdf += `xref\n0 4\n0000000000 65535 f \n${offsets.join('')}trailer\n<< /Size 4 /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`;
  await page.goto(`${app.origin}/sign-in/`);
  await signIn(page, app, 'sender@example.test');
  await page.getByLabel('File to share').setInputFiles({ name: 'Résumé.pdf', mimeType: 'application/pdf', buffer: Buffer.from(pdf) });
  await page.getByLabel('Recipient email').fill(recipientEmail);
  await page.getByRole('button', { name: 'Upload and create link' }).click();
  const share = page.getByLabel('Private link', { exact: true });
  await expect(share).toBeVisible();
  const link = await share.inputValue();
  const context = await browser.newContext();
  try {
    const recipient = await context.newPage();
    await recipient.goto(link);
    await recipient.getByRole('main').getByRole('link', { name: 'Sign in' }).click();
    await signIn(recipient, app, recipientEmail);
    await expect(recipient.locator('iframe[title="Preview of Résumé.pdf"]')).toBeVisible();
    const preview = await recipient.request.get(new URL('file/?preview=1', link).href);
    expect(preview.headers()['content-type']).toBe('application/pdf');
    expect(preview.headers()['content-disposition']).toMatch(/^inline;.*R%C3%A9sum%C3%A9\.pdf$/);
    expect(await preview.text()).toBe(pdf);
    const download = await recipient.request.get(new URL('file/', link).href);
    expect(download.headers()['content-disposition']).toMatch(/^attachment;/);
  } finally {
    await context.close();
  }
});
