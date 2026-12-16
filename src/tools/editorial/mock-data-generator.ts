import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Mock Data Generator — JSON, CSV, SQL & Types',
      description: 'Build seeded user rows once, then print them as 2-space JSON, CSV, SQL INSERTs, or TypeScript. Compare formats with one Count and Seed.',
    },
    marketing: {
      subtitle: 'Generate one seeded set of user rows and switch between JSON, CSV, SQL, and TypeScript views without rebuilding the records.',
      howToHeading: 'Render one seed in four formats',
      howToSteps: [
        'Set Count on the landing stage, then select Mock Data Generator to open the workspace and reveal Seed and Format.',
        'Pick Seed for repeatable rows and Format among json, csv, sql, and typescript.',
        'Select Mock Data Generator to rebuild, then copy the text or download mock-data.json or mock-data.csv.',
      ],
      features: [
        {
          icon: 'layers',
          title: 'One seed rendered four ways',
          body: 'The same seeded rows print as 2-space JSON, header CSV, INSERT INTO users statements, or a typed User array.',
        },
        {
          icon: 'download',
          title: 'Downloads only where files fit',
          body: 'JSON and CSV runs offer mock-data.json and mock-data.csv downloads, while SQL and TypeScript are copy-only code views.',
        },
        {
          icon: 'sliders',
          title: 'Count and seed normalization upfront',
          body: 'Count clamps to 1–500 rows, Seed 0 falls back to 42, and unknown Format values render as JSON.',
        },
      ],
      faqsHeading: 'Mock Data Generator questions',
      faqs: [
        {
          question: 'Which formats offer a download and which are copy-only?',
          answer: 'JSON downloads as mock-data.json and CSV as mock-data.csv with matching seeded meta lines. SQL reports Generated N mock INSERT(s). and TypeScript reports a typed-row meta, both without a download link, so copy those statements instead.',
        },
        {
          question: 'Do all four formats contain the same records?',
          answer: 'Yes. Rows build once from Count and Seed using the shared person schema, then each format prints those rows differently. Switching Format with an unchanged seed re-renders identical records, including string active values and fixed 2026 created_at dates.',
        },
        {
          question: 'What happens with an unknown Format or an out-of-range Count?',
          answer: 'Any unrecognized format falls through to JSON output with the seeded meta and the mock-data.json download. Count clamps to the 1–500 range and Seed 0 replays Seed 42, matching the Mock CSV Generator rules.',
        },
      ],
      relatedSlugs: ['mock-csv', 'mock-json', 'csv-to-sql'],
    },
  },
};

export default editorial;
