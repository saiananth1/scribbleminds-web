import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Receipt Generator — Itemized Payment PDF & TXT',
      description: 'Create itemized payment receipts with merchant, payer, custom currency code, optional percentage tax, .txt download, and Print / Save as PDF.',
    },
    marketing: {
      subtitle: 'List paid items with quantities and unit prices, add issuer and payer names, and export a printable payment receipt.',
      howToHeading: 'Create and print a payment receipt',
      howToSteps: [
        'Enter at least one line as Name | Qty | Unit Price in Items, then select Generate Receipt.',
        'Open the workspace to set Merchant / issuer, Paid by, Currency, and Tax (%).',
        'Select Print / Save as PDF for a formatted copy or Download for the dated .txt receipt.',
      ],
      features: [
        {
          icon: 'globe',
          title: 'Any 3-letter currency prefix',
          body: 'Uppercases whatever Currency code you enter—such as USD, EUR, or GBP—across every unit price, subtotal, tax, and total.',
        },
        {
          icon: 'sliders',
          title: 'Clean zero-tax formatting',
          body: 'Starts Tax (%) at 0 and omits the Tax line altogether when zero instead of printing an unnecessary tax row.',
        },
        {
          icon: 'file-text',
          title: 'Print-ready and .txt output',
          body: 'Builds a dated plain-text receipt with both Print / Save as PDF and a receipt-YYYY-MM-DD.txt download.',
        },
      ],
      faqsHeading: 'Receipt Generator questions',
      faqs: [
        {
          question: 'Why does clicking Generate Receipt ask for a line item?',
          answer: 'Receipt Generator requires at least one non-empty line in Items before creating the document. Enter Name | Qty | Unit Price such as Consultation | 1 | 95.00 and run again.',
        },
        {
          question: 'Why is there no Tax line on my receipt?',
          answer: 'Tax (%) defaults to 0, and the generator hides the Tax line whenever the rate is zero. Enter a positive rate such as 5 or 8.25 to display the calculated tax row.',
        },
        {
          question: 'Can I enter a quantity of 0 on a line item?',
          answer: 'No. Missing, zero, or non-numeric quantities fall back to 1, so remove unwanted items instead of typing 0. Unit prices of 0 are accepted for complimentary items.',
        },
      ],
      relatedSlugs: ['invoice-generator', 'quote-generator', 'bill-generator'],
    },
  },
};

export default editorial;
