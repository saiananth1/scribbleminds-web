import { chromium } from 'playwright';
import { readFile, writeFile } from 'node:fs/promises';
import { PDFDocument, PDFName, StandardFonts, rgb } from 'pdf-lib';

const BASE = 'http://127.0.0.1:4361';
const OUT = '.scratch/pdf-audit/pdf-remove-metadata';

// --- fixture 1: every Info field populated ---
const infoDoc = await PDFDocument.create();
{
  const font = await infoDoc.embedFont(StandardFonts.Helvetica);
  const p1 = infoDoc.addPage([400, 300]);
  p1.drawText('All fields page one', { x: 40, y: 200, size: 14, font, color: rgb(0, 0, 0) });
  const p2 = infoDoc.addPage([400, 300]);
  p2.drawText('All fields page two', { x: 40, y: 200, size: 14, font, color: rgb(0, 0, 0) });
  infoDoc.setTitle('Quarterly Salary Review');
  infoDoc.setAuthor('Jane Doe');
  infoDoc.setSubject('Compensation');
  infoDoc.setKeywords(['confidential', 'hr']);
  infoDoc.setCreator('Acme Writer 1.0');
  infoDoc.setProducer('Acme Exporter 2.0');
}
await writeFile(`${OUT}/fixture-all-fields.pdf`, await infoDoc.save());

// --- fixture 2: XMP metadata packet in the catalog (as modern editors emit) ---
const xmpDoc = await PDFDocument.create();
{
  const font = await xmpDoc.embedFont(StandardFonts.Helvetica);
  const page = xmpDoc.addPage([400, 300]);
  page.drawText('XMP metadata page', { x: 40, y: 200, size: 14, font, color: rgb(0, 0, 0) });
  xmpDoc.setTitle('Info Title');
  xmpDoc.setAuthor('Info Author');
  const xmp = `<?xpacket begin="\uFEFF" id="W5M0MpCehiHzreSzNTczkc9d"?>
<x:xmpmeta xmlns:x="adobe:ns:meta/">
 <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
  <rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:xmp="http://ns.adobe.com/xap/1.0/" xmlns:pdf="http://ns.adobe.com/pdf/1.3/">
   <dc:title><rdf:Alt><rdf:li xml:lang="x-default">XMP Secret Title</rdf:li></rdf:Alt></dc:title>
   <dc:creator><rdf:Seq><rdf:li>XMP Secret Author</rdf:li></rdf:Seq></dc:creator>
   <dc:subject><rdf:Bag><rdf:li>XMP Secret Subject</rdf:li></rdf:Bag></dc:subject>
   <pdf:Producer>XMP Secret Producer</pdf:Producer>
   <xmp:CreatorTool>XMP Secret Tool</xmp:CreatorTool>
   <xmp:CreateDate>2024-01-02T03:04:05Z</xmp:CreateDate>
  </rdf:Description>
 </rdf:RDF>
</x:xmpmeta>
<?xpacket end="w"?>`;
  const stream = xmpDoc.context.stream(xmp, { Type: 'Metadata', Subtype: 'XML' });
  const ref = xmpDoc.context.register(stream);
  xmpDoc.catalog.set(PDFName.of('Metadata'), ref);
}
await writeFile(`${OUT}/fixture-xmp.pdf`, await xmpDoc.save());

// --- run both through the UI ---
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const page = await ctx.newPage();
const logs = [];
page.on('console', (m) => { if (m.type() === 'error') logs.push(`console.error: ${m.text()}`); });
page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));
page.on('requestfailed', (r) => logs.push(`requestfailed: ${r.url()} ${r.failure()?.errorText}`));

for (const name of ['fixture-all-fields.pdf', 'fixture-xmp.pdf']) {
  logs.length = 0;
  await page.goto(`${BASE}/app/pdf-remove-metadata/`);
  await page.locator('input[type=file]').first().setInputFiles(`${OUT}/${name}`);
  await page.waitForTimeout(700);
  await page.locator('[data-wb-run]:visible').first().click();
  await page.waitForSelector('a[download]', { timeout: 20000 });
  const metaText = await page.locator('[data-wb-meta]').first().innerText();
  const [d] = await Promise.all([page.waitForEvent('download'), page.locator('a[download]').first().click()]);
  const bytes = await readFile(await d.path());
  await writeFile(`${OUT}/download-${name}`, bytes);
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
  const raw = Buffer.from(bytes).toString('latin1');
  console.log(JSON.stringify({
    name, file: d.suggestedFilename(), metaText, logs,
    meta: { title: doc.getTitle(), author: doc.getAuthor(), subject: doc.getSubject(), keywords: doc.getKeywords(), creator: doc.getCreator(), producer: doc.getProducer() },
    pages: doc.getPageCount(),
    rawHasXmp: /<x:xmpmeta/.test(raw),
    rawLeftovers: ['XMP Secret Title', 'XMP Secret Author', 'XMP Secret Subject', 'XMP Secret Producer', 'XMP Secret Tool', 'Info Title', 'Info Author', 'Quarterly Salary Review', 'Jane Doe', 'Acme Writer 1.0', 'Acme Exporter 2.0'].filter((s) => raw.includes(s)),
  }));
}
await browser.close();
