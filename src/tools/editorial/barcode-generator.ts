import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Code 128B Barcode — SVG Labels & SKUs',
      description: 'Encode ASCII SKUs and serials into Code 128B vector barcodes with automatic checksums, fixed print-ready drawing, and SVG download.',
    },
    marketing: {
      subtitle: 'Type a label or serial into Barcode text, generate a Code 128B symbol with checksum, and download the vector SVG.',
      howToHeading: 'Generate a Code 128B barcode',
      howToSteps: [
        'Enter the SKU or serial in Barcode text (ASCII), up to 64 characters.',
        'Select Generate Barcode to compute the checksum and preview the symbol.',
        'Download the .svg file, whose filename replaces spaces and symbols with underscores.',
      ],
      features: [
        {
          icon: 'check',
          title: 'Automatic checksum digit',
          body: 'Computes (Start B + value × position) mod 103, so A12 resolves to checksum 19 without manual lookup tables.',
        },
        {
          icon: 'eye',
          title: 'Width grows with content',
          body: 'A12 renders 68 modules at 168 px wide while WIDGET-SKU-8842-X spans 222 modules at 476 px; bars never shrink.',
        },
        {
          icon: 'info',
          title: 'Strict printable-ASCII gate',
          body: 'Accepts characters 32 through 127 only, so accented letters, emoji, and tabs stop with a clear message before any drawing.',
        },
      ],
      faqsHeading: 'Barcode Generator questions',
      faqs: [
        {
          question: 'What happens if I submit an empty field?',
          answer: 'A fully empty field encodes the default SCRIBBLEMINDS-2026 so you can preview the layout, while whitespace-only input stops with a message asking for text or digits. Check the result line to see which case you hit.',
        },
        {
          question: 'Why is my download filename different from my text?',
          answer: 'Spaces and symbols become underscores, so HELLO WORLD downloads as barcode-generator-HELLO_WORLD.svg. The human-readable label printed under the bars keeps the original spacing.',
        },
        {
          question: 'Can I make EAN-13 or UPC-A retail codes here?',
          answer: 'No. This tool draws Code 128B Start B symbols only, which suit internal labels and serials. For checkout packaging use the dedicated retail tools, which compute GS1 check digits automatically.',
        },
      ],
      relatedSlugs: ['ean-barcode', 'upc-barcode', 'qr-generator'],
    },
  },
};

export default editorial;
