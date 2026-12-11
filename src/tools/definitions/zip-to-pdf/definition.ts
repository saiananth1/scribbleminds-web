import { defineTool } from '../../types';
import { officeBrowserBytes } from '../../office/limits';

const accept = ['.zip', 'application/zip', 'application/x-zip-compressed'] as const;

export default defineTool({
  slug: 'zip-to-pdf',
  category: 'pdf',
  workflow: 'browser',
  maxTotalBytes: officeBrowserBytes,
  inputs: [{ id: 'archive', accept, minFiles: 1, maxFiles: 1, maxFileBytes: officeBrowserBytes }],
  copy: { en: {
    title: 'Convert ZIP Files to PDF',
    description: 'Turn the supported documents inside a .zip archive into individual PDFs right in your browser, with no upload.',
    searchTerms: ['zip to pdf', 'convert zip to pdf', 'batch convert documents', 'multiple files to pdf'],
    processingNote: 'This tool processes files on your device.',
    limitations: [
      'Choose one .zip archive up to 10 MB holding up to 20 files: entries inflate to 10 MB each and 30 MB in total.',
      'Supported contents: .doc, .docx, .xlsx, .pptx, .odt, .ods, .odp, and .rtf. Other files are skipped and listed.',
      'EPUB, Apple Pages, HWP, encrypted archives, and nested ZIPs are not supported: the on-device engine has no verified import for them, so they are skipped with a message rather than a broken file.',
      'Password-protected documents inside the archive are skipped; remove the password and try again.',
      'First run downloads a conversion engine of about 243 MB and needs about 1.3 GB of free memory; later runs reuse it.',
      'Conversion runs locally in your browser. Your files are never uploaded.',
      'Chinese, Japanese, and Korean characters may not convert correctly because the built-in fonts do not cover them.',
    ],
    instructions: ['Choose or drop a ZIP archive.', 'Select Convert ZIP to PDFs.', 'Download each PDF, or all at once.'],
    action: 'Convert ZIP to PDFs',
    download: 'Download PDF',
    success: 'Your PDFs are ready to download.',
    files: { archive: {
      label: 'ZIP archive',
      choose: 'Choose ZIP',
      formats: '.zip · 1 file · 10 MB per file',
    } },
    processorMessages: {
      missing: 'Choose a ZIP archive to continue.',
      invalid: 'This file could not be read as a ZIP archive. Choose a valid, unencrypted .zip file.',
      unsupported: 'This ZIP contains none of the supported documents (.doc, .docx, .xlsx, .pptx, .odt, .ods, .odp, .rtf).',
      encrypted: 'This archive is password-protected. Remove the password and try again.',
      tooMany: 'This ZIP holds more than 20 files. Split it into smaller archives and convert each one.',
      tooLarge: 'These files exceed the size guard (10 MB per file, 30 MB total inflated). Convert fewer or smaller files at a time.',
      engine: 'The conversion engine failed to load. Check your connection and try again.',
    },
    marketing: {
      subtitle: 'Convert every supported document inside a .zip archive to print-ready PDFs directly in your browser — free, with no uploads, watermarks, or sign-up.',
      trustBullets: [
        '100% on-device batch conversion — your archive never leaves your browser tab',
        'Each supported document becomes its own fixed-layout, searchable PDF',
        'Free on Windows, Mac, Linux, iOS, and Android with no account',
      ],
      features: [
        {
          icon: 'files-stack',
          title: 'Whole Archives to Individual PDFs',
          body: 'Drop one .zip holding Word, Excel, PowerPoint, OpenDocument, or RTF files and get back one PDF per document, each named after its original. Download files one by one or grab everything as a single ZIP.',
        },
        {
          icon: 'shield',
          title: 'Private by Design — Zero Uploads',
          body: 'The whole batch runs inside your browser tab using a local document engine with strict archive guards (20 files, 10 MB per file, 30 MB total). Nothing is transmitted to an external server.',
        },
        {
          icon: 'zap',
          title: 'Searchable Text, Not Pictures',
          body: 'Converted words become real, selectable PDF text — not flattened page images — so recipients can search, copy, and print crisp pages from every exported file.',
        },
        {
          icon: 'devices',
          title: 'Works Across Desktop & Mobile Browsers',
          body: 'Open the converter in Chrome, Safari, Firefox, or Edge on any laptop, tablet, or phone. The first run fetches the engine (about 243 MB); later conversions start immediately.',
        },
        {
          icon: 'layers',
          title: 'Finish the Job With Sibling Tools',
          body: 'Need smaller files for a portal, or one combined document? Continue directly to the companion PDF tools.',
          links: [
            { label: 'Compress PDF', href: '/pdf-tools/compress-pdf/' },
            { label: 'Merge PDFs', href: '/pdf-tools/merge-pdf/' },
            { label: 'PDF Converter', href: '/pdf-tools/pdf-converter/' },
          ],
        },
        {
          icon: 'share',
          title: 'Download Instantly or Share Privately',
          body: 'Save each finished PDF straight to your device, bundle them with Download all, or click Share privately afterward to generate an expiring link locked to a single verified email address.',
          links: [{ label: 'Shared files', href: '/shared-files/' }],
        },
      ],
      howToHeading: 'How to Convert ZIP Files to PDF for Free',
      howToSteps: [
        'Drag a .zip archive (up to 10 MB, up to 20 supported files) into the dropzone, or click Choose ZIP to pick one.',
        'Select Convert ZIP to PDFs to run the batch conversion locally in your browser.',
        'Click each Download PDF link, or use Download all to save every PDF as one ZIP.',
      ],
      artworkVariant: 'convert-pdf',
      faqsHeading: 'ZIP to PDF FAQs',
      faqs: [
        {
          question: 'Which files inside the ZIP are converted?',
          answer: 'Word (.doc, .docx), Excel (.xlsx), PowerPoint (.pptx), OpenDocument (.odt, .ods, .odp), and RTF (.rtf) entries each become their own PDF. Anything else is skipped and listed by name.',
        },
        {
          question: 'What are the archive limits?',
          answer: 'One .zip up to 10 MB per run, holding up to 20 files. Entries may inflate to 10 MB each and 30 MB in total — these guards stop decompression bombs before any conversion starts.',
        },
        {
          question: 'Can I convert EPUB, Apple Pages, HWP, or nested ZIPs?',
          answer: 'Not yet. EPUB files fail to load in the verified on-device engine, Pages and HWP have no recognized import, and nested archives are never opened; all four are skipped with an honest message rather than a broken file.',
        },
        {
          question: 'What happens to password-protected documents?',
          answer: 'An encrypted archive is rejected outright, and password-protected documents inside a readable archive are skipped by name. Remove the password and try again.',
        },
        {
          question: 'Are my files uploaded anywhere?',
          answer: 'No. The conversion engine downloads to your browser (about 243 MB on first run) and your archive is read and converted inside your own tab with zero network uploads.',
        },
        {
          question: 'Is this ZIP to PDF converter free?',
          answer: 'Yes. Batch conversion is completely free for guests with no watermark, daily limit, or account. Sign-in is only needed if you create a private recipient-only link.',
        },
      ],
      relatedSlugs: ['word-to-pdf', 'excel-to-pdf', 'odt-to-pdf', 'merge-pdf'],
    },
  } },
});
