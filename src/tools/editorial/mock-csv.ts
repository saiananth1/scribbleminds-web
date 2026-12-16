import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Mock CSV Generator — Seeded Test Datasets',
      description: 'Generate 1 to 500 repeatable test CSV rows with id, name, email, city, amount, active, and created_at fields using a seed, then download mock-data.csv.',
    },
    marketing: {
      subtitle: 'Build 1 to 500 synthetic user rows in CSV format with a reproducible seed and download mock-data.csv.',
      howToHeading: 'Generate seeded mock CSV rows',
      howToSteps: [
        'Enter the number of rows under Count (1 to 500, starting at 10).',
        'Select Mock CSV Generator to reveal Seed, then keep 42 or enter another integer seed.',
        'Inspect the comma-separated table, then select Copy output or download mock-data.csv.',
      ],
      features: [
        {
          icon: 'sliders',
          title: 'Repeatable linear congruential seed',
          body: 'Reuse the same Count and Seed to regenerate identical CSV rows across test runs; change Seed for new values.',
        },
        {
          icon: 'grid',
          title: 'Fixed seven-column user dataset',
          body: 'Outputs id, name, email, city, amount, active, and created_at fields in comma-delimited CSV with LF line endings.',
        },
        {
          icon: 'download',
          title: 'Direct mock-data.csv download',
          body: 'Copies full output via Copy output or exports mock-data.csv without trailing line feeds.',
        },
      ],
      faqsHeading: 'Mock CSV Generator questions',
      faqs: [
        {
          question: 'Why did Seed 0 or Count 0 fall back to defaults?',
          answer: 'The processor substitutes 10 when Count is 0 or blank and substitutes 42 when Seed is 0 or blank. Negative counts clamp to 1, counts above 500 clamp to 500, and fractional inputs round to the nearest integer.',
        },
        {
          question: 'Can I customize column names or add extra fields?',
          answer: 'No. Every batch uses the fixed seven-column user schema: id, name, email, city, amount, active, and created_at. Use Mock Data Generator when you want those same seeded rows formatted as JSON, SQL INSERT statements, or TypeScript.',
        },
        {
          question: 'What value ranges appear in amount, active, and created_at?',
          answer: 'Amounts span 10.00 to 999.99 rounded to two decimals, active outputs true or false strings, and created_at produces 2026-MM-DD dates with days from 01 to 28.',
        },
      ],
      relatedSlugs: ['mock-data-generator', 'mock-json', 'csv-delimiter-converter'],
    },
  },
};

export default editorial;
