import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'QR Generator — Text & URL Codes as SVG',
      description: 'Turn any text or link into a scannable QR code with instant SVG and plain-text downloads, sized automatically across versions 1 to 9.',
    },
    marketing: {
      subtitle: 'Paste text or a link into Input text to build a QR code, then download the SVG image or the exact payload text.',
      howToHeading: 'Make a QR code from text or a link',
      howToSteps: [
        'Paste or type the payload into Input text.',
        'Select QR Generator to render the code and read its size and version line.',
        'Download qr-code.svg for print or qr-code.txt to reuse the exact payload.',
      ],
      features: [
        {
          icon: 'grid',
          title: 'Automatic version sizing',
          body: 'Picks versions 1 through 9 by UTF-8 byte length, so short links stay compact and longer text steps up, up to 180 bytes.',
        },
        {
          icon: 'download',
          title: 'Matching SVG and text downloads',
          body: 'Every code downloads as qr-code.svg plus qr-code.txt holding the exact encoded payload for records or reprints.',
        },
        {
          icon: 'info',
          title: 'Empty and oversize inputs stop early',
          body: 'Blank input asks for text or a URL, and payloads over 180 UTF-8 bytes are refused with a shorten-or-split message.',
        },
      ],
      faqsHeading: 'QR Generator questions',
      faqs: [
        {
          question: 'What happens when my text is too long for a QR code?',
          answer: 'Payloads over 180 UTF-8 bytes are refused with a message to shorten the text or split it across codes. Emoji and accented characters use multiple bytes each, so they fill the budget faster than plain ASCII.',
        },
        {
          question: 'What do the size and version in the result line mean?',
          answer: 'The result names the symbol size and QR version, such as 29×29 at version 3, and previews the first 120 characters of the encoded payload before offering both downloads.',
        },
        {
          question: 'Which download should I use for printing?',
          answer: 'Use qr-code.svg for print and signage because vector modules stay sharp at any size; use qr-code.txt when you need the exact payload text for records or reprints.',
        },
      ],
      relatedSlugs: ['qr', 'wifi-qr', 'vcard-qr'],
    },
  },
};

export default editorial;
