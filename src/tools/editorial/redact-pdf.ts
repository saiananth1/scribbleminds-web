import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Redact PDF — Burn Out Names & Numbers',
      description: 'Draw boxes over names, numbers, and signatures on an unlocked PDF up to 10 MB and 30 pages, then export a copy where marked text is gone, not hidden.',
    },
    marketing: {
      subtitle: 'Box a name or number on any page and export a copy built from page pictures, where nothing under a box can be copied.',
      howToHeading: 'Black out text and verify the copy',
      howToSteps: [
        'Select Choose PDF to open one unlocked PDF up to 10 MB and 30 pages.',
        'Select Draw boxes and drag over each name, number, or signature — or open Enter coordinates instead and type Left, Top, Width, and Height percentages, then Add redaction area.',
        'Use Copy area 1 to every page for headers and footers, open Review all marks to jump to each area, then select Apply redactions.',
        'Download the file ending in -redacted.pdf, reopen it, and search for the removed words before sending.',
      ],
      features: [
        {
          icon: 'shield',
          title: 'Gone, not hidden',
          body: 'Applying rebuilds every page as a picture with your areas burned in black, so marked text cannot be searched, selected, or copied out.',
        },
        {
          icon: 'sliders',
          title: 'Draw or type each box',
          body: 'Drag a box over the zoomable preview or type Left, Top, Width, and Height percentages, with Review all marks jumping to each entry.',
        },
        {
          icon: 'eye',
          title: 'Check before sending',
          body: 'Reopen the download, search for removed names, and scan headers, footers, stamps, and form fields at high zoom.',
        },
      ],
      faqsHeading: 'Redact PDF questions',
      faqs: [
        {
          question: 'What is the difference between covering text and redacting it?',
          answer: 'A black rectangle drawn in an editor only hides text visually: the words stay in the file and can still be searched or copied. Redaction here rebuilds every page as an image with your areas burned in, so the marked text is not in the exported file at all.',
        },
        {
          question: 'Does anything outside my boxes stay selectable?',
          answer: 'No. Every page, including pages with no marks, exports as a picture at up to 144 dpi, so no text anywhere in the copy can be selected or searched. Metadata, bookmarks, attachments, comments, links, form fields, and signatures are discarded too — keep the original for editing.',
        },
        {
          question: 'What are the file, page, and area limits?',
          answer: 'One unlocked PDF up to 10 MB and 30 pages, with up to 100 redaction areas in total. Each area must cover at least 0.1% of the page, and at least one area is required before Apply redactions runs.',
        },
        {
          question: 'Can the tool find every copy of a name for me?',
          answer: 'No — there is no text search, so boxes are drawn or typed by position. Use Copy area 1 to every page when the detail repeats in a header or footer, then open Review all marks and use Go to on each entry to confirm none were missed.',
        },
      ],
      relatedSlugs: ['edit-pdf', 'crop-pdf-pages', 'unlock-pdf'],
    },
  },
};

export default editorial;
