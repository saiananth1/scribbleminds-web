import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'QR Code Generator — SVG Vector & Text Export',
      description: 'Turn any URL or text up to 180 UTF-8 bytes into a scannable Level-M SVG QR code with a quiet zone and matching payload file.',
    },
    marketing: {
      subtitle: 'Paste a web link or short text string to generate vector SVG markup and download a crisp QR code with its text file.',
      howToHeading: 'Create and verify a QR code',
      howToSteps: [
        'Paste your URL or message into Input text.',
        'Review the live output or select QR Generator to encode the trimmed text.',
        'Select Copy output for inline SVG markup or download qr-code.svg and qr-code.txt.',
      ],
      features: [
        {
          icon: 'grid',
          title: 'Error-correction level M',
          body: 'Uses ECC medium across QR versions 1 to 9, balancing symbol density with reliable phone-camera scanning.',
        },
        {
          icon: 'file-text',
          title: 'Vector SVG with quiet zone',
          body: 'Draws a crisp 4-module white margin around dark modules so printed labels and screen previews scan cleanly.',
        },
        {
          icon: 'check',
          title: 'Payload check file included',
          body: 'Generates qr-code.txt beside qr-code.svg so you can verify trimmed characters before printing or sharing.',
        },
      ],
      faqsHeading: 'QR Generator questions',
      faqs: [
        {
          question: 'How much text fits inside one QR code?',
          answer: 'The encoder supports up to 180 UTF-8 bytes at ECC level M (versions 1 through 9). Plain ASCII characters use 1 byte each, while accented letters and emoji use 2 to 4 bytes.',
        },
        {
          question: 'Why were spaces at the start or end of my text removed?',
          answer: 'Leading and trailing whitespace in Input text is trimmed before encoding so accidental line breaks or spaces do not inflate the QR version or break a URL.',
        },
        {
          question: 'Can I customize colors or download a PNG file?',
          answer: 'This generator outputs fixed #051c2c modules on a #ffffff background in vector SVG (qr-code.svg) plus qr-code.txt. Edit the SVG attributes or convert the SVG if you need a raster PNG.',
        },
      ],
      relatedSlugs: ['wifi-qr', 'vcard-qr', 'qr-scanner'],
    },
  },
};

export default editorial;
