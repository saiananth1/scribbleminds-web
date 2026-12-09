import type { ToolMarketingContent } from '../../types';
import { singlePdfLimits } from '../../pdf/limits';
import { copiesNote, pdfForm, unlockedNote } from '../../pdf/tool-definitions';

const base = pdfForm('number-pdf-pages', {
  title: 'Number PDF Pages',
  description: 'Add consecutive page numbers at the bottom center of every page.',
  action: 'Add page numbers',
  searchTerms: ['add page numbers pdf', 'paginate pdf'],
  limitations: [singlePdfLimits, unlockedNote, 'Numbers sit over the original page content. The output can be up to 80 MB.', copiesNote],
  instructions: ['Choose a PDF.', 'Enter the number to show on the first page.', 'Add page numbers and download the PDF.'],
  fields: { start: { label: 'First page number' } },
}, [{ id: 'start', kind: 'number', initial: 1, min: 1, max: 999999, required: true, step: 1 }]);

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
            title: 'Consistent Bottom-Center Page Numbering',
            body: 'Number PDF Pages writes bold Helvetica numerals cleanly centered near the bottom edge of every page, scaling gracefully to each sheet’s visible crop dimensions—even in mixed portrait and landscape files.',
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
            body: 'Start counting at 1 or enter any whole number up to 999,999 when numbering standalone sections, exhibit packets, or multi-part filings.',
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
          'Upload or drag an unlocked PDF (up to 20 MB and 100 pages) into the drop zone.',
          'Set the First page number value (default 1, or any integer up to 999,999).',
          'Click Add page numbers to stamp sequential numerals across every page locally.',
          'Download your numbered PDF directly, or share outputs up to 10 MB privately.',
        ],
        artworkVariant: 'pdf-pages',
        faqsHeading: 'Number PDF Pages FAQs',
        faqs: [
          {
            question: 'Where do the page numbers appear on each page?',
            answer: 'Numbers are placed horizontally at the bottom center of each page’s visible area, accounting for 90°, 180°, or 270° page rotation so every page reads upright.',
          },
          {
            question: 'Can I start numbering from a number other than 1?',
            answer: 'Yes. Enter any starting integer from 1 through 999,999—useful when continuing pagination from an earlier volume or appendix.',
          },
          {
            question: 'Will page numbers cover text or artwork at the bottom of a page?',
            answer: 'Because numbers are stamped directly onto the bottom-center margin of existing pages, ensure your layout leaves a small bottom margin so existing footers aren’t overlapped.',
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
