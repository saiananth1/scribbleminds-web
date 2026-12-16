import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Mock Data Generator — JSON, CSV, SQL & TS',
      description: 'Generate 1 to 500 seeded test records and export the same dataset as JSON, CSV, SQL INSERT statements, or typed TypeScript arrays.',
    },
    marketing: {
      subtitle: 'Create 1 to 500 reproducible test user records from one seed and switch between JSON, CSV, SQL, and TypeScript outputs.',
      howToHeading: 'Generate seeded test records across formats',
      howToSteps: [
        'Enter a row count under Count (1 to 500, starting at 10) and select Mock Data Generator.',
        'Set any integer Seed (default 42) and select json, csv, sql, or typescript under Format.',
        'Copy output for any format, or download mock-data.json or mock-data.csv when using JSON or CSV.',
      ],
      features: [
        {
          icon: 'convert',
          title: 'Four formats from one seeded dataset',
          body: 'Builds records once from Count and Seed, then formats identical rows as JSON, CSV, SQL INSERTs, or TypeScript.',
        },
        {
          icon: 'sliders',
          title: 'Typed TypeScript and SQL outputs',
          body: 'Emits an exported User interface with const users for TypeScript, or INSERT INTO users statements for SQL.',
        },
        {
          icon: 'download',
          title: 'File downloads for JSON and CSV',
          body: 'Provides mock-data.json and mock-data.csv downloads alongside Copy output; SQL and TypeScript outputs are copy-only.',
        },
      ],
      faqsHeading: 'Mock Data Generator questions',
      faqs: [
        {
          question: 'Why is active quoted as a string in JSON, SQL, and TypeScript?',
          answer: 'The shared row generator stores active as the text "true" or "false" rather than a boolean, alongside numeric id and amount fields. Consequently, JSON writes "active": "true", SQL quotes \'true\', and TypeScript types active as string.',
        },
        {
          question: 'Why do Count 0 and Seed 0 produce 10 rows with Seed 42?',
          answer: 'Empty or zero inputs fall back to defaults (10 for Count and 42 for Seed). Negative counts clamp to 1, counts above 500 clamp to 500, and fractional inputs round to the nearest integer.',
        },
        {
          question: 'Do SQL and TypeScript outputs offer a download file?',
          answer: 'No. Only JSON (mock-data.json) and CSV (mock-data.csv) attach downloadable files. SQL INSERT and TypeScript outputs provide Copy output only.',
        },
      ],
      relatedSlugs: ['mock-csv', 'mock-json', 'json-to-sql'],
    },
  },
};

export default editorial;
