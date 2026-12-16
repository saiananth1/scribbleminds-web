import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Pick a Random Winner From Your List',
      description:
        'Paste names or ideas one per line and draw one fair winner instantly. Empty rows are skipped, so every real entry gets an equal chance.',
    },
    marketing: {
      subtitle:
        'Paste your choices one per line and draw one fair winner for raffles, teams, or everyday decisions.',
      howToHeading: 'Draw a random winner',
      howToSteps: [
        'Paste your names or options into Choices (one per line), keeping one entry per row.',
        'Leave blank rows alone: empty lines are trimmed and skipped before the draw.',
        'Select Pick Random and read the single winner plus the count of choices entered.',
      ],
      features: [
        {
          icon: 'check',
          title: 'Blank rows never win',
          body: 'Empty lines and stray spaces are trimmed and skipped, so only real entries enter the draw.',
        },
        {
          icon: 'zap',
          title: 'One winner, equal odds',
          body: 'Every listed choice has the same chance on each run, which suits raffles and classroom draws.',
        },
      ],
      faqsHeading: 'Random picker questions',
      faqs: [
        {
          question: 'Do empty lines change the odds?',
          answer:
            'No. Each row is trimmed and empty rows are dropped before the draw, so gaps from a copied list never count as entries. The choice count in the result reflects only the rows that could win.',
        },
        {
          question: 'Does every choice have the same chance?',
          answer:
            'Yes. Each run selects one position at random from the cleaned list, so the first and last entries are equals. Running again gives a fresh draw that ignores the previous winner.',
        },
        {
          question: 'What does the choice count in the result mean?',
          answer:
            'It tells you how many non-empty entries entered that draw. Compare it with your pasted rows when the number looks short, since extra blank lines are the usual cause.',
        },
        {
          question: 'Can I pick more than one winner?',
          answer:
            'The tool returns a single winner per run. Run it again for a second winner, and remove earlier winners from the list when repeats are not allowed.',
        },
      ],
      relatedSlugs: ['dice-roller', 'random-number', 'random-color'],
    },
  },
};

export default editorial;
