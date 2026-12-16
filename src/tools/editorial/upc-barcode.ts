import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'UPC-A Barcode Generator — Retail SVG Codes',
      description: 'Enter your product digits to get a scannable UPC-A retail barcode with the check digit computed automatically, drawn as vector SVG for labels.',
    },
    marketing: {
      subtitle: 'Enter your product code digits, generate the UPC-A symbol with its check digit, and download the vector SVG for packaging.',
      howToHeading: 'Generate a UPC-A barcode',
      howToSteps: [
        'Type the product digits into First 11 digits (check digit auto-computed). Spaces and dashes are ignored.',
        'Select Generate UPC-A to compute the check digit and preview the symbol with the readable digits below.',
        'Download the SVG file for packaging or shelf labels.',
      ],
      features: [
        {
          icon: 'check',
          title: 'Automatic check digit',
          body: 'Appends the GS1 check digit to your product digits, so a market-stall jar gets a complete code without lookup tables.',
        },
        {
          icon: 'eye',
          title: 'Print-ready vector drawing',
          body: 'Draws the authentic bar pattern with the full code printed beneath, ready for packaging and shelf labels.',
        },
        {
          icon: 'shield',
          title: 'Digit-only gate',
          body: 'Keeps only digits and uses the leading block, so short entries pause for more digits instead of drawing a broken symbol.',
        },
      ],
      faqsHeading: 'UPC-A barcode questions',
      faqs: [
        {
          question: 'Do I type the final check digit myself?',
          answer: 'No. Enter the product digits and the tool appends the check digit for you. A pasted full code still works because only the leading digits are kept and the final digit is recomputed.',
        },
        {
          question: 'What happens to spaces, dashes, or letters I paste in?',
          answer: 'Anything that is not a digit is dropped before encoding, so codes copied with separators still resolve. If too few digits remain, the run pauses and asks for the missing digits.',
        },
        {
          question: 'What are the digits printed under the bars for?',
          answer: 'They let staff key the code by hand when a scanner cannot read the package. They always match the encoded data, including the computed check digit.',
        },
        {
          question: 'Can this make EAN-13 codes for international retail?',
          answer: 'No. This tool draws UPC-A symbols for North American packaging. For international barcodes use the EAN-13 generator, and for letter-based serials use the general barcode tool.',
        },
      ],
      relatedSlugs: ['ean-barcode', 'barcode-generator', 'qr-generator'],
    },
  },
};

export default editorial;
