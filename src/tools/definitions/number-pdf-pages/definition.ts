import type { ToolMarketingContent } from '../../types';
import { singlePdfLimits } from '../../pdf/limits';
import { copiesNote, pdfForm, unlockedNote } from '../../pdf/tool-definitions';

const base = pdfForm('number-pdf-pages', {
  title: 'Number PDF Pages',
  description: 'Add consecutive page numbers at any corner or edge of every page.',
  action: 'Add page numbers',
  searchTerms: ['add page numbers pdf', 'paginate pdf'],
  limitations: [singlePdfLimits, unlockedNote, 'Numbers print over existing page content. Leave a clear margin or choose a corner position.', copiesNote],
  instructions: ['Choose a PDF.', 'Pick where numbers appear and how far they sit from the edge.', 'Enter the number to show on the first page.', 'Add page numbers and download the PDF.'],
  fields: {
    position: {
      label: 'Where should numbers appear?',
      choices: {
        'top-left': 'Top left',
        'top-center': 'Top center',
        'top-right': 'Top right',
        'bottom-left': 'Bottom left',
        'bottom-center': 'Bottom center',
        'bottom-right': 'Bottom right',
      },
    },
    margin: {
      label: 'Margin',
      hint: 'Distance from the page edge.',
      choices: { close: 'Close', standard: 'Standard', generous: 'Generous' },
    },
    start: { label: 'First page number' },
  },
}, [
  { id: 'position', kind: 'radio', initial: 'bottom-center', values: ['top-left', 'top-center', 'top-right', 'bottom-left', 'bottom-center', 'bottom-right'] },
  { id: 'margin', kind: 'select', initial: 'standard', values: ['close', 'standard', 'generous'] },
  { id: 'start', kind: 'number', initial: 1, min: 1, max: 999999, required: true, step: 1 },
]);

export default {
  ...base,
  copy: {
    en: {
      ...base.copy.en,
      marketing: {
        subtitle: 'Stamp crisp, sequential page numbers along the bottom center of every PDF page—automatically adapting to portrait, landscape, and rotated sheets right inside your browser.',
        trustBullets: [
          'Local browser pagination — documents stay completely on your device',
          'Choose any starting number from 1 to 999,999 on PDFs up to 20 MB & 100 pages',
          'Orientation-aware numbering works free on Windows, Mac, Linux, iOS & Android',
        ],
        features: [
          {
            icon: 'file-text',
            title: 'Page Numbering Where You Need It',
            body: 'Number PDF Pages writes bold Helvetica numerals at any of six spots — top or bottom across the left, center, or right — with a close, standard, or generous margin, scaling gracefully to each sheet’s visible crop dimensions even in mixed portrait and landscape files.',
          },
          {
            icon: 'shield',
            title: 'Zero-Upload Document Privacy',
            body: 'Reports, legal exhibits, theses, and manuscripts are paginated strictly inside your browser tab via pdf-lib. Nothing leaves your computer or mobile device.',
          },
          {
            icon: 'devices',
            title: 'Paginate PDFs on Any Operating System',
            body: 'Add page numbers from any desktop or phone browser without desktop publishing software, plugins, or user registration.',
          },
          {
            icon: 'layers',
            title: 'Built for Merged Packets & Large Submissions',
            body: 'Accepts one unlocked PDF up to 20 MB and 100 pages (outputs up to 80 MB). Ideal right after combining files, rearranging chapters, or removing unwanted sheets.',
            links: [
              { label: 'Merge PDFs', href: '/pdf-tools/merge-pdf/' },
              { label: 'Reorder PDF Pages', href: '/pdf-tools/organize-pdf/' },
              { label: 'Rotate PDF Pages', href: '/pdf-tools/rotate-pdf-pages/' },
              { label: 'Watermark PDF', href: '/pdf-tools/watermark-pdf/' },
            ],
          },
          {
            icon: 'sliders',
            title: 'Custom Starting Number for Appendices & Chapters',
            body: 'Start counting at 1 or enter any whole number up to 999,999 when numbering standalone sections, exhibit packets, or multi-part filings. A live preview shows the pending numeral exactly where it will print.',
          },
          {
            icon: 'share',
            title: 'Instant Download or Private Recipient Sharing',
            body: 'Download your paginated PDF immediately, or share eligible outputs up to 10 MB privately using an expiring link tied to one verified recipient email.',
            links: [{ label: 'Shared files', href: '/shared-files/' }],
          },
        ],
        howToHeading: 'How to Add Page Numbers to a PDF for Free',
        howToSteps: [
          'Upload or drop an unlocked PDF (up to 20 MB and 100 pages) into the drop zone.',
          'Pick a position in the six-spot grid, choose a margin, and set the First page number value (default 1, or any integer up to 999,999).',
          'Check the live preview, then click Add page numbers to stamp sequential numerals across every page locally.',
          'Download your numbered PDF directly, or share outputs up to 10 MB privately.',
        ],
        artworkVariant: 'pdf-pages',
        faqsHeading: 'Number PDF Pages FAQs',
        faqs: [
          {
            question: 'Where do the page numbers appear on each page?',
            answer: 'Numbers print at the position you pick — top or bottom across the left, center, or right — offset from the edge by the margin you choose, and stay upright on pages rotated 90°, 180°, or 270°.',
          },
          {
            question: 'Can I start numbering from a number other than 1?',
            answer: 'Yes. Enter any starting integer from 1 through 999,999—useful when continuing pagination from an earlier volume or appendix.',
          },
          {
            question: 'Will page numbers cover text or artwork at the edge of a page?',
            answer: 'Numbers print over the original page content, so leave a clear margin or pick a corner spot. The live preview shows the pending numeral exactly where it will print, and a generous margin keeps clear of busy footers.',
          },
          {
            question: 'Do bookmarks, form fields, and digital signatures remain intact?',
            answer: 'Rewriting pages in the browser focuses on visual page content, so document-level extras like interactive forms, outline bookmarks, or certified digital signatures might not persist in the numbered copy.',
          },
          {
            question: 'What file sizes and page counts are supported?',
            answer: 'You can paginate one unlocked PDF up to 20 MB and 100 pages per run, with output sizes supported up to 80 MB. If you need to unlock a file first, use Unlock PDF.',
          },
          {
            question: 'Is my document sent to a server when adding page numbers?',
            answer: 'No. All numbering runs locally inside your browser tab; a file is only uploaded if you deliberately share a result up to 10 MB via Share privately.',
          },
        ],
        relatedSlugs: ['merge-pdf', 'organize-pdf', 'watermark-pdf', 'rotate-pdf-pages', 'split-pdf'],
      } satisfies ToolMarketingContent,
    },
  },
} satisfies typeof base;
