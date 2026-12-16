import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'URL Parser — Parts, Params & Clean Link',
      description: 'Paste any full URL to see its origin, path, fragment, and decoded query pairs, plus a tracking-free clean link ready to share.',
    },
    marketing: {
      subtitle: 'Break a full link into its origin, path, fragment, and decoded query pairs, with a clean shareable version.',
      howToHeading: 'Split a link into its parts',
      howToSteps: [
        'Paste the full address into Full URL (including https://).',
        'Select Parse URL to split the address into origin, path, fragment, and decoded query pairs.',
        'Copy the tracking-free clean link and any rows you need.',
      ],
      features: [
        {
          icon: 'search',
          title: 'Decoded parameter table',
          body: 'Every query pair appears on its own row with its decoded value, so repeats stay visible.',
        },
        {
          icon: 'scissors',
          title: 'Tracking-free clean link',
          body: 'Common tracking markers drop out while the rest of the address stays intact and ready to share.',
        },
        {
          icon: 'globe',
          title: 'Origin, path, and fragment view',
          body: 'Host, path, and hash sit beside the parameter rows, so each part is easy to read.',
        },
      ],
      faqsHeading: 'URL Parser questions',
      faqs: [
        {
          question: 'Why does the tool need the full address?',
          answer: 'Relative links carry no host information, so the origin cannot be shown. Paste the complete address starting with the scheme and the tool splits it into parts.',
        },
        {
          question: 'What does the clean link keep?',
          answer: 'It keeps the path, the fragment, and every parameter outside the tracking set. Only the built-in tracking markers are removed.',
        },
        {
          question: 'What does the hash row mean?',
          answer: 'It shows the fragment at the end of the address, which usually points at a section of the page. Addresses without one show an empty marker instead.',
        },
        {
          question: 'Why does one key appear on several rows?',
          answer: 'Repeated keys are listed as separate rows rather than merged, so nothing is hidden. Each row shows its own decoded value.',
        },
      ],
      relatedSlugs: ['url-codec', 'query-string-parser', 'base64-codec'],
    },
  },
};

export default editorial;
