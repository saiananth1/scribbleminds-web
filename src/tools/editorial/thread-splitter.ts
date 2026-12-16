import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Split Long Posts into Numbered Thread Posts',
      description: 'Turn a long draft into numbered posts sized for X, Threads, or Bluesky. Set the per-post length, then copy each post ready to publish.',
    },
    marketing: {
      subtitle: 'Paste a long draft and get back short numbered posts that fit each platform, ready to publish in order.',
      howToHeading: 'Split a long draft into a thread',
      howToSteps: [
        'Paste your essay into Long-form draft.',
        'Set Max chars per post to match the network you are posting to.',
        'Select Split Thread, then copy each numbered post in order.',
      ],
      features: [
        {
          icon: 'scissors',
          title: 'Splits between words, never mid-word',
          body: 'Breaks fall on spaces, so no word is cut in half. Each post stays within the per-post length you set.',
        },
        {
          icon: 'copy',
          title: 'Numbered prefixes keep the order clear',
          body: 'Every post starts with its position in the set, so readers can follow the thread from the first post onward.',
        },
        {
          icon: 'sliders',
          title: 'One control fits every network',
          body: 'Raise or lower the per-post length when you switch between short-form feeds and roomier ones.',
        },
      ],
      faqsHeading: 'Thread Splitter questions',
      faqs: [
        {
          question: 'How does the numbering work?',
          answer: 'Each post opens with a counter such as 2/5, showing its position and the thread total. Copy the posts in order and readers can follow the sequence even when replies arrive out of order.',
        },
        {
          question: 'Will it cut a word in half to fit the length?',
          answer: 'No. Breaks always fall on spaces, so long words move whole to the next post. A single word longer than the limit still gets its own post.',
        },
        {
          question: 'What if my draft already fits in one post?',
          answer: 'You get a single post back, marked as the only entry in the set. Shorten nothing and publish it as it stands.',
        },
        {
          question: 'What range does Max chars per post accept?',
          answer: 'Any value from 80 to 500, starting from the default the workspace suggests. Lower it for strict feeds and raise it where longer posts are welcome.',
        },
      ],
      relatedSlugs: ['social-count', 'hashtag-organizer', 'caption-formatter'],
    },
  },
};

export default editorial;
