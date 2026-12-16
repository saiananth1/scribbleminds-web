import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'JSON Diff — Compare Two JSON Documents',
      description:
        'Paste two JSON documents into First text and Second text, run JSON Diff, and read each changed path with its before and after values.',
    },
    marketing: {
      subtitle:
        'Compare an earlier JSON document with a later one and read exactly which paths changed, with the old and new value side by side.',
      howToHeading: 'Compare two JSON documents',
      howToSteps: [
        'Paste the earlier document into First text and the later document into Second text.',
        'Select JSON Diff to compare the parsed values with key order ignored.',
        'Read each Path and Change row, or Copy output, keeping the sides in the same order.',
      ],
      features: [
        {
          icon: 'search',
          title: 'Key order never counts as a change',
          body: 'Objects compare by key, so reordered keys produce no differences. Only added, removed, or changed values appear in the output.',
        },
        {
          icon: 'file-text',
          title: 'Missing values print as undefined',
          body: 'When a path exists on one side only, the absent side prints as the word undefined, so additions and removals read clearly.',
        },
        {
          icon: 'grid',
          title: 'Path and Change table included',
          body: 'Every difference also arrives as Path and Change table rows, which makes long paths easier to scan than the plain text lines.',
        },
      ],
      faqsHeading: 'JSON Diff questions',
      faqs: [
        {
          question: 'What does Both inputs must be valid JSON mean?',
          answer:
            'Either side failed to parse, including empty text. The message never names a side, so check both pasted documents for syntax errors.',
        },
        {
          question: 'Why did additions and removals look reversed?',
          answer:
            'The tool prints the left value first, then the right. Swap the two fields and run again only if you pasted the documents in the wrong order.',
        },
        {
          question: 'Why are unchanged values missing from the output?',
          answer:
            'Equal subtrees are skipped entirely. An empty result with Documents are equal means every value matched.',
        },
        {
          question: 'How are arrays compared?',
          answer:
            'Arrays compare item by item using the index, such as ports[2]. Reordered array items report as changed positions, not moves.',
        },
      ],
      relatedSlugs: ['json-validator', 'json-viewer', 'json-formatter'],
    },
  },
};

export default editorial;
