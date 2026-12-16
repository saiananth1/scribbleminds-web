import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Sentence Case Converter — Fix Capitalization',
      description: 'Turn all-caps drafts or pasted headings into clean sentence case. Each sentence restarts with a capital after periods, questions, and exclamations.',
    },
    marketing: {
      subtitle: 'Paste shouting headlines or rough drafts and get calm sentence case with every sentence start capitalized.',
      howToHeading: 'Clean up capitalization in seconds',
      howToSteps: [
        'Paste all-caps or mixed-case text into Input text.',
        'Check the live preview as each sentence start takes a capital.',
        'Select Sentence Case, then copy the cleaned output.',
      ],
      features: [
        {
          icon: 'text',
          title: 'Sentence starts recapitalized',
          body: 'The first letter plus the letter after every period, question mark, or exclamation takes a capital automatically.',
        },
        {
          icon: 'wand',
          title: 'Shouting headlines calmed down',
          body: 'Pasted all-caps drafts lowercase fully first, so every word except sentence starts settles into normal case.',
        },
        {
          icon: 'eye',
          title: 'Line breaks preserved',
          body: 'Empty lines and paragraph breaks pass through untouched, so multi-paragraph drafts keep their shape.',
        },
      ],
      faqsHeading: 'Sentence Case questions',
      faqs: [
        {
          question: 'Why did NASA become Nasa in my output?',
          answer: 'The tool lowercases everything before recapitalizing sentence starts. Acronyms, brand names, and capitalised surnames need a manual fix after converting.',
        },
        {
          question: 'Which punctuation starts a new sentence?',
          answer: 'Periods, question marks, and exclamation marks each trigger a capital on the next letter. Colons, semicolons, and commas leave the following word lowercase.',
        },
        {
          question: 'Does it change my line breaks or spacing?',
          answer: 'No. Blank lines, paragraph breaks, and spacing inside lines pass through exactly as pasted. Only letter casing changes.',
        },
        {
          question: 'What happens to a heading with no ending punctuation?',
          answer: 'The first letter capitalizes and the rest lowercases, so a pasted headline becomes a neat sentence-style line. Add ending punctuation when more sentences follow.',
        },
      ],
      relatedSlugs: ['case-converter', 'dot-case', 'path-case'],
    },
  },
};

export default editorial;
