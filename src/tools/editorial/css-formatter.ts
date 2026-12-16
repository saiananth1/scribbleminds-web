import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'CSS Formatter — One Declaration Per Line',
      description:
        'Paste minified CSS into Input text, press CSS Formatter, and copy readable rules with each declaration and closing brace on its own line.',
    },
    marketing: {
      subtitle:
        'Paste CSS into Input text and press CSS Formatter to split minified rules so each declaration and closing brace sits on its own line.',
      howToHeading: 'Split minified CSS into lines',
      howToSteps: [
        'Paste minified or jumbled CSS into Input text.',
        'Select CSS Formatter to put each declaration and closing brace on its own line.',
        'Copy the result and check strings and comments before using it.',
      ],
      features: [
        {
          icon: 'file-text',
          title: 'Declarations never share a line',
          body: 'Each declaration ends its own line and each closing brace takes another, turning a one-line rule into a readable stack.',
        },
        {
          icon: 'eye',
          title: 'Output carries no indentation',
          body: 'Every line is trimmed after splitting, so declarations start at the margin. Nested blocks separate with a blank line instead.',
        },
        {
          icon: 'shield',
          title: 'Invalid CSS is never refused',
          body: 'Missing or extra braces reformat best-effort with no error. Empty input returns empty text under the same meta line.',
        },
      ],
      faqsHeading: 'CSS Formatter questions',
      faqs: [
        {
          question: 'Why is there no indentation in the output?',
          answer:
            'The formatter trims every line after inserting breaks, which removes the indents it added. Use the line breaks, not leading spaces, to read the structure.',
        },
        {
          question: 'Why did text inside a string or comment split?',
          answer:
            'Braces and semicolons match literally, even inside quoted strings and comments. Check content values that contain those characters after formatting.',
        },
        {
          question: 'Why is there a blank line between closing braces?',
          answer:
            'Consecutive closing braces, as in a media query wrapping a rule, keep one blank line between them. It marks where the inner block ends.',
        },
      ],
      relatedSlugs: ['css-minifier', 'css-playground', 'html-formatter'],
    },
  },
};

export default editorial;
