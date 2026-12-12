import type { ToolDefinition, ToolFaqItem } from './types';

const providerTools = new Set(['pdf-to-word', 'pdf-to-excel', 'pdf-to-powerpoint']);

export function isPublicToolIndexable(tool: ToolDefinition) {
  return !providerTools.has(tool.slug)
    || Boolean(process.env.OFFICE_CONVERT_API_KEY && process.env.OFFICE_PROVIDER_URL);
}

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
