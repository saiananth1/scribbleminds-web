import { defineTool } from '../../types';
import { officeBrowserBytes } from '../../office/limits';

const accept = [
  '.pptx', 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
] as const;

export default defineTool({
  slug: 'powerpoint-to-pdf',
  category: 'pdf',
  workflow: 'browser',
  maxTotalBytes: officeBrowserBytes,
  inputs: [{ id: 'document', accept, minFiles: 1, maxFiles: 1, maxFileBytes: officeBrowserBytes }],
  copy: { en: {
    title: 'Convert PowerPoint to PDF',
    description: 'Turn .pptx decks into fixed-layout PDFs right in your browser, with no upload.',
    searchTerms: ['powerpoint to pdf', 'pptx to pdf', 'slides to pdf', 'convert powerpoint'],
    processingNote: 'This tool processes files on your device.',
    limitations: [
      'Choose one .pptx file up to 10 MB. Password-protected decks are rejected.',
      'First run downloads a conversion engine of about 243 MB and needs about 1.3 GB of free memory; later runs reuse it.',
      'Conversion runs locally in your browser. Your file is never uploaded.',
      'Chinese, Japanese, and Korean characters may not convert correctly because the built-in fonts do not cover them.',
      'Speaker notes are not included in the PDF. Complex transitions, animations, and embedded media are not preserved.',
    ],
    instructions: ['Choose or drop a PowerPoint file.', 'Select Convert PowerPoint to PDF.', 'Download the PDF.'],
    action: 'Convert PowerPoint to PDF',
    download: 'Download PDF',
    success: 'Your PDF is ready to download.',
    files: { document: {
      label: 'PowerPoint file',
      choose: 'Choose PowerPoint',
      formats: '.pptx · 1 file · 10 MB per file',
    } },
    processorMessages: {
      missing: 'Choose a PowerPoint file to continue.',
      invalid: 'This file could not be converted. Choose a valid, unlocked .pptx file.',
      encrypted: 'This deck is password-protected. Remove the password in PowerPoint before converting.',
      engine: 'The conversion engine failed to load. Check your connection and try again.',
    },
    marketing: {
      subtitle: 'Convert PowerPoint decks to print-ready PDFs directly in your browser — free, with no uploads, watermarks, or sign-up.',
      trustBullets: [
        '100% on-device conversion — your slides never leave your browser tab',
        'Keeps titles, bullets, tables, and slide order in a fixed layout',
        'Free on Windows, Mac, Linux, iOS, and Android with no account',
      ],
      features: [
        {
          icon: 'file-text',
          title: 'Fixed-Layout PDFs From PowerPoint',
          body: 'Turn .pptx pitches, lessons, and reports into PDFs that look the same on every device. Titles, bullet text, tables, and slide order carry over into a stable, printable file.',
        },
        {
          icon: 'shield',
          title: 'Private by Design — Zero Uploads',
          body: 'The whole conversion runs inside your browser tab using a local document engine. Nothing is transmitted to an external server while your deck becomes a PDF.',
        },
        {
          icon: 'zap',
          title: 'Searchable Text, Not Pictures',
          body: 'Slide words stay real, selectable PDF text — not flattened page images — so recipients can search, copy, and print crisp pages from the exported file.',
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
      howToHeading: 'How to Convert a PowerPoint File to PDF for Free',
      howToSteps: [
        'Drag a .pptx file (up to 10 MB) into the dropzone, or click Choose PowerPoint to pick one.',
        'Select Convert PowerPoint to PDF to run the conversion locally in your browser.',
        'Click Download PDF to save your fixed-layout document.',
      ],
      artworkVariant: 'convert-pdf',
      faqsHeading: 'PowerPoint to PDF FAQs',
      faqs: [
        {
          question: 'Which PowerPoint formats can I convert?',
          answer: 'You can convert one modern PowerPoint deck (.pptx) up to 10 MB per run. Password-protected decks are rejected with a clear message.',
        },
        {
          question: 'Are my slides uploaded anywhere?',
          answer: 'No. The conversion engine downloads to your browser (about 243 MB on first run) and your file is converted inside your own tab with zero network uploads.',
        },
        {
          question: 'Are speaker notes included?',
          answer: 'No. The PDF contains one page per slide with its visible content; speaker notes are not exported.',
        },
        {
          question: 'What about animations and transitions?',
          answer: 'Animations, transitions, and embedded audio or video are presentation features and cannot appear in a fixed-layout PDF. Each slide exports its resting appearance.',
        },
        {
          question: 'Is this PowerPoint to PDF converter free?',
          answer: 'Yes. Conversion is completely free for guests with no watermark, daily limit, or account. Sign-in is only needed if you create a private recipient-only link.',
        },
      ],
      relatedSlugs: ['excel-to-pdf', 'odp-to-pdf', 'pdf-converter', 'merge-pdf'],
    },
  } },
});
