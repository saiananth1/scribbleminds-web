import { defineTool } from '../../types';
import { singlePdfLimits } from '../../pdf/limits';
import { copiesNote, pdfWorkspace, unlockedNote } from '../../pdf/tool-definitions';

const base = pdfWorkspace('crop', {
  title: 'Crop PDF Pages',
  description: 'Trim the visible borders of selected PDF pages with a live crop guide.',
  searchTerms: ['crop pdf', 'trim pdf margins', 'change pdf crop box'],
  limitations: [singlePdfLimits, unlockedNote, 'Cropping hides content outside the new visible area. Hidden content remains in the PDF.', 'Margins are measured as a percentage of each page’s visible width or height.', copiesNote, 'The output PDF can be up to 80 MB.'],
  instructions: ['Choose a PDF and select the pages to crop.', 'Enter the percentage to trim from each edge and inspect the crop guide.', 'Crop the selected pages and download the PDF.'],
});

export default defineTool({
  ...base,
  copy: {
    en: {
      ...base.copy.en,
      marketing: {
        subtitle: 'Trim excess white margins or frame specific areas on selected PDF pages using percentage controls and a live crop guide—free for guests directly in your browser without installing software.',
        trustBullets: [
          'Browser-local PDF cropping—zero file bytes leave your device',
          'Live dashed crop-guide overlay updates as you type percentages',
          'Works across Windows, Mac, Linux, iOS, and Android browsers',
        ],
        features: [
          {
            icon: 'crop',
            title: 'Trim Margins With a Live Visual Guide',
            body: 'Select any pages you want to frame, dial in top, right, bottom, and left percentages (up to 95%, keeping at least 5% width and height), and watch the dimmed crop mask adjust instantly.',
          },
          {
            icon: 'shield',
            title: 'Local Cropping Without Server Uploads',
            body: 'Preview rendering, live crop-box math, and final PDF generation happen inside your own browser tab via PDF.js and pdf-lib—your documents never travel to a remote server.',
          },
          {
            icon: 'devices',
            title: 'Crop PDFs on Desktop or Mobile Browsers',
            body: 'Adjust page borders right in Chrome, Safari, Firefox, or Edge on Windows, Mac, Linux, iOS, and Android without installing heavy desktop publishing software.',
          },
          {
            icon: 'layers',
            title: 'Transparent Limits & PDF Companion Tools',
            body: 'Accepts unlocked PDFs up to 20 MB and 100 pages (saved files up to 80 MB). Need to turn a sideways page before trimming, or export cropped pages as images?',
            links: [
              { label: 'Rotate PDF Pages', href: '/pdf-tools/rotate-pdf-pages/' },
              { label: 'Reorder PDF Pages', href: '/pdf-tools/organize-pdf/' },
              { label: 'PDF to JPG', href: '/pdf-tools/pdf-to-jpg/' },
              { label: 'Compress PDF', href: '/pdf-tools/compress-pdf/' },
            ],
          },
          {
            icon: 'sliders',
            title: 'Decimal Precision & Rotation-Aware Framing',
            body: 'Accepts whole or decimal percentages relative to each selected page’s displayed width and height, handles pre-rotated pages cleanly, and supports 50%–250% zoom for tight inspection.',
          },
          {
            icon: 'share',
            title: 'Fast Download or Recipient-Only Sharing',
            body: 'Save your cropped PDF immediately, or click Share privately on eligible files up to 10 MB to create an expiring link locked to one verified email address.',
            links: [{ label: 'Shared files', href: '/shared-files/' }],
          },
        ],
        howToHeading: 'How to Crop PDF Pages for Free',
        howToSteps: [
          'Drag an unlocked PDF onto the upload zone or click Choose PDF to load your document.',
          'Check the pages you want to trim (or use Select all), and preview a selected page to inspect its layout.',
          'Enter percentages to trim from the top, right, bottom, and left edges while checking the dashed live crop guide.',
          'Click Crop selected pages, then download your trimmed PDF or share it privately.',
        ],
        artworkVariant: 'pdf-pages',
        faqsHeading: 'Crop PDF Pages FAQs',
        faqs: [
          {
            question: 'How are crop margins calculated?',
            answer: 'Each top, right, bottom, and left number trims that percentage from the displayed width or height of every checked page (from 0% to 95%, leaving at least 5% vertically and horizontally).',
          },
          {
            question: 'Does cropping permanently delete hidden content outside the frame?',
            answer: 'No. PDF cropping updates each page’s CropBox so viewers only display the selected area, while underlying text or graphics outside the frame stay stored inside the PDF structure. Do not rely on PDF cropping alone to redact sensitive data.',
          },
          {
            question: 'Can I crop only specific pages instead of the whole file?',
            answer: 'Yes. Only the pages whose checkboxes are ticked receive the new crop margins; unchecked pages keep their original dimensions.',
          },
          {
            question: 'Why does the live crop guide only appear on checked pages?',
            answer: 'Because margins only apply to selected pages, the dashed preview mask activates when you are viewing a page that is checked and at least one margin is above 0%.',
          },
          {
            question: 'Does Crop PDF Pages upload my document to the cloud?',
            answer: 'No. Both the live canvas preview and the final PDF crop-box update execute locally in your browser without uploading any bytes during editing.',
          },
          {
            question: 'What file limits apply when cropping PDFs?',
            answer: 'Input files must be unlocked PDFs up to 20 MB and 100 pages, with exported files up to 80 MB. Decrypt protected documents with Unlock PDF first, and note that interactive forms, bookmarks, and digital signatures are not guaranteed to transfer.',
          },
        ],
        relatedSlugs: ['rotate-pdf-pages', 'organize-pdf', 'extract-pdf-pages', 'delete-pdf-pages', 'pdf-viewer', 'compress-pdf'],
      },
    },
  },
});
