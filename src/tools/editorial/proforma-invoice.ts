import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Proforma Invoice Builder — Pre-Shipment Quote',
      description: 'Draft a preliminary proforma invoice from seller, buyer, and item lines, with line totals, a grand total, and a dated text download.',
    },
    marketing: {
      subtitle: 'Enter seller and buyer names, list quoted goods with quantities and prices, and produce a dated proforma total for approval before shipment.',
      howToHeading: 'Draft a pre-shipment proforma',
      howToSteps: [
        'Enter the exporter name in Seller and the importer name in Buyer, with the currency code in Currency.',
        'List each quoted good in Line items (Description, Qty, Price) as Description | Qty | Price, one row per line.',
        'Select Build Proforma to read the item count and TOTAL, then download or print the formatted document.',
      ],
      features: [
        {
          icon: 'file-text',
          title: 'Quote totals stay clearly preliminary',
          body: 'The header reads PROFORMA INVOICE with the date, so buyers and customs see a quote rather than a payable invoice.',
        },
        {
          icon: 'sliders',
          title: 'Forgiving line entry',
          body: 'A missing name becomes Item, a missing quantity counts as 1, a missing price counts as 0, and negatives reset to zero.',
        },
        {
          icon: 'check',
          title: 'Dated record with item count',
          body: 'Each run reports the item count in the headline and writes a dated document with padded rows plus a TOTAL line.',
        },
      ],
      faqsHeading: 'Proforma Invoice Generator questions',
      faqs: [
        {
          question: 'Does a proforma invoice ask the buyer to pay?',
          answer: 'No. The document is a preliminary quote prepared before shipment, so buyers treat it as an estimate rather than a demand for payment. Issue a final commercial invoice once terms are agreed.',
        },
        {
          question: 'What happens to blank rows or incomplete lines?',
          answer: 'Blank rows are skipped entirely. A line without a name becomes Item, a missing quantity counts as 1, and a missing price counts as 0. Negative quantities and prices reset to zero before the total.',
        },
        {
          question: 'Which currency appears on the document?',
          answer: 'Whatever code you enter in Currency, uppercased on every row and the TOTAL line. It starts as USD, so change it before building when quoting in another currency.',
        },
        {
          question: 'How is the TOTAL calculated?',
          answer: 'Each line multiplies quantity by price, and the TOTAL sums every line. Listing four crates at 120 plus two pallets at 85 gives a 650 total in the chosen currency.',
        },
      ],
      relatedSlugs: ['purchase-order', 'invoice-generator', 'quote-generator'],
    },
  },
};

export default editorial;
