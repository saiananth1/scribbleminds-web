import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Check Post Length for X, LinkedIn & More',
      description: 'Paste one draft and compare used and remaining characters across X, Bluesky, Mastodon, Instagram, LinkedIn, video titles and meta descriptions.',
    },
    marketing: {
      subtitle: 'Paste your draft once and see how much space it takes on each major network before you publish it anywhere.',
      howToHeading: 'Check a draft against every limit',
      howToSteps: [
        'Paste or type your message into Draft social post.',
        'Select Check Limits to build the per-platform table.',
        'Read Used and Remaining on each row, then trim the draft until every target row stays positive.',
      ],
      features: [
        {
          icon: 'text',
          title: 'One paste, a row for each destination',
          body: 'The same draft is measured against every row at once, so you spot which networks accept it without retyping or rechecking.',
        },
        {
          icon: 'eye',
          title: 'Remaining shows how much to cut',
          body: 'Each row subtracts your draft length from that row’s cap, so a negative Remaining shows exactly how many characters to remove.',
        },
        {
          icon: 'info',
          title: 'Word count beside character count',
          body: 'The summary line pairs total characters with a word count, which helps when a network or editor asks for words instead.',
        },
      ],
      faqsHeading: 'Social Post Character Counter questions',
      faqs: [
        {
          question: 'What does a negative Remaining value mean?',
          answer: 'The draft is longer than that row allows, by exactly the number shown. Shorten the draft or move the extra thought into a reply before publishing there.',
        },
        {
          question: 'Do line breaks and emoji count as characters?',
          answer: 'Yes. Every keystroke counts, including spaces and line breaks, because the tool measures raw length. Some emoji count as more than one unit, so recheck the table after adding any.',
        },
        {
          question: 'Why do title and meta description rows appear on a social tool?',
          answer: 'The same wording often doubles as a video title or page summary. Those rows let you check reuse without opening another counter.',
        },
        {
          question: 'What does the headline summary show?',
          answer: 'Total characters and total words for the current draft. Words split at whitespace, so a hyphenated pair counts once while two spaced words count twice.',
        },
      ],
      relatedSlugs: ['thread-splitter', 'hashtag-organizer', 'share-link-generator'],
    },
  },
};

export default editorial;
