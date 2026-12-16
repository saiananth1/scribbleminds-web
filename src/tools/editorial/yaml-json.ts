import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'YAML to JSON & JSON to YAML Converter',
      description: 'Convert YAML configs to 2-space JSON or format JSON objects and arrays into YAML with auto-detection, file import, and Copy output.',
    },
    marketing: {
      subtitle: 'Switch configuration snippets between YAML and 2-space JSON by pasting text or importing a .yaml, .yml, or .json file.',
      howToHeading: 'Convert between YAML and JSON',
      howToSteps: [
        'Paste text into YAML or JSON input, or use Import .yaml / .json (optional) to load a local config file.',
        'Leave Direction on Auto-detect or choose YAML → JSON or JSON → YAML explicitly.',
        'Select Convert YAML / JSON, then copy the formatted output with Copy output.',
      ],
      features: [
        {
          icon: 'convert',
          title: 'Auto-detected conversion direction',
          body: 'Treats input starting with { or [ as JSON → YAML and other text as YAML → JSON, with manual override.',
        },
        {
          icon: 'sliders',
          title: 'Typed YAML scalar parsing',
          body: 'Maps true, false, null, ~, numbers, quoted strings, indented objects, and hyphenated lists into 2-space JSON.',
        },
        {
          icon: 'file-text',
          title: 'Safe quoting for special YAML strings',
          body: 'Double-quotes JSON strings containing colons, hashes, quotes, newlines, or edge spaces when serializing back to YAML.',
        },
      ],
      faqsHeading: 'YAML ↔ JSON Converter questions',
      faqs: [
        {
          question: 'Which YAML features work and which are unsupported?',
          answer: 'The parser handles indented key-value maps, hyphenated lists, # comment lines, single/double quoted strings, booleans, numbers, and null or ~. It does not expand YAML anchors and aliases (&/*), multi-line block scalars (|/>), multi-document --- dividers, or inline flow syntax such as [a, b].',
        },
        {
          question: 'How does Auto-detect choose the conversion direction?',
          answer: 'Auto-detect checks the first non-whitespace character. Text beginning with { or [ converts JSON → YAML using JSON.parse, while anything else converts YAML → JSON. Pick an explicit option under Direction if you want strict JSON error feedback on malformed brackets.',
        },
        {
          question: 'Are YAML comments preserved when converting to JSON?',
          answer: 'No. JSON has no comment syntax, so lines starting with # and blank lines are dropped during YAML → JSON conversion. Property order stays intact, and empty JSON containers serialize as {} or [].',
        },
      ],
      relatedSlugs: ['yaml-formatter', 'json-formatter', 'json-flatten'],
    },
  },
};

export default editorial;
