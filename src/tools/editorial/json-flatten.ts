import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Flatten JSON — Dot Notation & Array Keys',
      description: 'Flatten nested JSON objects into dot-notation keys and bracketed array paths like items[0].sku while keeping leaf types and Copy output.',
    },
    marketing: {
      subtitle: 'Collapse nested JSON objects and arrays into a single flat key-value object using dot paths and bracket indexes.',
      howToHeading: 'Flatten nested JSON into dot keys',
      howToSteps: [
        'Paste a valid JSON object, array, or scalar into Nested JSON.',
        'Select Flatten JSON to traverse objects with dots and arrays with bracket indexes.',
        'Check the 2-space flat object in Output, then select Copy output.',
      ],
      features: [
        {
          icon: 'layers',
          title: 'Dot paths and [index] notation',
          body: 'Joins nested keys with periods and array items with zero-based brackets like items[0].sku or matrix[0][1].',
        },
        {
          icon: 'check',
          title: 'Native JSON leaf types kept',
          body: 'Preserves numbers, booleans, null, and strings as JSON values while dropping empty {} and [] containers.',
        },
        {
          icon: 'info',
          title: 'Verbatim syntax error reporting',
          body: 'Displays the browser JSON.parse error message whenever trailing commas, single quotes, or empty text fail parsing.',
        },
      ],
      faqsHeading: 'Flatten Nested JSON questions',
      faqs: [
        {
          question: 'Why did empty objects {} or empty arrays [] disappear?',
          answer: 'Only leaf values emit entries in the flattened object. An empty container such as {} or [] has no leaves, so it produces no key, and an object containing only empty containers flattens to {}.',
        },
        {
          question: 'What happens if a key already contains a dot or bracket?',
          answer: 'Keys are concatenated without escaping. If your input has both a literal key "a.b" and a nested object {"a": {"b": 2}}, both map to "a.b" and the later property in depth-first traversal overwrites the earlier value.',
        },
        {
          question: 'How are top-level arrays and scalar values flattened?',
          answer: 'A top-level array starts keys with a bracket index such as "[0].id" or "[0]", while a top-level primitive like 42 or "hi" is stored under the empty string key "".',
        },
      ],
      relatedSlugs: ['json-unflatten', 'yaml-json', 'json-to-csv'],
    },
  },
};

export default editorial;
