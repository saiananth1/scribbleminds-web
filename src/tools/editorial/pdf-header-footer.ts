import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Add a Header or Footer to Every PDF Page',
      description: 'Add custom header and footer text to every PDF page. Preview both labels as you type and download the stamped PDF.',
    },
    marketing: {
      subtitle: 'Stamp a header at the top left, a footer at the bottom left, or both on every PDF page.',
      howToHeading: 'Add a header or footer to every page',
      howToSteps: [
        'Choose a PDF with Choose PDF.',
        'Enter up to 64 characters per label. Clear Header label for a footer-only stamp, or leave Footer label empty for a header only.',
        'Check the top and bottom margins in the live preview, then select Add Header/Footer and download the PDF.',
      ],
      features: [
        {
          icon: 'pen',
          title: 'Fixed header and footer positions',
          body: 'The header sits near the top left, and the footer near the bottom left. Both repeat on every page.',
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
          answer: 'On standard pages, the text starts 48 pt from the left edge. The header baseline sits 28 pt below the top and the footer baseline 28 pt above the bottom. The tool uses bold Helvetica up to 10 pt and reduces the margins and type size on small pages.',
        },
        {
          question: 'What happens when Header label is empty?',
          answer: 'If you enter a footer, only the footer is stamped. If both fields are empty, the tool adds DOC as the header.',
        },
        {
          question: 'Can each page carry a different number?',
          answer: 'The same labels repeat on every page. For sequential codes like DOC-0001, use Bates Numbering. For page numbers, use Number PDF Pages.',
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
