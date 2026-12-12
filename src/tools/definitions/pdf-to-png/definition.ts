import type { ToolMarketingContent } from '../../types';
import { pageImageSize, pdfImageExport } from '../../pdf/image-export-definition';

const base = pdfImageExport('png');

export default {
  ...base,
  copy: {
    en: {
      ...base.copy.en,
      seo: {
        title: 'PDF to PNG Converter — Lossless Page Images',
        description: 'Convert selected PDF pages to lossless PNG images in your browser. Pages render on white at up to 144 dpi—download individually or as a ZIP.',
        heading: 'Convert PDF to PNG',
      },
      marketing: {
        subtitle: 'Save a page as a sharp image for a report, slide, or design file. PNG keeps text and linework clean without JPEG blur—on a white background.',
        trustBullets: [
          'Lossless PNGs—text and diagrams stay sharp',
          'Export up to 30 pages per run, individually or as a ZIP',
          'Render and download on your device',
        ],
        comparison: {
          title: 'Choose the right image for the job',
          columns: ['Your goal', 'Use', 'Result'],
          rows: [
            ['Keep text, tables, and diagrams crisp', 'PDF to PNG', 'One lossless PNG per page on white. The text becomes pixels.'],
            ['Send a smaller, photo-style page image', 'PDF to JPG', 'One lossy JPG per page on white. Smaller files, softer edges.'],
            ['Keep a photo at its stored size', 'Extract Images from PDF', 'Supported embedded JPEGs, extracted without rendering the page.'],
          ],
        },
        example: {
          title: 'Export two plan sheets for a project file',
          input: 'house-plans.pdf · 9 pages\nPages to export: 4, 7',
          output: 'house-plans-page-4.png\nhouse-plans-page-7.png\nZIP: house-plans-pages.zip',
          note: 'Filenames keep the original sheet numbers, and each sheet renders on white, as printed—there is no transparent background to manage.',
        },
        features: [
          {
            icon: 'image',
            title: 'Check that the output is large enough',
            body: pageImageSize + ' A standard 595 × 842 pt page becomes 1,190 × 1,684 px. PNG stores those rendered pixels exactly, so open the file and zoom in before placing it in another document.',
          },
        ],
        howToHeading: 'Save selected pages as lossless images',
        howToSteps: [
          'Choose an unlocked PDF up to 20 MB and 100 pages.',
          'Enter page numbers or ranges, such as 1, 3–5. You can leave the field blank for a PDF of up to 30 pages.',
          'Select Convert to PNG, then download an individual image or all the results as a ZIP.',
        ],
        faqsHeading: 'PDF to PNG',
        faqs: [
          {
            question: 'Can the PNG keep a transparent background?',
            answer: 'No. This converter renders every page on opaque white, like printed paper, so the PNG has no transparent areas. Dark text stays readable anywhere, but a diagram or logo will arrive with a white box—plan to place it on white.',
          },
          {
            question: 'Why choose PNG instead of JPG for a page?',
            answer: 'PNG compression is lossless, so the rendered pixels are stored exactly and small text, table rules, and chart lines stay sharp. JPG uses lossy compression (fixed at quality 92 here) and usually makes smaller files, which suits photo-heavy pages.',
          },
          {
            question: 'How do I export a PDF with more than 30 pages?',
            answer: 'Export the pages in batches: enter a range such as 1–30, then a new range such as 31–60. Each run can save up to 30 pages and 80 MB of PNGs from a source PDF of up to 100 pages and 20 MB.',
          },
          {
            question: 'What size will the PNG be?',
            answer: pageImageSize + ' A 595 × 842 pt page exports at 1,190 × 1,684 px. A very large page is reduced to fit the 4,000 px side limit, so check the finished dimensions before printing or placing it at a large size.',
          },
          {
            question: 'Can I select and copy text from the PNG?',
            answer: 'No. The PNG is a picture of the page, so its text cannot be selected, searched, or copied. Keep the source PDF for its text layer, or use PDF OCR if you need searchable text from a scanned page.',
          },
          {
            question: 'Why is the PNG larger than a JPG of the same page?',
            answer: 'Lossless storage keeps every rendered pixel, including the fine grain in photos and scans, so PNG files are often larger. If the page is mainly a photograph, PDF to JPG will usually be the smaller file with little visible loss.',
          },
          {
            question: 'When does a file leave my device?',
            answer: 'Conversion and downloads stay on your device. Creating a private share uploads the selected PNG for the verified recipient you specify.',
          },
        ],
      } satisfies ToolMarketingContent,
    },
  },
} satisfies typeof base;
