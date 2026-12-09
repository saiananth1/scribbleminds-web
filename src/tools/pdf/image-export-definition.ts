import { singlePdfLimits } from './limits';
import { pdfForm, unlockedNote } from './tool-definitions';

export function pdfImageExport(format: 'jpg' | 'png') {
  const name = format.toUpperCase();
  return pdfForm(`pdf-to-${format}`, {
    title: `Convert PDF to ${name}`,
    description: `Save whole PDF pages as ${name} images. Choose individual pages or convert the whole document.`,
    action: `Convert to ${name}`,
    searchTerms: [`pdf to ${name}`, 'convert pdf to images', 'export pdf pages as pictures'],
    limitations: [
      singlePdfLimits, unlockedNote,
      `Export up to 30 pages and 80 MB per run. Each ${name} uses a white background and is rendered up to 144 dpi, 2,400 pixels per side, and 3 megapixels.`,
      'Individual embedded images may have up to 24 megapixels.',
      ...(format === 'jpg' ? ['JPG uses lossy compression.'] : []),
    ],
    instructions: ['Choose a PDF.', 'Enter the pages to export, or leave the field blank to include every page.', `Convert the PDF and download the ${name} files.`],
    fields: { pages: { label: 'Pages to export', hint: 'Optional. Enter page numbers and ranges separated by commas, such as 1, 3–5.' } },
  }, [{ id: 'pages', kind: 'text', maxLength: 400 }], name);
}
