import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'JSON Schema Generator From Pasted JSON',
      description:
        'Paste a JSON document to infer a draft 2020-12 schema with property types and required fields, then download schema.json for reuse.',
    },
    marketing: {
      subtitle:
        'Paste a representative JSON document and press JSON Schema to infer property types, required fields, and the shape of arrays.',
      howToHeading: 'Infer a schema from JSON',
      howToSteps: [
        'Paste a representative JSON document into Input text.',
        'Select JSON Schema to infer types, required fields, and array item shapes.',
        'Copy the output or download schema.json, then mark truly optional fields yourself.',
      ],
      features: [
        {
          icon: 'file-text',
          title: 'Arrays describe the first element',
          body: 'An array schema comes from its first item plus a minItems count, so check arrays whose items vary in shape before relying on it.',
        },
        {
          icon: 'check',
          title: 'Whole numbers become integer type',
          body: 'Values like 7 infer as integer while 9.5 infers as number. If other records carry decimals, widen that property to number yourself.',
        },
        {
          icon: 'download',
          title: 'Download schema.json in one click',
          body: 'The inferred draft 2020-12 schema downloads as schema.json, and Copy output carries the same text for pasting elsewhere.',
        },
      ],
      faqsHeading: 'JSON Schema questions',
      faqs: [
        {
          question: 'What does Enter valid JSON to infer a schema mean?',
          answer:
            'The pasted text failed to parse, so no schema was inferred. Fix the syntax error first — the tool never guesses from broken input.',
        },
        {
          question: 'Are all properties really required?',
          answer:
            'Every key in the pasted object lands in required, at every level. Remove keys that some records legitimately omit before using the schema to validate.',
        },
        {
          question: 'Why is my price an integer instead of a number?',
          answer:
            'The tool infers from the exact value it sees: 7 becomes integer, 9.5 becomes number. Broaden the type when other records hold fractional values.',
        },
      ],
      relatedSlugs: ['json-validator', 'json-formatter', 'json-to-typescript'],
    },
  },
};

export default editorial;
