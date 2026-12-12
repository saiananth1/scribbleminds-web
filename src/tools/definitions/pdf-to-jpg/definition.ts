import type { ToolMarketingContent } from '../../types';
import { pageImageSize, pdfImageExport } from '../../pdf/image-export-definition';

const base = pdfImageExport('jpg');

export default {
  ...base,
  copy: {
    en: {
      ...base.copy.en,
      seo: {
        title: 'PDF to JPG Converter — Save Whole Pages',
        description: 'Convert selected PDF pages to white-backed JPGs in your browser. Export up to 30 pages per run and save them individually or as a ZIP.',
        heading: 'Convert PDF to JPG',
      },
      marketing: {
        subtitle: 'Save a page for an email, slide, or upload form. Each JPG shows the page’s text, layout, and graphics together on white.',
        trustBullets: [
          'Export up to 30 pages per run',
          'Download each JPG or bundle the results in a ZIP',
          'Render and download on your device',
        ],
        comparison: {
          title: 'Choose between a page image and an embedded photo',
          columns: ['Your goal', 'Use', 'Result'],
          rows: [
            ['Save a page with its text and layout', 'PDF to JPG', 'One rendered JPG per page. The text becomes pixels.'],
            ['Save a photo stored inside the PDF', 'Extract Images from PDF', 'Supported embedded JPEGs at their stored size.'],
            ['Keep text and diagrams perfectly sharp', 'PDF to PNG', 'One lossless PNG per page on white. Larger files, no JPEG artifacts.'],
          ],
        },
        example: {
          title: 'Export two slides from a deck',
          input: 'slides.pdf · 12 pages\nPages to export: 2, 5',
          output: 'slides-page-2.jpg\nslides-page-5.jpg\nZIP: slides-pages.zip',
          note: 'The filenames preserve the original page numbers, so you can match each image to its slide. A single-page export shows only that page’s Download JPG button; the Download all (.zip) bundle appears from two pages upward.',
        },
        features: [
          {
            icon: 'image',
            title: 'Check that the output is large enough',
            body: pageImageSize + ' A standard 595 × 842 pt page becomes 1,190 × 1,684 px, and a US Letter page (612 × 792 pt) becomes 1,224 × 1,584 px. Open a JPG before sending it to check small text.',
          },
        ],
        howToHeading: 'Save selected pages as images',
        howToSteps: [
          'Choose an unlocked PDF up to 20 MB and 100 pages.',
          'Enter page numbers or ranges, such as 1, 3–5. You can leave the field blank for a PDF of up to 30 pages. Repeated pages are exported once, in the order you enter them.',
          'Select Convert to JPG, then download an individual image or all the results as a ZIP.',
        ],
        faqsHeading: 'PDF to JPG',
        faqs: [
          {
            question: 'How do I export a PDF with more than 30 pages?',
            answer: 'Enter a range such as 1–30, then export a new range such as 31–60. Each run can save up to 30 pages and 80 MB of images.',
          },
          {
            question: 'Can I select and copy text from the resulting JPG?',
            answer: 'The JPG contains pixels. Keep the source PDF for searching and copying text if it has a text layer.',
          },
          {
            question: 'Can I adjust JPG quality or keep a transparent background?',
            answer: 'The converter uses a fixed JPEG quality setting of 92 and a white background. PDF to PNG saves the same white-backed rendering with lossless encoding.',
          },
          {
            question: 'Why did the image extractor skip a scan?',
            answer: 'Extract Images from PDF accepts supported embedded JPEGs. If a scan uses another encoding, PDF to JPG can render the visible page as a new image.',
          },
          {
            question: 'When does a file leave my device?',
            answer: 'Conversion and downloads stay on your device. Creating a private share uploads the selected JPG for the verified recipient you specify.',
          },
        ],
      } satisfies ToolMarketingContent,
    },
  },
} satisfies typeof base;
