import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Code 128B Barcode Generator — Vector SVG Labels',
      description: 'Encode up to 64 printable ASCII characters into a Code 128B SVG barcode with automatic Mod-103 checksum, quiet zones, and text label.',
    },
    marketing: {
      subtitle: 'Enter an SKU, serial number, or printable ASCII label to generate a crisp Code 128B vector SVG with checksum.',
      howToHeading: 'Generate a Code 128B SVG barcode',
      howToSteps: [
        'Enter up to 64 printable ASCII characters into Barcode text (ASCII).',
        'Review the live preview or select Generate Barcode to compute the Mod-103 checksum.',
        'Select Download for the .svg file or Copy output for inline SVG markup.',
      ],
      features: [
        {
          icon: 'check',
          title: 'Automatic Mod-103 checksum',
          body: 'Computes Start B plus position-weighted character values modulo 103 before appending the 13-module stop pattern.',
        },
        {
          icon: 'sliders',
          title: 'Built-in 16 px quiet zones',
          body: 'Adds white margins around 2 px bars inside a 114 px tall SVG with a centered monospace text label.',
        },
        {
          icon: 'file-text',
          title: 'Safe filename sanitization',
          body: 'Converts spaces and non-alphanumeric runs in the download filename to underscores while encoding your trimmed ASCII text.',
        },
      ],
      faqsHeading: 'Code 128B Barcode questions',
      faqs: [
        {
          question: 'Why did an accented letter or tab trigger an error?',
          answer: 'Code 128B supports only printable ASCII characters from code 32 (space) through 127. Accented letters, tabs, line breaks, and emoji fall outside that range and must be replaced.',
        },
        {
          question: 'Why does leaving the field empty generate SCRIBBLEMINDS-2026?',
          answer: 'A completely empty input falls back to SCRIBBLEMINDS-2026 so you see a working preview immediately, whereas typing only spaces stops with Enter text or digits to encode.',
        },
        {
          question: 'Can I set a fixed width or export a PNG image?',
          answer: 'The generator exports vector SVG only, with width scaling by string length (modules × 2 + 32 px). Scale the SVG proportionally in label software without losing sharp edges.',
        },
      ],
      relatedSlugs: ['ean-barcode', 'upc-barcode', 'qr-generator'],
    },
  },
};

export default editorial;
