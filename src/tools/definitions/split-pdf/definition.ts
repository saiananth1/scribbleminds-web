import { defineTool } from '../../types';
import { singlePdfLimits } from '../../pdf/limits';
import { copiesNote, pdfForm, unlockedNote } from '../../pdf/tool-definitions';

const base = pdfForm('split-pdf', {
  title: 'Split PDF',
  description: 'Separate a PDF into individual pages or save multiple page ranges as separate PDFs.',
  action: 'Split PDF',
  searchTerms: ['separate pdf pages', 'divide pdf', 'split pdf into files'],
  limitations: [singlePdfLimits, unlockedNote, 'Create up to 30 output PDFs and 80 MB of downloads per run.', copiesNote],
  instructions: [
    'Choose the document to split.',
    'Select Every page, Every N pages, or Custom ranges and describe each output file.',
    'Split the PDF and download the files you need.',
  ],
  fields: {
    mode: {
      label: 'Split by',
      choices: {
        pages: 'Every page',
        'every-n': 'Every N pages',
        ranges: 'Custom ranges',
      },
    },
    per: { label: 'Pages per file', hint: 'Break the PDF after every N pages. For example, 2 turns a 4-page PDF into two files.' },
    ranges: { label: 'Page ranges', hint: 'For custom ranges, enter 1–3; 6; 8–10. Each group becomes a separate PDF. Commas combine pages within a group.' },
  },
}, [
  { id: 'mode', kind: 'select', initial: 'pages', values: ['pages', 'every-n', 'ranges'] },
  { id: 'per', kind: 'number', initial: 2, min: 1, step: 1 },
  { id: 'ranges', kind: 'text', maxLength: 600 },
]);

export default defineTool({
  ...base,
  copy: {
    en: {
      ...base.copy.en,
      marketing: {
        subtitle: 'Break a multi-page PDF into single-page files or custom page-range documents right inside your browser—free for guests with no software downloads or sign-up needed.',
        trustBullets: [
          'Browser-local splitting—zero file bytes leave your device',
          'Split every page or group custom ranges using semicolons',
          'Works on Windows, Mac, Linux, iOS, and Android browsers',
        ],
        features: [
          {
            icon: 'scissors',
            title: 'Two Flexible Ways to Split a PDF',
            body: 'Choose Every page to break a document into individual one-page PDFs, or switch to Custom ranges to carve out chapters, invoices, or appendices exactly as you need.',
          },
          {
            icon: 'shield',
            title: 'Local Splitting With Zero File Uploads',
            body: 'Your PDF stays in browser memory while local pdf-lib processing copies your requested page groups into separate downloads—nothing is transmitted over the network.',
          },
          {
            icon: 'devices',
            title: 'Split Documents on Desktop or Phone',
            body: 'Works cleanly in modern browsers across Windows, macOS, Linux, iOS, and Android. Separate multi-page packets on the go without installing desktop PDF utilities.',
          },
          {
            icon: 'layers',
            title: 'Multi-File Export Limits & Companion Tools',
            body: 'Accepts unlocked PDFs up to 20 MB and 100 pages, generating up to 30 separate PDF files totaling up to 80 MB per batch. Need visual page previews or merging instead?',
            links: [
              { label: 'Extract PDF Pages', href: '/pdf-tools/extract-pdf-pages/' },
              { label: 'Delete PDF Pages', href: '/pdf-tools/delete-pdf-pages/' },
              { label: 'Merge PDFs', href: '/pdf-tools/merge-pdf/' },
              { label: 'PDF Viewer', href: '/pdf-tools/pdf-viewer/' },
            ],
          },
          {
            icon: 'sliders',
            title: 'Simple Range Syntax & Clear Validation',
            body: 'Enter groups like 1–3; 6; 8–10 to create three files, or combine non-adjacent pages within one output using commas like 1, 4–6; 9. Helpful inline errors catch typos before exporting.',
          },
          {
            icon: 'share',
            title: 'Download Individual Parts or Share Privately',
            body: 'Download each split PDF right away, or click Share privately on any output up to 10 MB to send an expiring link locked to one verified email address.',
            links: [{ label: 'Shared files', href: '/shared-files/' }],
          },
        ],
        howToHeading: 'How to Split a PDF for Free',
        howToSteps: [
          'Select or drag an unlocked PDF (up to 20 MB and 100 pages) into the blue dropzone.',
          'Under Split by, pick Every page for individual pages or Custom ranges for grouped sections.',
          'For custom groups, separate each output file with a semicolon (for example, 1–3; 6; 8–10) and use commas inside a group to combine pages.',
          'Click Split PDF, then download the generated files individually or share eligible outputs privately.',
        ],
        artworkVariant: 'pdf-pages',
        faqsHeading: 'Split PDF FAQs',
        faqs: [
          {
            question: 'How do custom page ranges work in Split PDF?',
            answer: 'Use semicolons (;) to define separate output PDFs and hyphens or commas within each group. For instance, entering 1–3; 5, 7–9 produces two files: one with pages 1 through 3 and another combining pages 5, 7, 8, and 9.',
          },
          {
            question: 'How many split files can I generate at once?',
            answer: 'Each run can export as many as 30 separate PDF files totaling up to 80 MB across all downloads. If your PDF has more than 30 pages and you want every page separated, run it in custom range batches.',
          },
          {
            question: 'Does Split PDF upload my PDF to an external server?',
            answer: 'No. Page selection and PDF rebuilding happen locally in your browser using pdf-lib, so source file bytes never leave your computer or mobile device.',
          },
          {
            question: 'What is the difference between Split PDF and Extract PDF Pages?',
            answer: 'Split PDF creates multiple output files at once—one per page or one per semicolon-separated range. Extract PDF Pages lets you preview pages visually with checkboxes and export all selected pages into a single new PDF.',
          },
          {
            question: 'Will form fields, bookmarks, or signatures carry into split outputs?',
            answer: 'Because each split PDF is assembled as a clean copy of the chosen pages, interactive forms, document outlines, and existing digital signatures are not guaranteed to transfer.',
          },
          {
            question: 'Can I split a password-protected PDF?',
            answer: 'Encrypted PDFs must be decrypted before splitting. Open the file in Unlock PDF first, save the unlocked document, and then split it here.',
          },
        ],
        relatedSlugs: ['extract-pdf-pages', 'delete-pdf-pages', 'merge-pdf', 'organize-pdf', 'compress-pdf', 'pdf-viewer'],
      },
    },
  },
});
