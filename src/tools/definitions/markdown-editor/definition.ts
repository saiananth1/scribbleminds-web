import { defineTool } from '../../types';

export default defineTool({
  slug: 'markdown-editor',
  category: 'text',
  workflow: 'custom',
  copy: {
    en: {
      title: 'Markdown Editor',
      description: 'Write Markdown with a live preview and save a Markdown or HTML file.',
      searchTerms: ['markdown editor', 'markdown editor'],
      processingNote: 'Download your draft before you close the tab.',
      limitations: [],
      instructions: [
        'Edit the sample or use Clear to start a blank document.',
        'Compare the source with the preview and check the word count.',
        'Select Download Markdown for an editable .md file or Download HTML to save the formatted version.',
      ],
    },
  },
});
