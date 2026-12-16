import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Mock JSON Generator — IDs, Scores & Date Rows',
      description: 'Create deterministic JSON records with sequential ids, true/false active flags, 50–99 scores, and UTC dates stepping back one day per row.',
    },
    marketing: {
      subtitle: 'Enter a Count to build a fixed-shape JSON array of User records with sequential ids, patterned flags, and day-stepped UTC dates.',
      howToHeading: 'Build deterministic User records',
      howToSteps: [
        'Set Count, starting at 5, in the number field.',
        'Select Mock JSON Generator to build the two-space JSON array.',
        'Copy the array with Copy output, since no download link is offered.',
      ],
      features: [
        {
          icon: 'grid',
          title: 'Fixed six-key record formula',
          body: 'Each record carries id, name, email, active, score, and created_at in order, computed directly from its index with no randomness.',
        },
        {
          icon: 'eye',
          title: 'Repeating flags and bounded scores',
          body: 'Active follows a true, true, false cycle while score walks 50, 87, 74, 61, 98 inside the fixed 50–99 range.',
        },
        {
          icon: 'info',
          title: 'Day-stepped UTC dates, clamped counts',
          body: 'Created_at stamps the run-day UTC date minus one day per record, and Count clamps to 1–200 with blank input replaying 1.',
        },
      ],
      faqsHeading: 'Mock JSON Generator questions',
      faqs: [
        {
          question: 'Why do dates change when I rerun the same Count tomorrow?',
          answer: 'Created_at derives from the run moment minus one day per index, so only the dates shift across UTC days while ids, names, emails, flags, and scores stay identical. A rerun on the same UTC day returns byte-identical text.',
        },
        {
          question: 'How are blank, fractional, or huge Counts handled?',
          answer: 'A blank Count converts to 0 and clamps to 1, non-numeric text falls back to 5, fractions round to the nearest whole row, and anything above 200 clamps to 200 with the meta line as proof past the 600-line preview cut.',
        },
        {
          question: 'Why is there no seed setting or download link?',
          answer: 'The branch uses fixed index formulas instead of randomness, so there is nothing to seed, and it returns no downloads field. Copy the array with Copy output and rely on the Generated N mock record(s). meta for long runs.',
        },
      ],
      relatedSlugs: ['mock-data-generator', 'json-formatter', 'mock-csv'],
    },
  },
};

export default editorial;
