import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Convert Text to Lowercase path/case',
      description: 'Turn headings or mixed identifiers into lowercase slash-joined segments for routes and folders, handling camel humps and common separators in one pass.',
    },
    marketing: {
      subtitle: 'Paste headings or code labels and get clean lowercase path segments joined with slashes for routes, folders, and nested names.',
      howToHeading: 'Convert a heading to path case',
      howToSteps: [
        'Paste or type headings, labels, or identifiers into Input text.',
        'Select Path Case and read the lowercase slash-joined result.',
        'Copy the output for routes, folders, or nested names.',
      ],
      features: [
        {
          icon: 'convert',
          title: 'Camel humps start new segments',
          body: 'Type userProfileSettings and receive slash-joined lowercase segments with each hump starting a new segment.',
        },
        {
          icon: 'check',
          title: 'Mixed separators collapse to one slash',
          body: 'Spaces, underscores, hyphens, dots, and existing slashes all split words, so mixed input yields one clean slash between segments.',
        },
      ],
      faqsHeading: 'Path Case questions',
      faqs: [
        {
          question: 'What happens to capital letters and camel humps?',
          answer: 'Every word lowercases, and a lowercase-to-uppercase jump starts a new segment. So userProfile Settings becomes user/profile/settings.',
        },
        {
          question: 'Which characters split words into segments?',
          answer: 'Spaces, underscores, hyphens, dots, and slashes each mark a word break, and runs of them collapse into a single slash. Other marks stay attached to their word, so check apostrophes before using output as a route.',
        },
        {
          question: 'Why do I see one slash between segments instead of several?',
          answer: 'Consecutive separators merge, so extra spacing never produces empty segments or doubled slashes. What you copy is ready to paste as nested levels.',
        },
        {
          question: 'What does empty output mean?',
          answer: 'Input holding only separators or blank space contains no words, so the tool returns nothing. Add at least one letter or digit and convert again.',
        },
      ],
      relatedSlugs: ['dot-case', 'sentence-case', 'slug-generator'],
    },
  },
};

export default editorial;
