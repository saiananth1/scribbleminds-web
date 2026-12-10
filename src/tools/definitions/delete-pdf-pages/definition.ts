import { defineTool } from '../../types';
import { singlePdfLimits } from '../../pdf/limits';
import { copiesNote, pdfWorkspace, unlockedNote } from '../../pdf/tool-definitions';

const base = pdfWorkspace('delete', {
  title: 'Delete PDF Pages',
  description: 'Remove unwanted pages from a PDF and download the pages you kept.',
  searchTerms: ['remove pdf pages', 'delete a page from pdf'],
  limitations: [singlePdfLimits, unlockedNote, copiesNote, 'The output PDF can be up to 80 MB.'],
  instructions: ['Choose a PDF.', 'Select the pages to delete. Leave at least one page unselected.', 'Select Delete selected pages and download the PDF.'],
});

export default defineTool({
  ...base,
  copy: {
    en: {
      ...base.copy.en,
      marketing: {
        subtitle: 'Remove unwanted, blank, or outdated pages from a PDF and download a clean copy with only the pages you kept—free for guests in your browser with zero software installation.',
        trustBullets: [
          'Browser-local page removal—nothing uploaded to servers',
          'Inspect pages at 50%–500% zoom before deleting them',
          'Works on Windows, Mac, Linux, iOS, and Android browsers',
        ],
        features: [
          {
            icon: 'scissors',
            title: 'Trim Unwanted Pages in One Pass',
            body: 'Open an unlocked PDF, check the blank sheets, cover pages, or outdated sections you want gone, and save a lighter document containing everything else.',
          },
          {
            icon: 'shield',
            title: 'Zero Uploads During Editing',
            body: 'Your document never leaves your browser tab—PDF.js renders previews locally and pdf-lib builds the trimmed PDF straight in device memory.',
          },
          {
            icon: 'devices',
            title: 'Clean Up PDFs on Desktop or Mobile',
            body: 'Works seamlessly in Chrome, Safari, Firefox, and Edge across Windows, macOS, Linux, iOS, and Android with no account registration or desktop installer.',
          },
          {
            icon: 'layers',
            title: 'Supported Document Limits & Next Steps',
            body: 'Supports unlocked PDFs up to 20 MB and 100 pages (exports up to 80 MB), while ensuring at least one page remains. Want to keep only a few pages or shrink file weight?',
            links: [
              { label: 'Extract PDF Pages', href: '/pdf-tools/extract-pdf-pages/' },
              { label: 'Reorder PDF Pages', href: '/pdf-tools/organize-pdf/' },
              { label: 'Split PDF', href: '/pdf-tools/split-pdf/' },
              { label: 'Compress PDF', href: '/pdf-tools/compress-pdf/' },
            ],
          },
          {
            icon: 'sliders',
            title: 'Accessible Selection & Live Preview',
            body: 'Verify each page with Preview buttons and 50%–500% zoom before marking it for deletion, toggle bulk selection with Select all or Clear page selection, and follow live selection counts.',
          },
          {
            icon: 'share',
            title: 'Download Cleanly or Share One-to-One',
            body: 'Save your trimmed PDF straight to disk, or use Share privately on results up to 10 MB to issue an expiring link restricted to one verified email address.',
            links: [{ label: 'Shared files', href: '/shared-files/' }],
          },
        ],
        howToHeading: 'How to Delete PDF Pages for Free',
        howToSteps: [
          'Drag an unlocked PDF onto the blue dropzone or click Choose PDF to load its pages.',
          'Browse pages in the live viewer (50%–500% zoom) using Previous page, Next page, or row Preview buttons.',
          'Check the unwanted pages you want removed, making sure at least one page stays unchecked.',
          'Click Delete selected pages, then save the updated PDF or share it privately.',
        ],
        artworkVariant: 'pdf-pages',
        faqsHeading: 'Delete PDF Pages FAQs',
        faqs: [
          {
            question: 'Can I delete all pages from a PDF?',
            answer: 'No. At least one page must remain unselected so the tool can save a valid non-empty PDF. If you only want a few pages from a large file, Extract PDF Pages may be quicker.',
          },
          {
            question: 'Does deleting pages overwrite my original document?',
            answer: 'No. The original file on your computer or phone stays untouched; the workspace downloads a new copy (ending in -pages-deleted.pdf) containing only your kept pages.',
          },
          {
            question: 'Are my files uploaded anywhere while deleting pages?',
            answer: 'No. Previewing pages and writing the trimmed PDF occur inside your browser memory without transmitting file bytes to external servers.',
          },
          {
            question: 'What file size and page limits apply?',
            answer: 'The tool handles unlocked PDFs up to 20 MB and 100 pages, producing saved results up to 80 MB. If a document is encrypted, run it through Unlock PDF first.',
          },
          {
            question: 'Will bookmarks, interactive forms, or digital signatures survive deletion?',
            answer: 'Saving the kept pages into a fresh PDF preserves page visuals and text, though document-level items like bookmark outlines, interactive form widgets, and cryptographic signatures are not guaranteed to transfer.',
          },
          {
            question: 'Can I undo a page selection before exporting?',
            answer: 'Yes. You can check or uncheck any page freely—or press Clear page selection—before clicking Delete selected pages, and your original file is never altered.',
          },
        ],
        relatedSlugs: ['extract-pdf-pages', 'organize-pdf', 'split-pdf', 'merge-pdf', 'rotate-pdf-pages', 'pdf-viewer'],
      },
    },
  },
});
