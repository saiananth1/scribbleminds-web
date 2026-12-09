import { defineTool } from '../../types';
import { singlePdfLimits } from '../../pdf/limits';
import { pdfWorkspace, unlockedNote } from '../../pdf/tool-definitions';

const base = pdfWorkspace('view', {
  title: 'PDF Viewer',
  description: 'Open a PDF in your browser, inspect each page at different zoom levels, and print the document.',
  searchTerms: ['open pdf', 'read pdf online', 'print pdf', 'pdf reader'],
  limitations: [
    singlePdfLimits, unlockedNote,
    'Print up to 30 pages as images at up to 144 dpi, fitted to your chosen paper. Download the original for full-resolution printing.',
    'The preview shows page images. It does not support text selection, interactive forms or links. Individual embedded images may have up to 24 megapixels.',
  ],
  instructions: ['Choose a PDF to open locally.', 'Use the page controls and zoom to inspect the document.', 'Select Print PDF to open your browser’s print dialog.'],
});

export default defineTool({
  ...base,
  copy: {
    en: {
      ...base.copy.en,
      marketing: {
        subtitle: 'Open, inspect, and print PDF documents straight inside your browser with crisp page previews, responsive zoom controls, and zero software installation. Free for guest use with no account required.',
        trustBullets: [
          'Browser-local rendering—file bytes remain on your device',
          'Zoom from 50% to 250% and jump to any page instantly',
          'Works across Windows, Mac, Linux, iOS, and Android browsers',
        ],
        features: [
          {
            icon: 'eye',
            title: 'Read & Inspect Pages in Your Browser',
            body: 'Load an unlocked PDF up to 20 MB and browse page by page with a clear canvas preview, instant page jumping, and smooth magnification from 50% to 250% in 25% steps.',
          },
          {
            icon: 'shield',
            title: 'Zero Uploads During Viewing or Printing',
            body: 'Every page renders inside your current browser tab using local PDF.js decoding. No document contents leave your computer or phone when inspecting pages or preparing a print layout.',
          },
          {
            icon: 'devices',
            title: 'Built for Desktop and Mobile Screens',
            body: 'Check contracts, boarding passes, invoices, or handouts in Chrome, Safari, Firefox, or Edge on Windows, macOS, Linux, iOS, or Android without installing a separate reader.',
          },
          {
            icon: 'layers',
            title: 'Print Preview Limits & Editing Companions',
            body: 'Supports standard unlocked PDFs up to 100 pages; browser print mode formats up to 30 pages as print-ready page images, or you can save the original file for full-resolution printing. Need edits after reading?',
            links: [
              { label: 'Reorder PDF Pages', href: '/pdf-tools/organize-pdf/' },
              { label: 'Rotate PDF Pages', href: '/pdf-tools/rotate-pdf-pages/' },
              { label: 'Compress PDF', href: '/pdf-tools/compress-pdf/' },
              { label: 'Unlock PDF', href: '/pdf-tools/unlock-pdf/' },
            ],
          },
          {
            icon: 'sliders',
            title: 'Keyboard-Friendly Preview Controls',
            body: 'Step forward or back with Previous page and Next page buttons, type a target page number directly, scroll the focusable preview stage, and rely on live status updates as pages render.',
          },
          {
            icon: 'share',
            title: 'Save Locally or Share Eligible Files Privately',
            body: 'Download your original PDF back anytime, or send any eligible PDF up to 10 MB with an expiring, email-restricted link through Scribbleminds Shared files after signing in.',
            links: [{ label: 'Shared files', href: '/shared-files/' }],
          },
        ],
        howToHeading: 'How to Open and Print a PDF for Free',
        howToSteps: [
          'Drag and drop an unlocked PDF onto the blue dropzone above, or click Choose PDF to pick one from your device.',
          'Move between pages using Previous page, Next page, or the page number input, and adjust Zoom out or Zoom in (50%–250%).',
          'Click Print PDF to prepare up to 30 pages for your browser’s print dialog, or choose Download original PDF for full-resolution printing.',
          'Clear the selection when finished—your file stays entirely in local browser memory throughout.',
        ],
        artworkVariant: 'pdf-pages',
        faqsHeading: 'PDF Viewer FAQs',
        faqs: [
          {
            question: 'Can I open and read PDFs without installing an app?',
            answer: 'Yes. PDF Viewer decodes and displays pages directly inside modern desktop and mobile browsers, so you do not need to download desktop software or create an account.',
          },
          {
            question: 'Does viewing a PDF upload my document anywhere?',
            answer: 'No. Your PDF is read from local file input inside your browser tab via PDF.js, and nothing is transmitted to a remote server while viewing or printing.',
          },
          {
            question: 'Why cannot I select text or click links inside the preview?',
            answer: 'To keep local rendering predictable and safe, each page displays as a rendered canvas image rather than selectable text layers or live widgets, supporting embedded artwork up to 24 megapixels.',
          },
          {
            question: 'What are the page and print limits in PDF Viewer?',
            answer: 'You can open a single unlocked PDF weighing at most 20 MB and containing up to 100 pages. Browser printing renders up to 30 pages as print-ready page images; for longer files or native vector output, click Download original PDF and print from your system viewer.',
          },
          {
            question: 'What if my PDF asks for a password?',
            answer: 'Password-protected documents cannot open directly in the viewer. Remove the open password first using Unlock PDF, then load the unlocked copy here.',
          },
          {
            question: 'Can I edit, rotate, or split pages after inspecting a document?',
            answer: 'Yes. Switch to companion tools like Rotate PDF Pages, Split PDF, Extract PDF Pages, or Delete PDF Pages whenever you need to modify the document rather than just inspect it.',
          },
        ],
        relatedSlugs: ['merge-pdf', 'split-pdf', 'organize-pdf', 'rotate-pdf-pages', 'compress-pdf', 'pdf-converter'],
      },
    },
  },
});
