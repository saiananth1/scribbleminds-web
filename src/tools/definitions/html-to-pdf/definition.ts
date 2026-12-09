import { documentDefinition } from '../../documents/browser-definition';
import { defineTool } from '../../types';

const base = documentDefinition(
  'html-to-pdf',
  'HTML',
  ['.html', '.htm'],
  'Turn a saved HTML file into a searchable PDF of its readable text in your browser.',
  ['Extracts the page title and body text. Page styling, scripts, and remote images are not preserved.'],
);

export default defineTool({
  ...base,
  copy: {
    ...base.copy,
    en: {
      ...base.copy.en,
      marketing: {
        subtitle:
          'Extract the title and readable body copy from saved .html and .htm files into clean, searchable US Letter PDFs in seconds—running locally without executing scripts or fetching remote trackers.',
        trustBullets: [
          'Runs safely offline in your browser — scripts and trackers never execute',
          'Produces clean, searchable US Letter PDF text from saved web pages',
          'Free across Windows, Mac, Linux, iOS, and Android with zero sign-up',
        ],
        features: [
          {
            icon: 'globe',
            title: 'Readable Text Extraction From Saved Web Pages',
            body: 'Convert saved articles, receipts, or documentation (.html and .htm) into distraction-free PDFs. Scribbleminds pulls the document title to the top, captures visible body copy, and collapses excess blank lines into clean US Letter pages.',
          },
          {
            icon: 'shield',
            title: 'Safe Parsing—Scripts & Remote Assets Dropped',
            body: 'Saved web pages often contain tracking pixels, third-party JavaScript, and external CSS dependencies. By stripping styles, scripts, and remote images via local DOM parsing, conversion stays private, predictable, and fast with zero network requests.',
          },
          {
            icon: 'zap',
            title: 'Instant, Deterministic Local PDF Generation',
            body: 'Because the browser never waits for external stylesheets, web fonts, or broken image links to load, HTML files convert in milliseconds inside your tab—delivering selectable vector Helvetica text ready for archiving or printing.',
          },
          {
            icon: 'devices',
            title: 'Zero Software Installs on Any Operating System',
            body: 'Use HTML to PDF right inside Chrome, Safari, Firefox, or Edge on desktop or mobile. Skip headless browser setups, command-line utilities, and account creation.',
          },
          {
            icon: 'layers',
            title: 'Combine or Optimize Your Extracted PDFs',
            body: 'Need to bundle several converted web pages into one packet, shrink a document for an upload form, or convert plain text and spreadsheets too? Move seamlessly between tools.',
            links: [
              { label: 'PDF Converter', href: '/pdf-tools/pdf-converter/' },
              { label: 'Merge PDFs', href: '/pdf-tools/merge-pdf/' },
              { label: 'Compress PDF', href: '/pdf-tools/compress-pdf/' },
            ],
          },
          {
            icon: 'share',
            title: 'Save Locally or Share Privately With One Email',
            body: 'Download the extracted PDF straight to your device as soon as it finishes, or use Share privately afterward to host an expiring link restricted to one verified recipient.',
            links: [{ label: 'Shared files', href: '/shared-files/' }],
          },
        ],
        howToHeading: 'How to Convert an HTML File to PDF for Free',
        howToSteps: [
          'Drag a saved UTF-8 .html or .htm file (up to 256 KiB) into the dropzone, or click Choose HTML to select it from your device.',
          'Ensure the page contains readable Western European text and fits within the 50-page PDF ceiling.',
          'Select Convert HTML to PDF to parse the markup safely in your browser while dropping CSS, scripts, and remote media.',
          'Download your searchable PDF copy right away, or click Share privately to generate a recipient-restricted link.',
        ],
        artworkVariant: 'convert-pdf',
        faqsHeading: 'HTML to PDF FAQs',
        faqs: [
          {
            question: 'Why are CSS layouts, JavaScript, and remote images not included in the PDF?',
            answer:
              'To keep conversion fast, deterministic, and completely private, Scribbleminds parses your HTML file in memory without executing scripts or making external requests for stylesheets, fonts, or images. You get clean, readable title and body text without visual clutter or security risks.',
          },
          {
            question: 'What file formats, sizes, and page limits does HTML to PDF support?',
            answer:
              'You can convert one non-empty UTF-8 .html or .htm file up to 256 KiB at a time. Extracted text is formatted onto US Letter portrait pages up to a maximum of 50 pages.',
          },
          {
            question: 'What character encoding and font support should my HTML file use?',
            answer:
              'Input markup must be valid UTF-8, and the extracted text must fit within the built-in Helvetica Western European character set (ASCII and accented Latin letters). Non-Latin scripts, emoji, or HTML without readable text cannot be converted.',
          },
          {
            question: 'How does HTML to PDF handle the document title and whitespace?',
            answer:
              'If a <title> tag is present, it is placed at the top of the first page ahead of the extracted body copy. Trailing spaces and runs of three or more blank lines are tidied automatically, and long lines wrap at word boundaries.',
          },
          {
            question: 'Is my saved HTML file ever sent to a server for rendering?',
            answer:
              'No. Markup parsing and PDF creation run entirely inside your browser tab, and remote resources referenced by the HTML are never fetched. Files are only uploaded if you explicitly choose Share privately after conversion.',
          },
          {
            question: 'Do I need to pay or create an account to convert HTML files?',
            answer:
              'No. HTML to PDF is free for guests with no sign-up or usage paywall. An account is only used if you choose to send or receive recipient-locked links via Shared files.',
          },
        ],
        relatedSlugs: ['pdf-converter', 'txt-to-pdf', 'csv-to-pdf', 'merge-pdf', 'compress-pdf'],
      },
    },
  },
});
