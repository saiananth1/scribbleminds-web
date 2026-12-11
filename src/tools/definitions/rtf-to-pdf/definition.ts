import { defineTool } from '../../types';
import { officeBrowserBytes } from '../../office/limits';

const accept = ['.rtf', 'text/rtf', 'application/rtf'] as const;

export default defineTool({
  slug: 'rtf-to-pdf',
  category: 'pdf',
  workflow: 'browser',
  maxTotalBytes: officeBrowserBytes,
  inputs: [{ id: 'document', accept, minFiles: 1, maxFiles: 1, maxFileBytes: officeBrowserBytes }],
  copy: { en: {
    title: 'Convert RTF to PDF',
    description: 'Turn .rtf rich text files into fixed-layout PDFs right in your browser, with no upload.',
    searchTerms: ['rtf to pdf', 'rich text to pdf', 'convert rtf'],
    processingNote: 'This tool processes files on your device.',
    limitations: [
      'Choose one .rtf file up to 10 MB. Password-protected documents are rejected.',
      'First run downloads a conversion engine of about 243 MB and needs about 1.3 GB of free memory; later runs reuse it.',
      'Conversion runs locally in your browser. Your file is never uploaded.',
      'Chinese, Japanese, and Korean characters may not convert correctly because the built-in fonts do not cover them.',
      'Complex tables and embedded objects may render differently than in Word. Apple Pages and HWP files are not supported.',
    ],
    instructions: ['Choose or drop an RTF file.', 'Select Convert RTF to PDF.', 'Download the PDF.'],
    action: 'Convert RTF to PDF',
    download: 'Download PDF',
    success: 'Your PDF is ready to download.',
    files: { document: {
      label: 'RTF file',
      choose: 'Choose RTF',
      formats: '.rtf · 1 file · 10 MB per file',
    } },
    processorMessages: {
      missing: 'Choose an RTF file to continue.',
      invalid: 'This file could not be converted. Choose a valid, unlocked .rtf file.',
      encrypted: 'This document is password-protected. Remove the password before converting.',
      engine: 'The conversion engine failed to load. Check your connection and try again.',
    },
    marketing: {
      subtitle: 'Convert rich text .rtf documents to print-ready PDFs directly in your browser — free, with no uploads, watermarks, or sign-up.',
      trustBullets: [
        '100% on-device conversion — your document never leaves your browser tab',
        'Keeps headings, paragraphs, tables, and page breaks in a fixed layout',
        'Free on Windows, Mac, Linux, iOS, and Android with no account',
      ],
      features: [
        {
          icon: 'file-text',
          title: 'Fixed-Layout PDFs From RTF',
          body: 'Turn .rtf letters, notes, and resumes into PDFs that look the same on every device. Headings, paragraphs, tables, and page breaks carry over into a stable, printable file.',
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
      howToHeading: 'How to Convert an RTF File to PDF for Free',
      howToSteps: [
        'Drag an .rtf file (up to 10 MB) into the dropzone, or click Choose RTF to pick one.',
        'Select Convert RTF to PDF to run the conversion locally in your browser.',
        'Click Download PDF to save your fixed-layout document.',
      ],
      artworkVariant: 'convert-pdf',
      faqsHeading: 'RTF to PDF FAQs',
      faqs: [
        {
          question: 'Which RTF files can I convert?',
          answer: 'You can convert one .rtf file up to 10 MB per run. Password-protected documents are rejected with a clear message.',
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
          question: 'Which characters and languages are supported?',
          answer: 'Western European text converts reliably. Chinese, Japanese, and Korean characters may not convert correctly because the built-in fonts do not cover them.',
        },
        {
          question: 'Will tables look identical?',
          answer: 'Most headings, paragraphs, and simple tables carry over. Complex tables and embedded objects may render differently than in Word — check the PDF before submitting it.',
        },
        {
          question: 'Can I convert EPUB, Apple Pages, or HWP files?',
          answer: 'Not yet. EPUB files fail to load in the verified on-device engine, and Pages and HWP have no recognized import — this tool converts RTF only.',
        },
        {
          question: 'Is this RTF to PDF converter free?',
          answer: 'Yes. Conversion is completely free for guests with no watermark, daily limit, or account. Sign-in is only needed if you create a private recipient-only link.',
        },
      ],
      relatedSlugs: ['word-to-pdf', 'odt-to-pdf', 'pdf-converter', 'merge-pdf'],
    },
  } },
});
