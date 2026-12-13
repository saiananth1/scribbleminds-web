import { defineTool } from '../../types';

export default defineTool({
  slug: 'markdown-preview',
  category: 'text',
  workflow: 'custom',
  copy: {
    en: {
      title: 'Markdown Preview',
      description: 'See formatted headings, lists and links as you edit Markdown.',
      searchTerms: ['markdown preview', 'markdown preview'],
      processingNote: 'The preview updates in this tab as you type.',
      limitations: [],
      instructions: [
        'Replace the sample text with your Markdown.',
        'Check the Preview pane for heading levels, list spacing and links.',
        'Choose Download HTML for the rendered document or Download Markdown for the source.',
      ],
    },
  },
});
