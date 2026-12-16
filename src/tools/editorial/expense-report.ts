import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Expense Report Builder — Printable Totals',
      description:
        'Turn a list of trip costs into a tidy printable expense report with per-line totals and a grand total in your currency.',
    },
    marketing: {
      subtitle:
        'Build a clean printable expense report from everyday trip costs, with each line totalled and a grand total ready for approval.',
      howToHeading: 'Build an expense report for approval',
      howToSteps: [
        'Enter your name or department in Employee / Department and your manager in Approver.',
        'List each cost on its own line in Line items (Description, Qty, Unit Cost), with the code set in Currency.',
        'Select Build Expense Report, then print or download the finished summary.',
      ],
      features: [
        {
          icon: 'file-text',
          title: 'Line totals done for you',
          body: 'Each line multiplies quantity by unit cost, so a three-night stay appears as one correct line total.',
        },
        {
          icon: 'check',
          title: 'Approval-ready header',
          body: 'Employee, approver, and date print at the top, so finance sees who spent what and who signed off.',
        },
        {
          icon: 'globe',
          title: 'Totals in your currency code',
          body: 'Set Currency once and every line and the grand total print in that code, uppercased automatically.',
        },
      ],
      faqsHeading: 'Expense report questions',
      faqs: [
        {
          question: 'What format do line items use?',
          answer:
            'Put each cost on its own line with a description, a quantity, and a unit cost. Blank lines are skipped, so spacing your entries for readability is harmless.',
        },
        {
          question: 'What happens if I leave a quantity or price blank?',
          answer:
            'A missing quantity counts as one and a missing price counts as zero, while negative values are treated as zero. A line with no description is labelled Item.',
        },
        {
          question: 'What does the finished report contain?',
          answer:
            'A plain-text summary lists every line with its total and ends in a grand total. Download the file, then print it or attach it to your reimbursement request.',
        },
        {
          question: 'Can I report in a currency other than USD?',
          answer:
            'Yes. Type any short code in Currency and totals print in that code. The code is uppercased for you, so lowercase entries still look tidy.',
        },
      ],
      relatedSlugs: ['invoice-generator', 'receipt-generator', 'purchase-order'],
    },
  },
};

export default editorial;
