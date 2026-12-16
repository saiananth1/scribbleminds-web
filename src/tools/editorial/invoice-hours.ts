import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Timesheet to Invoice — Hours × Rate Billing',
      description: 'Convert timesheet lines of task and hours into a dated invoice at your hourly rate, with per-line totals and a plain-text download.',
    },
    marketing: {
      subtitle: 'List each task with its hours, set one hourly rate, and total the invoice for the named client in a single run.',
      howToHeading: 'Bill timesheet hours',
      howToSteps: [
        'Enter the payer in Client name and the charge in Hourly rate ($), starting at 75.',
        'Add one line per task in Line items as Task | hours, such as Design | 6.',
        'Select Timesheet to Invoice, then download invoice-hours.txt to send or file.',
      ],
      features: [
        {
          icon: 'sliders',
          title: 'One rate across all lines',
          body: 'Multiplies every line by the same Hourly rate, so 6 plus 2.5 hours at 75 totals USD 637.50 without per-row math.',
        },
        {
          icon: 'file-text',
          title: 'Dated plain-text invoice file',
          body: 'Writes an INVOICE header with client, padded line rows, TOTAL DUE, and the generation date for your records.',
        },
        {
          icon: 'check',
          title: 'Messy rows degrade gracefully',
          body: 'A bare number becomes a Work line, blanks and negatives clamp to zero, and an empty client prints as Client.',
        },
      ],
      faqsHeading: 'Timesheet to Invoice questions',
      faqs: [
        {
          question: 'What line format does the timesheet expect?',
          answer: 'Write Task | hours per line, such as Design | 6. A line with only a number, such as 4, is billed as Work for 4 hours at the current rate.',
        },
        {
          question: 'Can I mix different rates in one invoice?',
          answer: 'No. Every line multiplies by the single Hourly rate ($), so run the tool once per rate. When each row needs its own quantity and price, use the itemized bill generator instead.',
        },
        {
          question: 'What happens if I run it with no lines?',
          answer: 'Unlike the receipt tool, empty lines are skipped silently and the run still produces a USD 0.00 invoice file. Add at least one Task | hours row before downloading.',
        },
      ],
      relatedSlugs: ['bill-generator', 'receipt-generator', 'freelance-rate-calculator'],
    },
  },
};

export default editorial;
