import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Mock JSON Generator — Fixed-Shape Test Arrays',
      description: 'Generate 1 to 200 deterministic JSON user records with id, name, email, active boolean, score 50–99, and UTC created_at dates for API fixtures.',
    },
    marketing: {
      subtitle: 'Produce 1 to 200 predictable JSON user objects with booleans, scores, and daily UTC timestamps for test fixtures.',
      howToHeading: 'Create fixed-shape mock JSON arrays',
      howToSteps: [
        'Enter how many records to output under Count (1 to 200, starting at 5).',
        'Select Mock JSON Generator to build the two-space indented JSON array.',
        'Use Copy output to copy all generated records.',
      ],
      features: [
        {
          icon: 'check',
          title: 'Deterministic index-based fields',
          body: 'Computes id, User N name, example.com email, repeating boolean active, and integer score 50–99 without randomness.',
        },
        {
          icon: 'sliders',
          title: 'UTC date stepping per record',
          body: 'Sets created_at in YYYY-MM-DD UTC starting with today for id 1 and stepping back one day per item.',
        },
        {
          icon: 'copy',
          title: 'Full JSON via Copy output',
          body: 'Copies the entire 1–200 record array cleanly even when large counts truncate the 600-line preview.',
        },
      ],
      faqsHeading: 'Mock JSON Generator questions',
      faqs: [
        {
          question: 'Why is there no Seed field or custom schema editor?',
          answer: 'Mock JSON Generator always outputs a fixed six-key user object (id, name, email, active, score, created_at) from deterministic index formulas. Use Mock Data Generator if you need seeded names, cities, or CSV, SQL, and TypeScript formats.',
        },
        {
          question: 'How do Count limits and rounding work?',
          answer: 'Count accepts 1 through 200 records. Values below 1 or empty inputs clamp to 1, values above 200 clamp to 200, fractional inputs round to the nearest integer, and non-numeric values fall back to 5.',
        },
        {
          question: 'Why do created_at dates repeat today then shift tomorrow?',
          answer: 'Record dates use the current UTC date minus each item’s zero-based index in days. Repeated runs on the same UTC date produce byte-identical JSON, while the next UTC day advances every created_at date by one day.',
        },
      ],
      relatedSlugs: ['mock-data-generator', 'json-formatter', 'json-schema'],
    },
  },
};

export default editorial;
