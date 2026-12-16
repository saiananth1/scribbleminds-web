import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Remove UTM Tracking Tags — Clean Links',
      description: 'Paste a tagged campaign link to drop utm and ad-click markers while keeping the page address and remaining parameters intact.',
    },
    marketing: {
      subtitle: 'Paste a link carrying campaign tags to remove the tracking markers and copy a shorter address that opens the same page.',
      howToHeading: 'Clean tracking tags from a link',
      howToSteps: [
        'Paste the full address, starting with https, into Input text.',
        'Select UTM Cleaner to strip the tracking markers and rebuild the address.',
        'Read the removed-parameter summary, then copy the cleaned link for sharing.',
      ],
      features: [
        {
          icon: 'scissors',
          title: 'Campaign and click markers removed',
          body: 'Strips names starting with utm plus known ad click markers, leaving page paths and other parameters untouched.',
        },
        {
          icon: 'eye',
          title: 'Surviving address stays usable',
          body: 'Keeps the host, path, and remaining parameters so the cleaned link opens the same content without extra clutter.',
        },
      ],
      faqsHeading: 'UTM Cleaner questions',
      faqs: [
        {
          question: 'Which markers does the tool remove?',
          answer: 'It removes every parameter whose name starts with utm, plus click markers such as fbclid and gclid. All other parameters stay exactly as pasted.',
        },
        {
          question: 'What happens to parameters that are not tracking markers?',
          answer: 'They stay in place with their values unchanged. The cleaned address opens the same page with its other selections preserved.',
        },
        {
          question: 'Does the link need the full address?',
          answer: 'Yes. Paste the complete address starting with https so the tool can parse it. Short fragments or bare domains cannot be cleaned.',
        },
        {
          question: 'What does the summary line tell me?',
          answer: 'It names how many markers were dropped from the address. When nothing matches, it says the address had no tracking parameters.',
        },
      ],
      relatedSlugs: ['url-cleaner', 'utm-builder', 'query-string-parser'],
    },
  },
};

export default editorial;
