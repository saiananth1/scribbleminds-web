import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Packing Slip Builder — Printable Dispatch List',
      description:
        'Build a dated packing slip from Shipper, Recipient, and Item | Qty | Ref Price lines with quantity totals for warehouse dispatch.',
    },
    marketing: {
      subtitle:
        'Enter shipper and recipient details, list packed quantities line by line, and print a clean dispatch slip for every box.',
      howToHeading: 'Build a warehouse packing slip',
      howToSteps: [
        'Enter the Shipper and Recipient names for the dispatch.',
        'List each packed line in Packed items (Item, Qty, Ref Price) as Name | Qty | Ref Price, one per line.',
        'Select Build Packing Slip, then print or download the dated dispatch document.',
      ],
      features: [
        {
          icon: 'file-text',
          title: 'Dated dispatch document',
          body: 'Builds a PACKING SLIP block with Issuer, Recipient, padded item rows, Total Units, and the generation date.',
        },
        {
          icon: 'check',
          title: 'Quantities print, prices stay out',
          body: 'Reference prices are accepted in each row but never printed, so the slip shows names with quantities and a Total Units line.',
        },
        {
          icon: 'sliders',
          title: 'Forgiving line entry',
          body: 'Blank rows are skipped before the document builds, so stray line breaks never create empty rows.',
        },
      ],
      faqsHeading: 'Packing slip questions',
      faqs: [
        {
          question: 'How do I format the packed item lines?',
          answer:
            'Type one line per product as Name | Qty | Ref Price. Blank rows are skipped before the slip builds.',
        },
        {
          question: 'What happens when name or quantity details are missing?',
          answer:
            'A missing name prints as Item and a missing quantity counts as one. Negative numbers reset to zero before totals are summed.',
        },
        {
          question: 'What does Total Units mean on the finished slip?',
          answer:
            'Total Units sums every quantity across all lines. It answers how many pieces ship, while the header count reports how many distinct lines were listed.',
        },
        {
          question: 'How is a packing slip different from a purchase order?',
          answer:
            'A packing slip confirms dispatched quantities with Shipper and Recipient names and prints no money totals. A purchase order records Buyer, Supplier, and Currency and prints priced totals for ordering.',
        },
      ],
      relatedSlugs: ['purchase-order', 'expense-report', 'proforma-invoice'],
    },
  },
};

export default editorial;
