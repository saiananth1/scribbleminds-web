import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Timesheet to Invoice — Hours × Rate Builder',
      description: 'Convert task | hours lines and a single hourly rate into an itemized dollar invoice with total due, clipboard copy, and .txt download.',
    },
    marketing: {
      subtitle: 'Paste task and hour lines, enter one hourly rate and a client name, and export a formatted plain-text invoice.',
      howToHeading: 'Turn logged hours into an invoice',
      howToSteps: [
        'Enter each task as Task | Hours on its own line in Line items, then select Timesheet to Invoice.',
        'Open the workspace to set Client name and adjust Hourly rate ($).',
        'Check TOTAL DUE in the preview, then select Copy output or Download for invoice-hours.txt.',
      ],
      features: [
        {
          icon: 'sliders',
          title: 'Flexible pipe-separated rows',
          body: 'Reads Task | Hours lines and falls back to the label Work whenever you paste a bare number of hours.',
        },
        {
          icon: 'file-text',
          title: 'Fixed-width plain-text summary',
          body: 'Aligns every task, hour count, hourly rate, and line total with the current UTC date for email or invoice-hours.txt.',
        },
      ],
      faqsHeading: 'Timesheet to Invoice questions',
      faqs: [
        {
          question: 'What happens if a line does not include a pipe symbol?',
          answer: 'If a line has no pipe (|) separator, the tool labels the row Work and parses the entire line as hours. Non-numeric or negative hour entries default to 0.',
        },
        {
          question: 'Can I add sales tax, mixed hourly rates, or another currency?',
          answer: 'Timesheet to Invoice applies one dollar ($) hourly rate across all rows with no tax field. Use Invoice Generator when you need custom currency codes, mixed unit prices, tax percentage, or PDF printing.',
        },
        {
          question: 'What shows if I leave Client name blank or clear Hourly rate ($)?',
          answer: 'An empty Client name prints Client in the invoice heading. Clearing the Hourly rate ($) box evaluates to $0.00, so type a positive rate before copying or downloading.',
        },
      ],
      relatedSlugs: ['invoice-generator', 'freelance-rate-calculator', 'bill-generator'],
    },
  },
};

export default editorial;
