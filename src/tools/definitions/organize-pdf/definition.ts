import { defineTool } from '../../types';
import { singlePdfLimits } from '../../pdf/limits';
import { copiesNote, pdfWorkspace, unlockedNote } from '../../pdf/tool-definitions';

const base = pdfWorkspace('organize', {
  title: 'Reorder PDF Pages',
  description: 'Move PDF pages into the right sequence and save the new order.',
  searchTerms: ['organize pdf', 'rearrange pdf pages', 'move pages'],
  limitations: [singlePdfLimits, unlockedNote, copiesNote, 'The output PDF can be up to 80 MB.'],
  instructions: ['Choose a PDF.', 'Drag pages into position or use the Move up and Move down buttons.', 'Save the new page order and download the PDF.'],
});

export default defineTool({
  ...base,
  copy: {
    en: {
      ...base.copy.en,
      marketing: {
        subtitle: 'Rearrange pages inside any PDF by dragging them or stepping them into place alongside a live page preview—free for guests directly in your browser with zero software installs.',
        trustBullets: [
          'Browser-local page reordering—zero uploads to external servers',
          'Live page preview (50%–500% zoom) alongside every move',
          'Works on Windows, Mac, Linux, iOS, and Android browsers',
        ],
        features: [
          {
            icon: 'layers',
            title: 'Reorder Pages Visually & Precisely',
            body: 'Load an unlocked PDF, see every page listed in sequence, drag rows or tap Move up and Move down until the arrangement matches your outline, and save a clean reordered file.',
          },
          {
            icon: 'shield',
            title: 'On-Device Processing for Sensitive Files',
            body: 'Preview rendering and final PDF assembly run completely inside your browser tab via PDF.js and pdf-lib. Reports, scans, and IDs stay strictly on your device.',
          },
          {
            icon: 'devices',
            title: 'Organize PDFs Across Desktop & Mobile',
            body: 'Fix out-of-order scans or reshuffle presentation decks in Chrome, Safari, Firefox, or Edge on Windows, Mac, Linux, iPhone, or Android without installing software.',
          },
          {
            icon: 'zap',
            title: 'Built-In Limits & Companion PDF Tools',
            body: 'Handles single unlocked PDFs up to 20 MB and 100 pages with saved files up to 80 MB. Need to remove extras, turn sideways scans, or join more documents?',
            links: [
              { label: 'Delete PDF Pages', href: '/pdf-tools/delete-pdf-pages/' },
              { label: 'Rotate PDF Pages', href: '/pdf-tools/rotate-pdf-pages/' },
              { label: 'Extract PDF Pages', href: '/pdf-tools/extract-pdf-pages/' },
              { label: 'Merge PDFs', href: '/pdf-tools/merge-pdf/' },
            ],
          },
          {
            icon: 'sliders',
            title: 'Keyboard Controls & Live Page Inspection',
            body: 'Press Preview on any row to jump the canvas right to that page, verify content at 50%–500% zoom, and reorder confidently using accessible buttons that preserve focus.',
          },
          {
            icon: 'share',
            title: 'Save Locally or Share One-to-One',
            body: 'Download your reordered PDF directly, or click Share privately on eligible files up to 10 MB to send an expiring link limited to a single verified email.',
            links: [{ label: 'Shared files', href: '/shared-files/' }],
          },
        ],
        howToHeading: 'How to Reorder PDF Pages for Free',
        howToSteps: [
          'Drop an unlocked PDF onto the upload zone or click Choose PDF to inspect its pages.',
          'Click Preview on any page row to check its contents in the live viewer alongside the list.',
          'Drag rows into position or use the Move up and Move down buttons to build the sequence you want.',
          'Click Save page order, then download your reordered PDF or share it privately.',
        ],
        artworkVariant: 'pdf-pages',
        faqsHeading: 'Reorder PDF Pages FAQs',
        faqs: [
          {
            question: 'How do I rearrange pages without a mouse or drag-and-drop?',
            answer: 'Every page in the list includes accessible Move up and Move down buttons. You can tab through the list and press Enter or Space to step a page smoothly while keeping focus on the moved row.',
          },
          {
            question: 'Can I preview a page before deciding where to move it?',
            answer: 'Yes. Select Preview next to any page row—or use Previous page, Next page, and the page number box—to render that page at 50% to 500% zoom in the workspace preview.',
          },
          {
            question: 'Does Reorder PDF Pages send my document to a server?',
            answer: 'No. Both page rendering and re-sequencing occur locally in browser memory on your device, with zero server uploads during editing.',
          },
          {
            question: 'What file size and page limits apply?',
            answer: 'You can organize one unlocked PDF weighing up to 20 MB with at most 100 pages, and save a reordered file up to 80 MB.',
          },
          {
            question: 'Can I delete or rotate pages at the same time?',
            answer: 'This workspace focuses purely on page sequencing. If you also need to drop pages or change orientation, download the reordered PDF and open it in Delete PDF Pages or Rotate PDF Pages.',
          },
          {
            question: 'Do bookmarks or interactive form widgets transfer when saving a new order?',
            answer: 'Rebuilding the page stream into a new output copy focuses on page appearance, so document-wide items like bookmark trees, fillable form controls, or digital signatures may not persist.',
          },
        ],
        relatedSlugs: ['merge-pdf', 'extract-pdf-pages', 'delete-pdf-pages', 'rotate-pdf-pages', 'split-pdf', 'pdf-viewer'],
      },
    },
  },
});
