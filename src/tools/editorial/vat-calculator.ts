import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'VAT Calculator — Add or Extract Tax',
      description: 'Add tax to a net price or pull it out of a gross total at any rate, reading net, tax, and gross for both directions at once.',
    },
    marketing: {
      subtitle: 'Enter one amount and a tax rate to see the tax-added total and the tax-extracted net side by side in a single table.',
      howToHeading: 'Add or extract VAT from a price',
      howToSteps: [
        'Enter the starting figure in Amount.',
        'Enter the percent in Tax rate (%).',
        'Select Calculate Tax to read the Add VAT and Extract VAT rows with Net, Tax, and Gross.',
      ],
      features: [
        {
          icon: 'sliders',
          title: 'Both directions at once',
          body: 'One run shows tax added to a net figure and tax pulled from a gross figure, so quoting and receipt checks need a single entry.',
        },
        {
          icon: 'check',
          title: 'Any rate works',
          body: 'Rates accept decimals and values above 100 with no ceiling, so reduced, standard, and combined levies all compute the same way.',
        },
        {
          icon: 'info',
          title: 'Two-decimal money table',
          body: 'Every Net, Tax, and Gross cell reads to two decimals, so invoice lines copy straight across without extra formatting.',
        },
      ],
      faqsHeading: 'VAT Calculator questions',
      faqs: [
        {
          question: 'Which row do I read when the price already includes tax?',
          answer: 'Use the Extract VAT from gross amount row: with Amount 120 and rate 20 it shows Net 100.00 with Tax 20.00, leaving Gross at 120.00.',
        },
        {
          question: 'Which row do I read when I am adding tax to a quote?',
          answer: 'Use the Add VAT to net amount row: Amount 100 at rate 20 shows Tax 20.00 with Gross 120.00, which is the invoice total.',
        },
        {
          question: 'Why do both rows use the same Amount differently?',
          answer: 'The add row treats Amount as the net figure and the extract row treats it as the gross figure, so each row answers the opposite question from one entry.',
        },
        {
          question: 'What happens with a zero or negative entry?',
          answer: 'Negative entries clamp to zero, and rate 0 returns the amount unchanged in every column with tax of zero in both rows.',
        },
      ],
      relatedSlugs: ['discount-calculator', 'markup-calculator', 'profit-margin'],
    },
  },
};

export default editorial;
