import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

async function choose(page: Page, label: string, name: string, content: string | Buffer) {
  const picker = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: label, exact: true }).click();
  await (await picker).setFiles({ name, mimeType: 'application/octet-stream', buffer: Buffer.from(content) });
}

async function readDownload(page: Page, filename: string) {
  const downloading = page.waitForEvent('download');
  await page.getByRole('link', { name: `Download PDF ${filename}`, exact: true }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toBe(filename);
  const task = getDocument({ data: new Uint8Array(await readFile((await download.path())!)), useSystemFonts: true });
  try {
    const pdf = await task.promise;
    const pages = [];
    for (let index = 1; index <= pdf.numPages; index += 1) {
      const content = await (await pdf.getPage(index)).getTextContent();
      pages.push(content.items.flatMap((item) => 'str' in item && item.str.trim() ? [item.str] : []).join(' '));
    }
    return pages;
  } finally {
    await task.destroy();
  }
}

test('a guest downloads a paginated, searchable TXT conversion without uploading it', async ({ page }) => {
  const traffic: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.url().includes('/api/')) traffic.push(request.url());
  });
  const response = await page.goto('/pdf-tools/txt-to-pdf/');
  expect(response?.status()).toBe(200);
  const notes = ['Café meeting notes', ...Array.from({ length: 65 }, (_, index) => `Note ${index + 1}`), 'Last line'];
  await choose(page, 'Choose TXT', 'minutes.txt', '\uFEFF' + notes.join('\r\n'));
  await expect(page.locator('[data-generic-workspace]')).toBeVisible();
  await expect(page.locator('[data-generic-workspace]')).not.toContainText('This tool processes files on your device.');
  await page.getByRole('button', { name: 'Convert TXT to PDF' }).click();
  const pages = await readDownload(page, 'minutes.pdf');
  expect(pages).toHaveLength(2);
  expect(pages[0]).toContain('Café meeting notes Note 1');
  expect(pages[1]).toContain('Note 65 Last line');
  expect(traffic).toEqual([]);
});

test('a guest converts CSV rows into a PDF table without uploading it', async ({ page }) => {
  await page.goto('/pdf-tools/csv-to-pdf/');
  await choose(page, 'Choose CSV', 'contacts.csv', 'name,city\n"Reyes, Amelia",Lisbon\nJonas,Oslo\n');
  await page.getByRole('button', { name: 'Convert CSV to PDF' }).click();
  const pages = await readDownload(page, 'contacts.pdf');
  expect(pages.join(' ')).toContain('Reyes, Amelia');
  expect(pages.join(' ')).toContain('Oslo');
});

test('a guest converts saved HTML text into a searchable PDF without uploading it', async ({ page }) => {
  await page.goto('/pdf-tools/html-to-pdf/');
  await choose(page, 'Choose HTML', 'page.html',
    '<!doctype html><html><head><title>Meeting Notes</title><style>p{color:red}</style></head><body><h1>Hello</h1><p>Café summary line.</p><script>window.x=1</script></body></html>');
  await page.getByRole('button', { name: 'Convert HTML to PDF' }).click();
  const pages = await readDownload(page, 'page.pdf');
  expect(pages.join(' ')).toContain('Meeting Notes');
  expect(pages.join(' ')).toContain('Café summary line');
});
