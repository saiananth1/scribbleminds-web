import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'HTML Formatter — Indent Markup 2 Spaces',
      description:
        'Paste minified or jumbled HTML into Input text, press HTML Formatter, and copy consistently indented markup with each tag on its own line.',
    },
    marketing: {
      subtitle:
        'Paste HTML into Input text and press HTML Formatter to expand every tag and text run onto its own line with two-space indents.',
      howToHeading: 'Expand minified HTML into lines',
      howToSteps: [
        'Paste markup into Input text.',
        'Select HTML Formatter to expand every tag and text run onto its own line.',
        'Copy the result with Copy output and check attributes and scripts before using it.',
      ],
      features: [
        {
          icon: 'file-text',
          title: 'Inline elements get their own lines',
          body: 'Strong, links, and spans split out of their sentences so a paragraph becomes several indented lines instead of one wrapped sentence.',
        },
        {
          icon: 'eye',
          title: 'Void tags never deepen the indent',
          body: 'Tags such as br, img, meta, and link print at the current depth without opening a deeper level for what follows.',
        },
        {
          icon: 'shield',
          title: 'Invalid markup is never refused',
          body: 'Unclosed, extra, or mismatched tags reformat best-effort with no error. Empty input returns empty text under the same meta line.',
        },
      ],
      faqsHeading: 'HTML Formatter questions',
      faqs: [
        {
          question: 'Why did my sentence split into pieces?',
          answer:
            'Every token gets its own line, so text around inline tags becomes separate lines. The words are unchanged, only the line breaks are new.',
        },
        {
          question: 'Why did an attribute value split my tag?',
          answer:
            'The splitter does not parse quotes, so a greater-than sign inside an attribute value ends the tag early. Check attributes with comparison signs or long URLs.',
        },
        {
          question: 'Why did script content break?',
          answer:
            'A less-than sign inside a script starts a new token even when it is JavaScript, not markup. Review scripts after formatting before reusing the output.',
        },
        {
          question: 'Is there an indent width option or download?',
          answer:
            'No. Indentation is always two spaces and the only action is Copy output, with no download link produced.',
        },
      ],
      relatedSlugs: ['html-minifier', 'html-entities', 'xml-formatter'],
    },
  },
};

export default editorial;
