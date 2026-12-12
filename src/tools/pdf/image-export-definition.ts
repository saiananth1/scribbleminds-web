import { pageImageRender, singlePdfLimits } from './limits';
import { pdfForm, unlockedNote } from './tool-definitions';

export const pageImageSize = `Pages render on white at up to ${pageImageRender.scale}× scale (about ${72 * pageImageRender.scale} dpi), with a ${pageImageRender.maxSide.toLocaleString('en')} px limit per side and ${pageImageRender.maxPixels / 1_000_000} megapixels per page.`;

export function pdfImageExport(format: 'jpg' | 'png') {
  const name = format.toUpperCase();
  return pdfForm(`pdf-to-${format}`, {
    title: `Convert PDF to ${name}`,
    description: `Save whole PDF pages as ${name} images. Choose individual pages or convert the whole document.`,
    action: `Convert to ${name}`,
    searchTerms: [`pdf to ${name}`, 'convert pdf to images', 'export pdf pages as pictures'],
    limitations: [
      singlePdfLimits, unlockedNote,
      'Export up to 30 pages and 80 MB per run.',
      pageImageSize,
      'Individual embedded images may have up to 24 megapixels.',
      ...(format === 'jpg' ? ['JPG uses lossy compression.'] : []),
    ],
    instructions: ['Choose a PDF.', 'Enter the pages to export. Leave the field blank to export all pages in a PDF with up to 30 pages.', `Convert the PDF and download the ${name} files.`],
    fields: { pages: { label: 'Pages to export', hint: 'Optional. Enter page numbers and ranges separated by commas, such as 1, 3–5.' } },
  }, [{ id: 'pages', kind: 'text', maxLength: 400 }], name);
}
