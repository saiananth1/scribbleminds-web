import { defineTool } from '../../types';
import { officeBrowserBytes } from '../../office/limits';

const accept = ['.odt', 'application/vnd.oasis.opendocument.text'] as const;

export default defineTool({
  slug: 'odt-to-pdf',
  category: 'pdf',
  workflow: 'browser',
  maxTotalBytes: officeBrowserBytes,
  inputs: [{ id: 'document', accept, minFiles: 1, maxFiles: 1, maxFileBytes: officeBrowserBytes }],
  copy: { en: {
    title: 'Convert ODT to PDF',
    description: 'Turn OpenDocument .odt files into fixed-layout PDFs right in your browser, with no upload.',
    searchTerms: ['odt to pdf', 'opendocument to pdf', 'libreoffice to pdf', 'convert odt'],
    processingNote: 'This tool processes files on your device.',
    limitations: [
      'Choose one .odt file up to 10 MB. Password-protected documents are rejected.',
      'First run downloads a conversion engine of about 243 MB and needs about 1.3 GB of free memory; later runs reuse it.',
      'Conversion runs locally in your browser. Your file is never uploaded.',
      'Chinese, Japanese, and Korean characters may not convert correctly because the built-in fonts do not cover them.',
    ],
    instructions: ['Choose or drop an ODT file.', 'Select Convert ODT to PDF.', 'Download the PDF.'],
    action: 'Convert ODT to PDF',
    download: 'Download PDF',
    success: 'Your PDF is ready to download.',
    files: { document: {
      label: 'ODT file',
      choose: 'Choose ODT',
      formats: '.odt · 1 file · 10 MB per file',
    } },
    processorMessages: {
      missing: 'Choose an ODT file to continue.',
      invalid: 'This file could not be converted. Choose a valid, unlocked .odt file.',
      encrypted: 'This document is password-protected. Remove the password before converting.',
      engine: 'The conversion engine failed to load. Check your connection and try again.',
    },
    marketing: {
      subtitle: 'Convert OpenDocument text files to print-ready PDFs directly in your browser — free, with no uploads or sign-up.',
      trustBullets: [
        '100% on-device conversion — your document never leaves your browser tab',
        'Keeps headings, tables, and lists in a fixed layout',
        'Free on Windows, Mac, Linux, iOS, and Android with no account',
      ],
      features: [
        {
          icon: 'file-text',
          title: 'Fixed-Layout PDFs From ODT',
          body: 'Turn LibreOffice and OpenOffice .odt documents into PDFs that look the same everywhere. Headings, paragraphs, and tables carry over into a stable, printable file.',
        },
        {
          icon: 'shield',
          title: 'Private by Design — Zero Uploads',
          body: 'The whole conversion runs inside your browser tab using a local document engine. Nothing is transmitted to an external server while your file becomes a PDF.',
        },
        {
          icon: 'zap',
          title: 'Searchable Text, Not Pictures',
          body: 'Words stay real, selectable PDF text — not flattened page images — so recipients can search, copy, and print crisp pages from the exported file.',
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
      howToHeading: 'How to Convert an ODT File to PDF for Free',
      howToSteps: [
        'Drag an .odt file (up to 10 MB) into the dropzone, or click Choose ODT to pick one.',
        'Select Convert ODT to PDF to run the conversion locally in your browser.',
        'Click Download PDF to save your fixed-layout document.',
      ],
      artworkVariant: 'convert-pdf',
      faqsHeading: 'ODT to PDF FAQs',
      faqs: [
        {
          question: 'Which files can I convert?',
          answer: 'You can convert one OpenDocument text file (.odt) up to 10 MB per run. Password-protected documents are rejected with a clear message.',
        },
        {
          question: 'Are my documents uploaded anywhere?',
          answer: 'No. The conversion engine downloads to your browser (about 243 MB on first run) and your file is converted inside your own tab with zero network uploads.',
        },
        {
          question: 'Will the PDF text be searchable?',
          answer: 'Yes. Converted words become real embedded PDF text, so readers can search, select, and copy passages.',
        },
        {
          question: 'Which languages are supported?',
          answer: 'Western European text converts reliably. Chinese, Japanese, and Korean characters may not convert correctly because the built-in fonts do not cover them.',
        },
        {
          question: 'Is this ODT to PDF converter free?',
          answer: 'Yes. Conversion is completely free for guests with no watermark, daily limit, or account. Sign-in is only needed if you create a private recipient-only link.',
        },
      ],
      relatedSlugs: ['word-to-pdf', 'pdf-converter', 'merge-pdf', 'compress-pdf'],
    },
  } },
});
