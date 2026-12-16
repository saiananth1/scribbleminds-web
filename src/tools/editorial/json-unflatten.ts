import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Expand Dot-Key JSON to Nested Objects',
      description:
        'Paste flat dot-key JSON and rebuild it as nested objects with clean formatting. Handles dotted paths from exported settings and translation files.',
    },
    marketing: {
      subtitle:
        'Turn flat dot-separated keys back into nested JSON objects ready for everyday app settings and content.',
      howToHeading: 'Rebuild nested JSON from dot keys',
      howToSteps: [
        'Paste a flat object with dot-separated keys into Flattened JSON.',
        'Select Unflatten JSON to split each key on periods and rebuild the nested structure.',
        'Review the two-space nested result in Output, then select Copy output to reuse it.',
      ],
      features: [
        {
          icon: 'layers',
          title: 'Period-split nesting only',
          body: 'Splits each key on periods to rebuild plain objects. Keys without a dot stay exactly where you pasted them.',
        },
        {
          icon: 'convert',
          title: 'Bracket text stays literal',
          body: 'Array-style text keeps its literal property name instead of becoming a list. Reshape those entries by hand after copying.',
        },
        {
          icon: 'check',
          title: 'Values keep their JSON types',
          body: 'Values pass through the rebuild untouched. Only the key structure changes around them.',
        },
      ],
      faqsHeading: 'Unflatten JSON questions',
      faqs: [
        {
          question: 'What happens to keys written with brackets?',
          answer:
            'They stay literal property names. Splitting happens on periods only. Reshape those entries by hand after copying the result.',
        },
        {
          question: 'What happens when two keys build the same path?',
          answer:
            'Shared parent objects merge into one. A later value replaces an earlier value on the exact same path.',
        },
        {
          question: 'Does the tool accept input that is not a flat object?',
          answer:
            'It expects a JSON object whose keys hold the dot paths. A top-level list or plain value has no paths to expand. Reshape the input into an object first.',
        },
        {
          question: 'Why do keys without dots stay at the top level?',
          answer:
            'A key with no period is already a complete path. It passes through unchanged while dotted keys expand around it.',
        },
      ],
      relatedSlugs: ['json-flatten', 'json-to-csv', 'yaml-json'],
    },
  },
};

export default editorial;
