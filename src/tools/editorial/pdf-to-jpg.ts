import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    marketing: {
      subtitle: 'Save a page for an email, slide, or upload form. Each JPG shows the page’s text, layout, and graphics together on white.',
      howToHeading: 'Save selected pages as images',
      howToSteps: [
        'Choose an unlocked PDF up to 20 MB and 100 pages with Choose PDF.',
        'Enter page numbers or ranges in Pages to export, such as 1, 3–5. Leave the field blank for a PDF of up to 30 pages.',
        'Select Convert to JPG, then download an individual image or all the results as a ZIP.',
      ],
      features: [
        {
          icon: 'eye',
          title: 'Check that the output is large enough',
          body: 'Pages render on white at 2× scale, about 144 dpi, capped at 4,000 px per side. A US Letter page becomes 1,224 × 1,584 px.',
        },
        {
          icon: 'sliders',
          title: 'Export one page or thirty',
          body: 'Leave Pages to export blank for documents up to 30 pages, or type ranges like 1, 3–5. Each extra run handles the next batch.',
        },
        {
          icon: 'info',
          title: 'JPG keeps photos small',
          body: 'Fixed quality 92 suits photo-heavy pages. For crisp tables and diagrams, render the same pages with PDF to PNG instead.',
        },
      ],
      faqsHeading: 'PDF to JPG questions',
      faqs: [
        {
          question: 'How do I export a PDF with more than 30 pages?',
          answer: 'Enter a range such as 1–30, then export a new range such as 31–60. Each run can save up to 30 pages and 80 MB of images from a source PDF of up to 100 pages and 20 MB.',
        },
        {
          question: 'Can I select and copy text from the resulting JPG?',
          answer: 'No. The JPG contains pixels, so the text cannot be searched or copied. Keep the source PDF for searching and copying text if it has a text layer.',
        },
        {
          question: 'Can I adjust JPG quality or keep a transparent background?',
          answer: 'No. The converter uses a fixed JPEG quality of 92 and a white background. PDF to PNG saves the same white-backed rendering with lossless encoding.',
        },
        {
          question: 'What do repeated or out-of-order pages do?',
          answer: 'Each page exports once even if you type it twice, in the order you enter the numbers. Numbers outside 1 to the page count stop the run with a notice naming the valid range.',
        },
      ],
      relatedSlugs: ['pdf-to-png', 'extract-pdf-images', 'pdf-to-text'],
    },
  },
};

export default editorial;
