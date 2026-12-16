import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Compare Two PDFs — Page-by-Page Text Diff',
      description: 'Spot changed pages between two PDF versions with per-page word counts, similarity scores, and a plain summary of every difference.',
    },
    marketing: {
      subtitle: 'Upload two versions of a document and see, page by page, where the text matches and where it changed.',
      howToHeading: 'Compare two PDF versions',
      howToSteps: [
        'Add both PDFs under Choose file(s), listing the older version first so it reads as side A.',
        'Select PDF Compare to run the page-by-page text check.',
        'Read each row’s word counts, similarity score, and status, then note the summary of differing pages.',
      ],
      features: [
        {
          icon: 'search',
          title: 'Page-by-page text table',
          body: 'Each row pairs matching pages with both word counts and a similarity score, so long documents reveal edits fast.',
        },
        {
          icon: 'check',
          title: 'Plain per-page status',
          body: 'Every page is marked as matching, changed, or present in only one file, so you know exactly where to look.',
        },
        {
          icon: 'eye',
          title: 'File order sets the sides',
          body: 'The first file chosen is always side A and the second is side B, keeping the columns consistent on every run.',
        },
      ],
      faqsHeading: 'PDF Compare questions',
      faqs: [
        {
          question: 'What does the similarity score tell me?',
          answer: 'It weighs the words two paired pages share against every distinct word across both. Letter case is ignored during scoring. A high score with a changed status usually means moved or lightly edited wording.',
        },
        {
          question: 'What happens when the files have different page counts?',
          answer: 'Pages pair up by position from the first page onward. Extra pages in the longer file are marked as belonging to that file alone. The tool never reorders pages to force a match.',
        },
        {
          question: 'Why do two different-looking scans compare as matching?',
          answer: 'Only the embedded text layer is compared, never the rendered look. Image-only scans carry no words, so their pages report zero words on both sides. Compare files with selectable text for a meaningful result.',
        },
      ],
      relatedSlugs: ['extract-pdf-pages', 'delete-pdf-pages', 'organize-pdf'],
    },
  },
};

export default editorial;
