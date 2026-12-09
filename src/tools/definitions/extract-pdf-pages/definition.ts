import { defineTool } from '../../types';
import { singlePdfLimits } from '../../pdf/limits';
import { copiesNote, pdfWorkspace, unlockedNote } from '../../pdf/tool-definitions';

const base = pdfWorkspace('extract', {
  title: 'Extract PDF Pages',
  description: 'Save selected pages of a PDF as a separate document.',
  searchTerms: ['copy pdf pages', 'save specific pages'],
  limitations: [singlePdfLimits, unlockedNote, copiesNote, 'The output PDF can be up to 80 MB.'],
  instructions: ['Choose a PDF.', 'Select the pages you want to keep.', 'Select Extract selected pages and download the PDF.'],
});

export default defineTool({
  ...base,
  copy: {
    en: {
      ...base.copy.en,
      marketing: {
        subtitle: 'Pick the exact pages you need from a PDF using visual previews and checkboxes, and save them as a standalone document—free for guests in your browser without installing software.',
        trustBullets: [
          'Browser-local extraction—zero document bytes uploaded',
          'Preview any page at 50%–250% zoom before extracting',
          'Works across Windows, Mac, Linux, iOS, and Android',
        ],
        features: [
          {
            icon: 'file-text',
            title: 'Pull Out Only the Pages You Need',
            body: 'Open an unlocked PDF, check the specific pages you want to keep, and export them together into a crisp standalone PDF while leaving your original file untouched.',
          },
          {
            icon: 'shield',
            title: 'Strictly Private, On-Device Workflow',
            body: 'All page rendering and extraction run locally inside your browser tab through PDF.js and pdf-lib. Sensitive agreements, transcripts, and tax forms never leave your hardware.',
          },
          {
            icon: 'devices',
            title: 'Extract Pages From Any Computer or Phone',
            body: 'Works right inside Chrome, Safari, Firefox, or Edge across Windows, macOS, Linux, iOS, and Android—ideal when you need to forward two signature pages without desktop software.',
          },
          {
            icon: 'layers',
            title: 'Page Ceilings & Related Page Workflows',
            body: 'Works on unlocked PDFs up to 20 MB and 100 pages with saved PDFs up to 80 MB. Need multiple separate range PDFs, page removal, or reordering instead?',
            links: [
              { label: 'Split PDF', href: '/pdf-tools/split-pdf/' },
              { label: 'Delete PDF Pages', href: '/pdf-tools/delete-pdf-pages/' },
              { label: 'Reorder PDF Pages', href: '/pdf-tools/organize-pdf/' },
              { label: 'Merge PDFs', href: '/pdf-tools/merge-pdf/' },
            ],
          },
          {
            icon: 'sliders',
            title: 'Quick Checkboxes & Live Preview Toolbar',
            body: 'Preview each page at 50%–250% zoom, toggle individual page checkboxes, or use Select all and Clear page selection with live screen-reader counts of selected pages.',
          },
          {
            icon: 'share',
            title: 'Immediate Download or Private Sharing',
            body: 'Save your extracted PDF right to your device, or click Share privately on results up to 10 MB to create an expiring link accessible only to one verified email.',
            links: [{ label: 'Shared files', href: '/shared-files/' }],
          },
        ],
        howToHeading: 'How to Extract PDF Pages for Free',
        howToSteps: [
          'Choose or drag an unlocked PDF (up to 20 MB and 100 pages) into the workspace dropzone.',
          'Inspect pages in the preview pane (50%–250% zoom) using Previous page, Next page, or each row’s Preview button.',
          'Check every page you want to keep in the new file, or use Select all as a starting point.',
          'Click Extract selected pages, then download the new PDF or share it privately.',
        ],
        artworkVariant: 'pdf-pages',
        faqsHeading: 'Extract PDF Pages FAQs',
        faqs: [
          {
            question: 'Does extracting pages modify my original PDF file?',
            answer: 'No. Your source PDF stays completely unchanged on your device, and the workspace saves a brand-new file containing only the pages you checked.',
          },
          {
            question: 'Can I extract non-consecutive pages into one PDF?',
            answer: 'Yes. You can check any combination of pages—for example, pages 2, 5, and 11—and export all of them together into a single output PDF.',
          },
          {
            question: 'How is Extract PDF Pages different from Split PDF?',
            answer: 'Extract PDF Pages lets you visually inspect pages and combine selected pages into one output PDF, whereas Split PDF breaks a file into multiple PDFs at once (every page or semicolon-separated ranges).',
          },
          {
            question: 'Are my files sent to a server while selecting and extracting pages?',
            answer: 'No. Rendering and copying pages take place inside your browser memory without uploading your document anywhere.',
          },
          {
            question: 'What limits apply when extracting pages?',
            answer: 'Input files must be unlocked PDFs up to 20 MB and 100 pages, and the saved PDF result can weigh up to 80 MB. Extra document items like bookmarks, interactive forms, or signatures are not guaranteed to transfer into the extracted copy.',
          },
          {
            question: 'What if I want to remove pages instead of selecting keepers?',
            answer: 'If you only want to cut out a couple of unwanted pages from a long document, Delete PDF Pages is faster because you only check the pages to drop.',
          },
        ],
        relatedSlugs: ['delete-pdf-pages', 'split-pdf', 'organize-pdf', 'merge-pdf', 'pdf-viewer', 'compress-pdf'],
      },
    },
  },
});
