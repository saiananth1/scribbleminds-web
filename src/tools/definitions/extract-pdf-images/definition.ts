import type { ToolMarketingContent } from '../../types';
import { singlePdfLimits } from '../../pdf/limits';
import { pdfForm, unlockedNote } from '../../pdf/tool-definitions';

const base = pdfForm('extract-pdf-images', {
  title: 'Extract Images from PDF',
  description: 'Extract supported embedded JPEG images from a PDF without re-encoding them.',
  searchTerms: ['extract pdf images', 'extract embedded images from pdf', 'download photos from pdf', 'pull jpg from pdf'],
  action: 'Extract JPEGs',
  limitations: [
    singlePdfLimits, unlockedNote,
    'Supports only 8-bit DeviceRGB or DeviceGray DCTDecode JPEG resources on pages and nested forms. Inline images, masks, Decode or DecodeParms entries, CMYK, and other encodings are skipped.',
    'Each distinct image resource is exported once. Up to 30 JPEGs and 80 MB can be exported per run.',
  ],
  instructions: ['Choose the PDF that contains the images.', 'Select Extract JPEGs.', 'Download the extracted images. Use PDF to JPG or PDF to PNG for whole-page exports.'],
}, [], 'JPG');

export default {
  ...base,
  copy: {
    en: {
      ...base.copy.en,
      seo: {
        title: 'Extract Images from PDF — Original Embedded JPEGs',
        description: 'Extract supported RGB and grayscale JPEGs from a PDF without re-encoding them. Download the stored images on your device.',
        heading: 'Extract Images from PDF',
      },
      marketing: {
        subtitle: 'Save a photo stored inside a PDF at its original resolution. The download contains the JPEG as stored in the PDF.',
        trustBullets: [
          'Copies supported embedded JPEG bytes without re-encoding',
          'Saves one copy of each shared image resource',
          'Runs locally on an unlocked PDF up to 20 MB and 100 pages',
        ],
        comparison: {
          title: 'Choose what to save from the PDF',
          columns: ['What you need', 'Use', 'Result'],
          rows: [
            ['The original stored JPEG', 'Extract Images from PDF', 'A supported 8-bit RGB or grayscale JPEG at its stored size.'],
            ['A picture of the page and its captions', 'PDF to JPG or PDF to PNG', 'A rendered image of the whole page, including text, charts, and visible graphics.'],
          ],
        },
        example: {
          title: 'One shared JPEG logo on two pages downloads once',
          input: 'report.pdf · 2 pages\nSame JPEG drawn on pages 1 and 2\nOne PNG-style graphic on each page',
          output: 'report-image-1.jpg · 1 file\nOriginal JPEG bytes, exported once',
          note: 'The PNG-style graphic is stored with FlateDecode, so this tool skips it. Render the pages with PDF to PNG if you need that graphic as part of the page.',
        },
        features: [
          {
            icon: 'layers',
            title: 'Look for missing images in the result',
            body: 'This tool copies JPEG images stored with the DCTDecode filter. It skips PNG-style images stored with FlateDecode, CMYK JPEGs, and images with masks. If a picture you need is missing, render its page with PDF to JPG or PDF to PNG.',
          },
        ],
        howToHeading: 'Extract the embedded JPEGs',
        howToSteps: [
          'Choose an unlocked PDF up to 20 MB and 100 pages.',
          'Select Extract JPEGs to scan page and nested-form resources locally.',
          'Download the extracted JPGs. Check the result for the images you need.',
        ],
        artworkVariant: 'convert-pdf',
        faqsHeading: 'Extract Images from PDF',
        faqs: [
          {
            question: 'Will the extracted JPG keep its original quality and size?',
            answer: 'For supported images, the JPG download uses the same bytes and pixel dimensions as the JPEG stored in the PDF.',
          },
          {
            question: 'Why was a graphic I can see skipped, or why did I get no downloads?',
            answer: 'Some PDFs store images as PNG-style bitmaps, fax scans, or vector drawings. If there are no supported JPEGs, use PDF to JPG or PDF to PNG to save the visible page.',
          },
          {
            question: 'Why did a logo on several pages download only once?',
            answer: 'Pages can reference the same JPEG resource. The shared JPEG is saved once. JPEGs stored as separate resources can each produce a download.',
          },
          {
            question: 'What are the limits, and can I use a password-protected PDF?',
            answer: 'Use one unlocked PDF up to 20 MB and 100 pages. Each run can export up to 30 JPEGs and 80 MB. If there are more JPEGs, split the PDF into smaller page sets first.',
          },
          {
            question: 'Is my PDF uploaded when I extract images?',
            answer: 'Extraction and downloading run in your browser. Creating a private share uploads the selected JPG, up to 10 MB, for the verified recipient you specify.',
          },
        ],
        relatedSlugs: ['pdf-to-jpg', 'pdf-to-png', 'split-pdf', 'extract-pdf-pages', 'images-to-pdf'],
      } satisfies ToolMarketingContent,
    },
  },
} satisfies typeof base;
