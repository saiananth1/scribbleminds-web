import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Price Quote Generator — Itemized Estimates',
      description:
        'Build itemized price quotes with business and client names, currency codes, and tax lines from Name | Qty | Unit Price rows.',
    },
    marketing: {
      subtitle:
        'Enter your business and client names, list priced line items, and print or download a dated quote with totals.',
      howToHeading: 'Build a price quote',
      howToSteps: [
        'Enter Your business name, Client / customer, Currency code (USD initially), and Tax (%).',
        'List priced work in Line items (`Name | Qty | Unit Price`), one item per line.',
        'Select Generate Quote, then print, save as PDF, or download the dated quote text file.',
      ],
      features: [
        {
          icon: 'file-text',
          title: 'Dated QUOTE document',
          body: 'Builds a QUOTE block with From, To, item rows, Subtotal, and TOTAL, stamped with the generation date.',
        },
        {
          icon: 'globe',
          title: 'Uppercase currency codes',
          body: 'Currency codes normalize to uppercase, so typed codes print uniform totals beside every line and the grand total.',
        },
        {
          icon: 'check',
          title: 'Tax line appears only when used',
          body: 'A zero tax rate omits the Tax row entirely; a positive rate prints Tax with the rate between Subtotal and TOTAL.',
        },
      ],
      faqsHeading: 'Price Quote Generator questions',
      faqs: [
        {
          question: 'What does the tool require before it runs?',
          answer:
            'Add at least one Line items row as Name | Qty | Unit Price. With no usable rows the run stops with a message asking for one line item, instead of writing an empty quote.',
        },
        {
          question: 'How are quantity and price mistakes handled?',
          answer:
            'Missing names become Item, missing quantities count as 1, missing prices count as 0, and negative numbers reset to zero before the subtotal is summed.',
        },
        {
          question: 'How is a quote different from an invoice or receipt?',
          answer:
            'A quote states proposed prices before work starts, while an invoice requests payment and a receipt confirms payment already made. Send the quote first, then bill with the invoice generator once the client accepts.',
        },
      ],
      relatedSlugs: ['invoice-generator', 'receipt-generator', 'purchase-order'],
    },
  },
};

export default editorial;
