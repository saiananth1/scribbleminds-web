import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Simple Bill Generator — Totals With Tax',
      description: 'Turn Name | Qty | Unit Price lines into a bill with subtotal, configurable tax percentage, grand total, and a text download.',
    },
    marketing: {
      subtitle: 'Write one line per item with quantity and price, apply a tax rate, and read the subtotal, tax, and total immediately.',
      howToHeading: 'Build an itemized bill',
      howToSteps: [
        'Add each product in Line items as Name | Qty | Unit Price, such as Tissue box | 2 | 4.50.',
        'Set the percentage in Tax rate (%), which starts at 8.',
        'Select Simple Bill Generator to review Subtotal, Tax, and TOTAL, then download bill.txt.',
      ],
      features: [
        {
          icon: 'sliders',
          title: 'Tax applied after subtotal',
          body: 'Sums quantity × price across lines first, then applies Tax rate (%), so 2 × 4.50 at 8% totals USD 9.72.',
        },
        {
          icon: 'check',
          title: 'Forgiving line parsing',
          body: 'A missing name becomes Item, a missing quantity counts as 1, a missing price counts as 0, and negatives clamp to zero.',
        },
        {
          icon: 'file-text',
          title: 'One-file bill record',
          body: 'Produces a BILL text block with padded rows plus Subtotal, Tax with one-decimal rate, and TOTAL for filing.',
        },
      ],
      faqsHeading: 'Simple Bill Generator questions',
      faqs: [
        {
          question: 'How is the tax line calculated?',
          answer: 'Tax equals the subtotal multiplied by Tax rate (%) divided by 100, with the rate shown to one decimal. At the default 8%, a USD 9.00 subtotal adds USD 0.72 of tax.',
        },
        {
          question: 'What happens with an empty bill?',
          answer: 'Blank lines are skipped, but unlike the receipt tool an empty run still writes a BILL with USD 0.00 totals. Add at least one priced line before downloading.',
        },
        {
          question: 'How do I document hourly work instead?',
          answer: 'This bill has no rate-per-hour math. List timesheet rows as Task | hours with a single hourly rate in the invoice-hours tool instead.',
        },
      ],
      relatedSlugs: ['receipt-generator', 'invoice-hours', 'invoice-generator'],
    },
  },
};

export default editorial;
