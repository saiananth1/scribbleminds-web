import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'HTTP Client — Send Requests, Read Replies',
      description: 'Send GET, POST, PUT, PATCH, or DELETE requests from the studio, then read status, headers, timing, and formatted bodies.',
    },
    marketing: {
      subtitle: 'Choose a method, enter a URL with headers and an optional body, then inspect the status, headers, and body.',
      howToHeading: 'Send a request and read the reply',
      howToSteps: [
        'Type the URL into the entry field and open the studio, or paste it directly into the URL box.',
        'Set the method, add Headers as one Name: value per line, and type a Body for POST, PUT, or PATCH.',
        'Select Send Request to read the status, headers, and body, or choose Copy as cURL to reuse the call elsewhere.',
      ],
      features: [
        {
          icon: 'zap',
          title: 'Bodies only where allowed',
          body: 'A typed body sends with POST, PUT, and PATCH but is omitted for GET and DELETE, matching common API practice.',
        },
        {
          icon: 'file-text',
          title: 'Headers parsed per line',
          body: 'Each header line splits at its first colon with both sides trimmed, so Accept: application/json arrives intact.',
        },
        {
          icon: 'eye',
          title: 'JSON bodies pretty-printed',
          body: 'Bodies that parse as JSON reprint with two-space indent after a blank line; anything else shows raw.',
        },
      ],
      faqsHeading: 'HTTP Client questions',
      faqs: [
        {
          question: 'Why was my GET body ignored?',
          answer: 'The studio only attaches a body when it is non-empty and the method is not GET or DELETE. Switch to POST, PUT, or PATCH to transmit a body.',
        },
        {
          question: 'What if the request fails in the browser?',
          answer: 'Servers that block cross-origin calls produce a Fetch failed message. Use the equivalent cURL output and run it in a terminal instead.',
        },
        {
          question: 'How are the meta numbers read?',
          answer: 'The meta line shows status text, round-trip milliseconds, and response character count, such as 200 OK with a millisecond and char total.',
        },
        {
          question: 'What happens with an empty URL?',
          answer: 'Sending with a blank URL stops before any network call with an Enter a URL first prompt, leaving the output untouched.',
        },
      ],
      relatedSlugs: ['curl-converter', 'fetch-generator', 'url-parser'],
    },
  },
};

export default editorial;
