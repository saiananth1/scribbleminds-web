import type { ToolFaqItem } from './types';

export function toolStructuredData(name: string, description: string, canonical: string, faqs: readonly ToolFaqItem[]) {
  return JSON.stringify({
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebApplication',
        '@id': `${canonical}#tool`,
        url: canonical,
        name,
        description,
        isAccessibleForFree: true,
        offers: { '@type': 'Offer', price: 0 },
      },
      ...(faqs.length ? [{
        '@type': 'FAQPage',
        '@id': `${canonical}#faq`,
        mainEntity: faqs.map(({ question, answer }) => ({
          '@type': 'Question',
          name: question,
          acceptedAnswer: { '@type': 'Answer', text: answer },
        })),
      }] : []),
    ],
  }).replace(/</g, '\\u003c');
}
