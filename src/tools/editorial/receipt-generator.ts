import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Receipt Generator — Itemized Proof of Payment',
      description: 'Issue itemized payment receipts with merchant, payer, currency, and tax lines from Name | Qty | Unit Price rows.',
    },
    marketing: {
      subtitle: 'Record merchant and payer names, choose a currency and tax, and print or download a dated receipt for completed payments.',
      howToHeading: 'Issue a payment receipt',
      howToSteps: [
        'Enter Merchant / issuer, Paid by, Currency (USD initially), and Tax (%).',
        'List sold items in Items as Name | Qty | Unit Price, one per line.',
        'Select Generate Receipt, then print, save as PDF, or download the dated receipt text file.',
      ],
      features: [
        {
          icon: 'file-text',
          title: 'Dated receipt document',
          body: 'Builds a RECEIPT block with From, To, padded item rows, Subtotal, and TOTAL, stamped with the generation date.',
        },
        {
          icon: 'globe',
          title: 'Uppercase currency codes',
          body: 'Currency codes normalize to uppercase, so usd and Usd both print the same USD-style totals as USD.',
        },
        {
          icon: 'check',
          title: 'Tax line appears only when used',
          body: 'A 0% tax rate omits the Tax row entirely; any positive rate prints Tax with the rate between Subtotal and TOTAL.',
        },
      ],
      faqsHeading: 'Receipt Generator questions',
      faqs: [
        {
          question: 'What does the tool require before it runs?',
          answer: 'Add at least one Items line as Name | Qty | Unit Price. With no usable lines the run stops with a message asking for one line item, instead of writing an empty receipt.',
        },
        {
          question: 'How are quantity and price mistakes handled?',
          answer: 'Missing names become Item, missing quantities count as 1, missing prices count as 0, and negative numbers clamp to zero before the subtotal is summed.',
        },
        {
          question: 'How is this different from an invoice?',
          answer: 'A receipt documents money already received with merchant and payer names, while an invoice requests future payment. For hourly billing use the timesheet tool; for a quick priced bill use the bill generator.',
        },
      ],
      relatedSlugs: ['bill-generator', 'invoice-generator', 'quote-generator'],
    },
  },
};

export default editorial;
