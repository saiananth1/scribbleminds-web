import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Text Diff Checker — Compare Line by Line',
      description: 'Paste original and revised text to see changed, added, and removed lines with numbers, plus a changed-line count summary.',
    },
    marketing: {
      subtitle: 'Compare two pastes line by line with numbered change markers, whitespace control, and a totals summary.',
      howToHeading: 'Compare two versions of text',
      howToSteps: [
        'Paste the earlier version into Original text and the newer version into Modified text.',
        'Tick Ignore leading/trailing whitespace when only spacing changed.',
        'Select Compare Text and read the minus, plus, and unchanged markers with line numbers.',
      ],
      features: [
        {
          icon: 'search',
          title: 'Numbered change markers',
          body: 'Changed pairs print as minus then plus lines, additions as plus, removals as minus, all carrying original line numbers.',
        },
        {
          icon: 'sliders',
          title: 'Whitespace-tolerant compare',
          body: 'The ignore option trims line ends before comparing, hiding spacing-only edits while keeping the displayed text intact.',
        },
        {
          icon: 'grid',
          title: 'Totals summary every run',
          body: 'The meta line reports changed lines across total lines, so a zero count confirms the pastes match exactly.',
        },
      ],
      faqsHeading: 'Text Diff Checker questions',
      faqs: [
        {
          question: 'Why does inserting one line flag every line below it?',
          answer: 'Comparison is positional by line number, not a moved-block search, so an insertion shifts later lines out of alignment. Compare smaller sections to isolate the real edit.',
        },
        {
          question: 'Does the ignore option change my text?',
          answer: 'No. Trimming applies only to the equality check; the printed lines show the original spacing exactly as pasted.',
        },
        {
          question: 'What does 0 changed lines mean?',
          answer: 'Every compared line matches, including trailing spaces unless the ignore option is ticked. The total still counts all lines seen.',
        },
      ],
      relatedSlugs: ['markdown-diff', 'find-replace', 'text-analyzer'],
    },
  },
};

export default editorial;
