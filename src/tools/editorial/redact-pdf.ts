import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Redact PDF — Strip Text & Export Page Images',
      description: 'Black out names, numbers, and signatures on unlocked PDFs up to 30 pages. Rebuilds every page as an image so redacted text cannot be copied.',
    },
    marketing: {
      subtitle: 'Draw black boxes or enter percentage coordinates to burn sensitive details out of a PDF by rebuilding pages as images.',
      howToHeading: 'Mark areas and rebuild pages',
      howToSteps: [
        'Select Choose PDF to open an unlocked PDF up to 10 MB and 30 pages.',
        'Select Draw boxes to drag over private text, or open Enter coordinates instead to add Left, Top, Width, and Height percentages from the top-left corner.',
        'Use Same box on every page for repeating headers, check Review all marks, then select Apply redactions and Download PDF.',
      ],
      features: [
        {
          icon: 'shield',
          title: 'Rebuilds pages as flat images',
          body: 'Burns black boxes into rendered page images up to 144 dpi so removed text, metadata, bookmarks, and attachments never enter the download.',
        },
        {
          icon: 'crop',
          title: 'Draw or enter exact coordinates',
          body: 'Drag boxes directly on the preview or enter Left, Top, Width, and Height percentages, each at least 0.1% of the page.',
        },
        {
          icon: 'eye',
          title: 'Repeat and audit every mark',
          body: 'Copy any box across all pages in one click and jump straight to each area inside Review all marks before exporting.',
        },
      ],
      faqsHeading: 'Redact PDF questions',
      faqs: [
        {
          question: 'Why is text outside the black boxes no longer selectable?',
          answer: 'Apply redactions renders every page—marked or unmarked—into an image at 2× scale (up to 4,000 px per side and 16 megapixels), so the exported file contains no text layer anywhere. Keep the original PDF when you still need searchable text.',
        },
        {
          question: 'Does redacting also remove metadata, links, and attachments?',
          answer: 'Yes. The downloaded -redacted.pdf is constructed from scratch from those page images, dropping document properties, attachments, bookmarks, comments, clickable links, interactive form fields, and signatures.',
        },
        {
          question: 'Can Redact PDF find and black out a word automatically across every page?',
          answer: 'No. Areas are placed by dragging on the preview or entering top-left percentage coordinates. Use Same box on every page when an address or ID sits in the same header or footer spot, and inspect pages where positions shift.',
        },
        {
          question: 'What are the page, file size, and redaction-area limits?',
          answer: 'Open one unlocked PDF up to 10 MB and 30 pages, and mark between 1 and 100 redaction areas total. Copying an area to every page cancels before adding anything if it would exceed 100 marks.',
        },
      ],
      relatedSlugs: ['edit-pdf', 'unlock-pdf', 'compress-pdf'],
    },
  },
};

export default editorial;
