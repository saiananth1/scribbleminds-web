import { defineTool } from '../../types';
import { officeBrowserBytes } from '../../office/limits';

const accept = [
  '.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
] as const;

export default defineTool({
  slug: 'excel-to-pdf',
  category: 'pdf',
  workflow: 'browser',
  maxTotalBytes: officeBrowserBytes,
  inputs: [{ id: 'document', accept, minFiles: 1, maxFiles: 1, maxFileBytes: officeBrowserBytes }],
  copy: { en: {
    title: 'Convert Excel to PDF',
    description: 'Turn .xlsx spreadsheets into fixed-layout PDFs right in your browser, with no upload.',
    searchTerms: ['excel to pdf', 'xlsx to pdf', 'spreadsheet to pdf', 'convert excel'],
    processingNote: 'This tool processes files on your device.',
    limitations: [
      'Choose one .xlsx file up to 10 MB. Password-protected workbooks are rejected.',
      'First run downloads a conversion engine of about 243 MB and needs about 1.3 GB of free memory; later runs reuse it.',
      'Conversion runs locally in your browser. Your file is never uploaded.',
      'Chinese, Japanese, and Korean characters may not convert correctly because the built-in fonts do not cover them.',
      'Defined print areas are honored; content outside a print area is not included. Complex charts may render differently than in Excel.',
    ],
    instructions: ['Choose or drop an Excel file.', 'Select Convert Excel to PDF.', 'Download the PDF.'],
    action: 'Convert Excel to PDF',
    download: 'Download PDF',
    success: 'Your PDF is ready to download.',
    files: { document: {
      label: 'Excel file',
      choose: 'Choose Excel',
      formats: '.xlsx · 1 file · 10 MB per file',
    } },
    processorMessages: {
      missing: 'Choose an Excel file to continue.',
      invalid: 'This file could not be converted. Choose a valid, unlocked .xlsx file.',
      encrypted: 'This workbook is password-protected. Remove the password in Excel before converting.',
      engine: 'The conversion engine failed to load. Check your connection and try again.',
    },
    marketing: {
      subtitle: 'Convert Excel spreadsheets to print-ready PDFs directly in your browser — free, with no uploads, watermarks, or sign-up.',
      trustBullets: [
        '100% on-device conversion — your spreadsheet never leaves your browser tab',
        'Keeps cell values, formulas results, tables, and print areas in a fixed layout',
        'Free on Windows, Mac, Linux, iOS, and Android with no account',
      ],
      features: [
        {
          icon: 'file-text',
          title: 'Fixed-Layout PDFs From Excel',
          body: 'Turn .xlsx budgets, ledgers, and reports into PDFs that look the same on every device. Cell values, computed formula results, and sheet order carry over into a stable, printable file.',
        },
        {
          icon: 'shield',
          title: 'Private by Design — Zero Uploads',
          body: 'The whole conversion runs inside your browser tab using a local document engine. Nothing is transmitted to an external server while your spreadsheet becomes a PDF.',
        },
        {
          icon: 'zap',
          title: 'Searchable Text, Not Pictures',
          body: 'Cell contents stay real, selectable PDF text — not flattened page images — so recipients can search, copy, and print crisp pages from the exported file.',
        },
        {
          icon: 'devices',
          title: 'Works Across Desktop & Mobile Browsers',
          body: 'Open the converter in Chrome, Safari, Firefox, or Edge on any laptop, tablet, or phone. The first run fetches the engine (about 243 MB); later conversions start immediately.',
        },
        {
          icon: 'layers',
          title: 'Finish the Job With Sibling Tools',
          body: 'Need a smaller file for a portal, or a combined document? Continue directly to the companion PDF tools.',
          links: [
            { label: 'Compress PDF', href: '/pdf-tools/compress-pdf/' },
            { label: 'Merge PDFs', href: '/pdf-tools/merge-pdf/' },
            { label: 'PDF Converter', href: '/pdf-tools/pdf-converter/' },
          ],
        },
        {
          icon: 'share',
          title: 'Download Instantly or Share Privately',
          body: 'Save the finished PDF straight to your device, or click Share privately afterward to generate an expiring link locked to a single verified email address.',
          links: [{ label: 'Shared files', href: '/shared-files/' }],
        },
      ],
      howToHeading: 'How to Convert an Excel File to PDF for Free',
      howToSteps: [
        'Drag an .xlsx file (up to 10 MB) into the dropzone, or click Choose Excel to pick one.',
        'Select Convert Excel to PDF to run the conversion locally in your browser.',
        'Click Download PDF to save your fixed-layout document.',
      ],
      artworkVariant: 'convert-pdf',
      faqsHeading: 'Excel to PDF FAQs',
      faqs: [
        {
          question: 'Which Excel formats can I convert?',
          answer: 'You can convert one modern Excel workbook (.xlsx) up to 10 MB per run. Password-protected workbooks are rejected with a clear message.',
        },
        {
          question: 'Are my spreadsheets uploaded anywhere?',
          answer: 'No. The conversion engine downloads to your browser (about 243 MB on first run) and your file is converted inside your own tab with zero network uploads.',
        },
        {
          question: 'Are formula results preserved?',
          answer: 'Yes. Computed cell values are evaluated during conversion, so the PDF shows the same numbers Excel displays.',
        },
        {
          question: 'What happens to print areas?',
          answer: 'Defined print areas are honored: each sheet exports its print area, and sheets without one export their used range. Content outside a print area is not included.',
        },
        {
          question: 'Will charts look identical?',
          answer: 'Most cell content, tables, and sheet order carry over. Complex charts may render differently than in Excel — check the PDF before submitting it.',
        },
        {
          question: 'Is this Excel to PDF converter free?',
          answer: 'Yes. Conversion is completely free for guests with no watermark, daily limit, or account. Sign-in is only needed if you create a private recipient-only link.',
        },
      ],
      relatedSlugs: ['powerpoint-to-pdf', 'ods-to-pdf', 'pdf-converter', 'merge-pdf'],
    },
  } },
});
