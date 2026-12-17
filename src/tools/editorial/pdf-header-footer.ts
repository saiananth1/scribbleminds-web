import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Add a Header or Footer to PDF Pages',
      description: 'Add a header and footer to all or selected PDF pages. Preview both labels as you type and download the stamped PDF.',
    },
    marketing: {
      subtitle: 'Add a header, a footer, or both to the PDF pages you choose.',
      howToHeading: 'Add a header or footer to a PDF',
      howToSteps: [
        'Choose your PDF.',
        'Enter up to 64 characters in Header or Footer. Use Style to set the size, color, weight, and edge spacing.',
        'Choose pages under Apply to, check the preview, then select Add Header/Footer and download the PDF.',
      ],
      features: [
        {
          icon: 'pen',
          title: 'Align each label independently',
          body: 'The header stays at the top of each page and the footer stays at the bottom. Align each one to the left, center, or right.',
        },
        {
          icon: 'sliders',
          title: 'Use either label on its own',
          body: 'Leave one field blank to stamp only the other label. With both fields empty, the tool adds DOC as the header.',
        },
        {
          icon: 'eye',
          title: 'Check overlap before sharing',
          body: 'The stamps sit over the existing pages. Use the preview to check for overlap with letterheads or existing footers.',
        },
      ],
      faqsHeading: 'PDF header and footer questions',
      faqs: [
        {
          question: 'Where do the labels land?',
          answer: 'By default the header starts 48 pt from the left edge with its baseline 28 pt below the top, and the footer starts 48 pt from the left with its baseline 28 pt above the bottom. Open Style under either field to adjust its distance from the edge.',
        },
        {
          question: 'What happens if I leave the header empty?',
          answer: 'If you enter a footer, only the footer is stamped. If both fields are empty, the tool adds DOC as the header.',
        },
        {
          question: 'Can each page carry a different number?',
          answer: 'The same labels repeat on the selected pages. For sequential codes like DOC-0001, use Bates Numbering. For page numbers, use Number PDF Pages.',
        },
        {
          question: 'Which files are refused?',
          answer: 'Anything that is not an unlocked PDF, such as a text file renamed to .pdf, is refused with a notice naming the file. Unlock a password-protected PDF first, then stamp it.',
        },
      ],
      relatedSlugs: ['pdf-bates', 'number-pdf-pages', 'watermark-pdf'],
    },
  },
};

export default editorial;
