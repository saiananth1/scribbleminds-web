import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Build Itemized Purchase Orders for Suppliers',
      description: 'Assemble a dated purchase order with buyer, supplier, and currency headers plus Item | Qty | Unit Price lines that total automatically.',
    },
    marketing: {
      subtitle: 'Enter your buyer and supplier names, list ordered items with quantities and prices, and print a dated purchase order.',
      howToHeading: 'Build a purchase order',
      howToSteps: [
        'Enter Buyer, Supplier, and Currency (USD initially).',
        'List each purchase in Order lines (Item, Qty, Unit Price) as Item | Qty | Unit Price, one per line.',
        'Select Build Purchase Order, then print or download the dated document.',
      ],
      features: [
        {
          icon: 'file-text',
          title: 'Dated order document',
          body: 'Builds a PURCHASE ORDER block with buyer, supplier, padded item rows, and a TOTAL stamped with the current date.',
        },
        {
          icon: 'globe',
          title: 'Uppercase currency codes',
          body: 'Currency codes normalize to uppercase, so usd and Usd print the same USD-style totals as USD.',
        },
        {
          icon: 'check',
          title: 'Forgiving line entry',
          body: 'Blank lines are skipped, missing names become Item, missing quantities count as 1, and missing prices count as 0.',
        },
      ],
      faqsHeading: 'Purchase Order questions',
      faqs: [
        {
          question: 'What happens to blank lines or incomplete rows?',
          answer: 'Blank lines are skipped, so they never appear in the document or the item count. A row with only a name still counts as one item with quantity 1 and price 0.',
        },
        {
          question: 'How are quantities and prices handled?',
          answer: 'Quantities default to 1 and prices default to 0 when omitted, and negative entries count as zero. Each line total multiplies quantity by unit price before the document sums the TOTAL.',
        },
        {
          question: 'What does the finished document contain?',
          answer: 'The document opens with a PURCHASE ORDER heading plus the current date, buyer, and supplier. Each ordered line follows with its line total, closing with one TOTAL in your chosen currency.',
        },
        {
          question: 'How is a purchase order different from a proforma invoice?',
          answer: 'A purchase order is sent by the buyer to request goods from a supplier, while a proforma invoice comes from the seller before shipment. For warehouse dispatch lists use the packing slip, which counts units instead of money.',
        },
      ],
      relatedSlugs: ['proforma-invoice', 'packing-slip', 'quote-generator'],
    },
  },
};

export default editorial;
