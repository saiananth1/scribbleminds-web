import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Extract Emails, URLs & Numbers from Text',
      description: 'Pull unique URLs, email addresses, hashtags, or numbers out of messy pasted text, one type per run, in first-seen order.',
    },
    marketing: {
      subtitle: 'Paste logs, articles, or threads, pick one extract type per run, and copy the deduplicated list of matches.',
      howToHeading: 'Pull one match type from messy text',
      howToSteps: [
        'Paste your content into Unstructured text.',
        'Open the workspace and choose URLs, Email addresses, #Hashtags, or Numbers under Extract type.',
        'Select Extract Matches and copy the one-per-line list in first-seen order.',
      ],
      features: [
        {
          icon: 'search',
          title: 'One kind per run',
          body: 'Each run extracts a single type, so URLs, emails, hashtags, and numbers never mix in the same list.',
        },
        {
          icon: 'copy',
          title: 'Exact-spelling dedupe',
          body: 'Matches dedupe by exact spelling in first-seen order without lowercasing, keeping the original capitalisation intact.',
        },
        {
          icon: 'info',
          title: 'Zero-result placeholder',
          body: 'When nothing matches, the output reads (No matches found) with a Found 0 unique matches count.',
        },
      ],
      faqsHeading: 'Extract from Text questions',
      faqs: [
        {
          question: 'Why was www.example.com missed?',
          answer: 'URLs must start with http:// or https://. Bare domains, www addresses, and ftp links never match, so add the scheme before extracting.',
        },
        {
          question: 'Why does my copied URL include a trailing period?',
          answer: 'The pattern stops at whitespace and quotes but keeps trailing . , ! ? and ;. Strip sentence punctuation from the copied link before reusing it.',
        },
        {
          question: 'Are email matches validated or lowercased?',
          answer: 'Matching is ASCII-only with no dot-placement check, and dedupe is exact, so Hello@example.org and hello@example.org count as two different matches.',
        },
        {
          question: 'What counts as a hashtag or a number?',
          answer: 'Hashtags start with # and allow Unicode letters, digits, and underscores. Numbers allow an optional minus and decimal part with no grouping, exponent, or boundary checks.',
        },
      ],
      relatedSlugs: ['extract-phone-numbers', 'extract-mentions', 'markdown-link-extractor'],
    },
  },
};

export default editorial;
