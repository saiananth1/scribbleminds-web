import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Case Converter — Title, Camel, Snake & Kebab',
      description: 'Convert text across UPPERCASE, lowercase, Title Case, camelCase, PascalCase, snake_case, kebab-case, and CONSTANT_CASE on your device.',
    },
    marketing: {
      subtitle: 'Switch headings, labels, or variable names between prose cases and code naming styles without retyping separators by hand.',
      howToHeading: 'Convert text or code identifiers',
      howToSteps: [
        'Paste your text or identifier names into Input text.',
        'Select Convert Case, then choose a format under Target case or keep Show all formats.',
        'Check capitalization on acronyms and names, then select Copy output.',
      ],
      features: [
        {
          icon: 'layers',
          title: 'Show all formats side by side',
          body: 'The default Target case prints all eight case conversions in one preview so you can compare formats before selecting one.',
        },
        {
          icon: 'convert',
          title: 'Code identifier splitting',
          body: 'camelCase, PascalCase, snake_case, kebab-case, and CONSTANT_CASE split words on whitespace, underscores, hyphens, dots, slashes, and camel-case bounds.',
        },
        {
          icon: 'info',
          title: 'Multi-line prose stays intact',
          body: 'UPPERCASE, lowercase, and Title Case keep your original spaces, punctuation, underscores, hyphens, and line breaks unchanged.',
        },
      ],
      faqsHeading: 'Case Converter questions',
      faqs: [
        {
          question: 'Why did Title Case turn “NASA API” into “Nasa Api”?',
          answer: 'Title Case capitalizes the first character of each ASCII word segment and lowercases the rest of that chunk. Acronyms, brand names like iPhone, and small words such as “the” follow the same rule, so proofread headings before publishing.',
        },
        {
          question: 'Why did “XMLParser” become “Xmlparser” instead of “XmlParser”?',
          answer: 'Word splitting only breaks between a lowercase letter or digit and an uppercase letter, plus spaces, underscores, hyphens, dots, and slashes. Consecutive uppercase letters stay in one word, so “XMLParser” is treated as a single token.',
        },
        {
          question: 'Why do hyphens, dots, and slashes not restart Title Case capitals?',
          answer: 'Title Case matches whitespace-delimited chunks starting with an ASCII letter, digit, or underscore. Separators inside a chunk such as “file.name/path/to” stay lowercase after the first letter, giving “File.name/path/to”.',
        },
        {
          question: 'What happens to commas, apostrophes, and accented letters?',
          answer: 'Punctuation outside spaces, underscores, hyphens, dots, and slashes stays inside its word, so “hello, WORLD!” becomes “hello,_world!” in snake_case. Title Case needs an ASCII word character to trigger, so “éclair” becomes “éClair”.',
        },
      ],
      relatedSlugs: ['slug-generator', 'sentence-case', 'dot-case'],
    },
  },
};

export default editorial;
