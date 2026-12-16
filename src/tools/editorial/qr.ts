import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'QR Code Generator — Links & Text to SVG',
      description:
        'Turn any link or short message into a scannable QR code with crisp SVG and plain-text downloads, sized automatically for reliable phone scanning.',
    },
    marketing: {
      subtitle:
        'Paste a link or short note into Input text to build a scannable code, then keep the vector file for print and the text file for reprints.',
      howToHeading: 'Make a QR code from a link or message',
      howToSteps: [
        'Paste or type the link or message into Input text.',
        'Select QR Code Generator to render the code and show the result line.',
        'Use the SVG download for print and the text download to reuse the exact wording.',
      ],
      features: [
        {
          icon: 'share',
          title: 'Links and plain notes in one box',
          body: 'One Input text box encodes website links and short notes for signs, menus, and handouts.',
        },
        {
          icon: 'download',
          title: 'Vector file plus exact wording',
          body: 'Every result offers a sharp vector image for print and a plain-text copy that preserves the wording for reprints.',
        },
        {
          icon: 'check',
          title: 'Blank and oversized entries stop early',
          body: 'Empty boxes and payloads past the ceiling are refused before rendering, with guidance to add content or shorten the text.',
        },
      ],
      faqsHeading: 'QR Code Generator questions',
      faqs: [
        {
          question: 'What can I put into Input text?',
          answer:
            'Any website link or short message works, and surrounding spaces are ignored before encoding. Leaving the box empty builds nothing and asks for content instead.',
        },
        {
          question: 'What happens when my message is too long?',
          answer:
            'Entries past the size ceiling are refused before rendering. Accented characters and emoji use several bytes each, so they fill the allowance faster than plain letters. Shorten the message or split it across codes.',
        },
        {
          question: 'Which download should I keep?',
          answer:
            'Keep the SVG image for stickers, menus, and signs because vector shapes stay sharp when enlarged. Keep the plain-text copy for archives or reprints of the exact wording.',
        },
      ],
      relatedSlugs: ['qr-generator', 'wifi-qr', 'vcard-qr'],
    },
  },
};

export default editorial;
