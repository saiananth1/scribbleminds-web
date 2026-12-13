import { defineTool } from '../../types';

export default defineTool({
  slug: 'http-client',
  category: 'developer',
  workflow: 'custom',
  copy: {
    en: {
      title: 'HTTP Client',
      description: 'Send an HTTP request and inspect the response status, headers and body.',
      searchTerms: ['http client', 'http client'],
      processingNote: 'Send Request contacts the URL you enter. Check the destination before including private data.',
      limitations: ['Some servers block cross-origin browser requests. If the browser cannot show a response, check the server policy before retrying.'],
      instructions: [
        'Choose an HTTP method and enter the full URL.',
        'Add headers on separate lines. Use the body field for POST, PUT or PATCH.',
        'Select Send Request to see the response, or Copy as cURL to copy the command without sending it.',
      ],
    },
  },
});
