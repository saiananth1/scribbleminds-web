import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'cURL Converter — Fetch, Python & Go Code',
      description: 'Paste a curl command to generate fetch, axios, Python, Go, or normalized curl code with method, headers, and body detected.',
    },
    marketing: {
      subtitle: 'Turn one pasted curl command into fetch, axios, Python, Go, or tidy curl with the detected method and URL.',
      howToHeading: 'Convert a curl command',
      howToSteps: [
        'Paste one complete curl command into Input text.',
        'Set Target to fetch, axios, python, go, or curl.',
        'Select cURL Converter, read the method and URL summary, then copy the code with Copy output.',
      ],
      features: [
        {
          icon: 'convert',
          title: 'Method and URL auto-detection',
          body: '-X sets the method in uppercase, -d switches GET to POST, and the last http address becomes the URL.',
        },
        {
          icon: 'file-text',
          title: 'Headers split at first colon',
          body: 'Each -H value divides at its first colon with both sides trimmed, keeping token values intact.',
        },
        {
          icon: 'zap',
          title: 'Never refuses messy input',
          body: 'Empty or URL-less pastes still emit code with a no-URL note instead of an error.',
        },
      ],
      faqsHeading: 'cURL Converter questions',
      faqs: [
        {
          question: 'Why does the summary say no URL was found?',
          answer: 'Only tokens starting with http or https qualify, so a bare domain without a scheme is skipped. Add the scheme and convert again.',
        },
        {
          question: 'How should I quote the pasted command?',
          answer: 'One surrounding quote per token is stripped, so single- or double-quoted headers and bodies parse the same. Mixed quoting across tokens is fine.',
        },
        {
          question: 'Why did GET become POST?',
          answer: 'Any -d, --data, --data-raw, or --data-binary value flips a GET method to POST automatically. Pass -X GET explicitly to keep the original method.',
        },
        {
          question: 'Which target keeps my command as curl?',
          answer: 'Choose the curl target to normalize quoting and flag order into a canonical curl command instead of translating to another language.',
        },
      ],
      relatedSlugs: ['http-client', 'fetch-generator', 'curl-generator'],
    },
  },
};

export default editorial;
