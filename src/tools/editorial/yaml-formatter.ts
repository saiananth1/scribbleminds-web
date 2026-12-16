import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'YAML Formatter — Tidy Indents or to JSON',
      description:
        'Paste YAML into Input text, tidy indentation and spacing with Format mode, or convert mappings and lists to JSON with To JSON mode.',
      heading: 'YAML Formatter',
    },
    marketing: {
      subtitle:
        'Paste YAML into Input text, choose Format to tidy spacing and indentation, or pick To JSON to convert mappings and lists.',
      howToHeading: 'Format YAML or convert it to JSON',
      howToSteps: [
        'Paste YAML into Input text.',
        'Choose Format to tidy spacing or To JSON to convert mappings and lists under Mode.',
        'Select YAML, then copy the result and re-check any warning lines.',
      ],
      features: [
        {
          icon: 'pen',
          title: 'Tabs replaced with a warning',
          body: 'Tab characters become two spaces and the result warns about it, since tabs are not allowed for YAML indentation.',
        },
        {
          icon: 'convert',
          title: 'To JSON converts the common subset',
          body: 'Mappings, dash lists, nesting by indent, and plain scalars convert, while comments are skipped. Check elaborate YAML by hand.',
        },
        {
          icon: 'search',
          title: 'Structure warnings name the cause',
          body: 'Lines without a key separator and indents jumping more than two spaces surface in the meta line for review.',
        },
      ],
      faqsHeading: 'YAML Formatter questions',
      faqs: [
        {
          question: 'What does Format mode actually change?',
          answer:
            'It converts line endings, strips trailing spaces, normalizes key spacing to one space after the colon, and collapses runs of blank lines.',
        },
        {
          question: 'What values survive To JSON conversion?',
          answer:
            'True, false, null and tilde, integers, decimals, and quoted strings convert with their types. Anything else becomes a plain string.',
        },
        {
          question: 'When should I use the YAML to JSON tool instead?',
          answer:
            'For a fuller document conversion, convert in the dedicated YAML to JSON tool and bring the JSON back here only for checks.',
        },
      ],
      relatedSlugs: ['yaml-json', 'json-formatter', 'xml-formatter'],
    },
  },
};

export default editorial;
