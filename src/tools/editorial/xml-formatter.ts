import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'XML Formatter — Pretty-Print & Check Tags',
      description:
        'Paste XML into Input text, press XML Formatter, and copy two-space indented markup or read exactly which tag mismatches and where.',
    },
    marketing: {
      subtitle:
        'Paste XML into Input text and press XML Formatter to indent nested tags and flag mismatched or unclosed elements by line.',
      howToHeading: 'Indent XML and check tag balance',
      howToSteps: [
        'Paste markup into Input text.',
        'Select XML Formatter to indent nested tags and check that every element closes.',
        'Copy the output, or fix the named tag and format again.',
      ],
      features: [
        {
          icon: 'search',
          title: 'Mismatches name the open tag',
          body: 'A wrong closing tag reports its line plus the tag that is actually open, so you know which of the two to fix.',
        },
        {
          icon: 'info',
          title: 'Unclosed tags report their origin',
          body: 'A tag left open reports the line where it started, which points at the element missing its closer further down.',
        },
        {
          icon: 'file-text',
          title: 'Errors still produce output',
          body: 'Tag errors switch the meta line to a best-effort note, but the formatted text still prints so you can read the structure while fixing it.',
        },
      ],
      faqsHeading: 'XML Formatter questions',
      faqs: [
        {
          question: 'How is this different from XML Validator?',
          answer:
            'The validator only reports whether tags balance. The formatter prints the indented markup too, and still prints best-effort text when tags do not balance.',
        },
        {
          question: 'What counts as self-closing?',
          answer:
            'Tags ending in a slash, plus processing instructions and declarations, never open a deeper level. Everything else indents until its matching closer.',
        },
        {
          question: 'Why did a quoted value break my tag apart?',
          answer:
            'Tokenizing is literal, so a greater-than sign inside an attribute ends the tag early. Check values carrying comparison signs before trusting the layout.',
        },
      ],
      relatedSlugs: ['xml-validator', 'html-formatter', 'json-formatter'],
    },
  },
};

export default editorial;
