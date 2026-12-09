import { documentDefinition } from '../../documents/browser-definition';
import { defineTool } from '../../types';

const base = documentDefinition(
  'txt-to-pdf',
  'TXT',
  ['.txt'],
  'Turn a plain text file into a searchable, printable PDF in your browser.',
  ['Uses US Letter portrait pages, wraps long lines, and expands tabs into four spaces.'],
);

export default defineTool({
  ...base,
  copy: {
    ...base.copy,
    en: {
      ...base.copy.en,
      marketing: {
        subtitle:
          'Transform plain UTF-8 .txt notes, logs, and drafts into crisp, searchable US Letter PDF documents directly in your browser—free, fast, and without desktop software or account sign-ups.',
        trustBullets: [
          '100% client-side conversion — your text stays in your browser tab',
          'Selectable vector Helvetica text formatted for US Letter printing',
          'Free on Windows, Mac, Linux, iOS, and Android with no sign-up',
        ],
        features: [
          {
            icon: 'file-text',
            title: 'Clean Pagination for Plain Text',
            body: 'Turn unformatted .txt files, meeting minutes, and code logs into readable US Letter pages. Long lines wrap naturally at word breaks, indented tabs expand cleanly into four spaces, and blank lines preserve your paragraph structure.',
          },
          {
            icon: 'shield',
            title: 'Private by Design—Zero File Uploads',
            body: 'Conversion happens strictly inside your browser memory using a client-side PDF engine. Nothing is transmitted to an external server while turning your plain text into a PDF, making it ideal for confidential notes and internal logs.',
          },
          {
            icon: 'zap',
            title: 'Instant Searchable & Printable Output',
            body: 'Rather than flattening characters into blurry page images, Scribbleminds embeds real PDF vector text. Readers can highlight, copy, and search every phrase across up to 50 output pages—or print cleanly with balanced half-inch margins.',
          },
          {
            icon: 'devices',
            title: 'Works Across Desktop & Mobile Browsers',
            body: 'Open the TXT to PDF converter in Chrome, Safari, Firefox, or Edge on any laptop, tablet, or phone. No browser extensions, command-line tools, or paid subscriptions are needed to export your document.',
          },
          {
            icon: 'layers',
            title: 'Switch Between Specialized & Universal Workflows',
            body: 'Need to combine your exported text PDF with cover sheets, convert multiple formats from one screen, or shrink the final file for an upload portal? Jump directly to companion PDF tools.',
            links: [
              { label: 'PDF Converter', href: '/pdf-tools/pdf-converter/' },
              { label: 'Merge PDFs', href: '/pdf-tools/merge-pdf/' },
              { label: 'Compress PDF', href: '/pdf-tools/compress-pdf/' },
            ],
          },
          {
            icon: 'share',
            title: 'Download Instantly or Share With One Recipient',
            body: 'Save the finished PDF straight to your device as soon as conversion completes, or click Share privately afterward to generate an expiring link locked to a single verified email address.',
            links: [{ label: 'Shared files', href: '/shared-files/' }],
          },
        ],
        howToHeading: 'How to Convert a TXT File to PDF for Free',
        howToSteps: [
          'Drag and drop a UTF-8 .txt file (up to 256 KiB) into the blue dropzone, or click Choose TXT to pick one from your device.',
          'Confirm that your text fits within 50 pages and uses standard ASCII or Western European characters.',
          'Select Convert TXT to PDF to wrap lines, format tabs, and build the PDF locally in your browser.',
          'Click Download PDF to save your searchable document, or use Share privately to send a recipient-locked link.',
        ],
        artworkVariant: 'convert-pdf',
        faqsHeading: 'TXT to PDF FAQs',
        faqs: [
          {
            question: 'What file size, encoding, and page limits apply to TXT to PDF?',
            answer:
              'Upload one non-empty UTF-8 .txt file up to 256 KiB per conversion. Output is paginated onto US Letter portrait sheets and capped at 50 pages; larger logs should be split into smaller files first.',
          },
          {
            question: 'Which characters and languages does the TXT converter support?',
            answer:
              'Scribbleminds renders text using the standard PDF Helvetica font, which supports English and Western European Latin characters (including accents like é, ñ, and ü). Non-Latin alphabets, emoji, and binary control characters are rejected with a clear notice.',
          },
          {
            question: 'How are long lines, tabs, and line breaks formatted in the PDF?',
            answer:
              'Windows, Mac, and Unix line endings are normalized automatically, tab characters are converted to four spaces, and long lines wrap cleanly at spaces so text stays within the 0.5-inch page margins.',
          },
          {
            question: 'Will the converted PDF text be selectable and searchable?',
            answer:
              'Yes. Your plain text is written as real embedded Helvetica vector text rather than rasterized page images, so anyone opening the PDF can search keywords, select passages, and print crisp copy.',
          },
          {
            question: 'Are my TXT files uploaded anywhere during conversion?',
            answer:
              'No. Your text file is decoded and assembled into a PDF inside your own browser tab with zero network uploads. A file only leaves your device if you deliberately choose Share privately after converting.',
          },
          {
            question: 'Is this TXT to PDF converter free to use without signing up?',
            answer:
              'Yes. Converting TXT files to PDF on Scribbleminds is completely free for guests with no watermarks, daily limits, or account registration. Sign-in is only required if you create a private recipient-only share link.',
          },
        ],
        relatedSlugs: ['pdf-converter', 'csv-to-pdf', 'html-to-pdf', 'merge-pdf', 'compress-pdf'],
      },
    },
  },
});
