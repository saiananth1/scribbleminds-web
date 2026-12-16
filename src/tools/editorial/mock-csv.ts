import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Mock CSV Generator — Seeded Test Rows to CSV',
      description: 'Generate seeded CSV rows with id, name, email, city, amount, and dates. Replay any Seed, clamp Count 1–500, and download mock-data.csv.',
    },
    marketing: {
      subtitle: 'Build repeatable CSV test tables with Count and Seed controls, then copy the text or download the mock-data.csv file.',
      howToHeading: 'Generate repeatable mock CSV rows',
      howToSteps: [
        'Set Count on the landing stage, then select Mock CSV Generator to open the workspace and reveal Seed.',
        'Adjust Count from 1 to 500 and Seed, keeping Seed unchanged whenever you want identical rows.',
        'Select Mock CSV Generator to rebuild, then copy the text or download mock-data.csv.',
      ],
      features: [
        {
          icon: 'grid',
          title: 'Fixed seven-column person schema',
          body: 'Every run writes id, name, email, city, amount, active, and created_at columns built from a seeded name, domain, and city pool.',
        },
        {
          icon: 'rotate',
          title: 'Same seed replays identical rows',
          body: 'Re-running an identical Count and Seed pair returns byte-identical text, so a test table can be rebuilt exactly.',
        },
        {
          icon: 'download',
          title: 'Count clamps with a stable download',
          body: 'Count rounds and clamps to 1–500 rows, Seed 0 falls back to 42, and every CSV run offers mock-data.csv.',
        },
      ],
      faqsHeading: 'Mock CSV Generator questions',
      faqs: [
        {
          question: 'Why did Seed 0 produce the same rows as Seed 42?',
          answer: 'The processor treats a zero seed as missing and falls back to 42, so Count 2 with Seed 0 replays the first two Seed 42 rows with the meta Generated 2 mock row(s) (seed 42).',
        },
        {
          question: 'Do the created_at dates change when I rerun the same seed?',
          answer: 'No. Dates are fixed 2026 values drawn by the seeded generator, such as 2026-02-07 and 2026-02-14 for Count 3 Seed 42. Every replay with the same Count and Seed returns the same dates.',
        },
        {
          question: 'What happens with an out-of-range or blank Count?',
          answer: 'Counts above 500 clamp to 500 rows, negatives clamp to 1, and a blank Count falls back to 10. The meta line always reports the applied count and seed.',
        },
      ],
      relatedSlugs: ['mock-data-generator', 'mock-json', 'csv-validator'],
    },
  },
};

export default editorial;
