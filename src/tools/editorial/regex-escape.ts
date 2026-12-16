import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Regex Escape — Safe Literal Patterns',
      description: 'Escape every regex metacharacter in pasted text with a backslash so dots, brackets, and symbols match literally.',
    },
    marketing: {
      subtitle: 'Paste literal text to backslash-escape its metacharacters, then drop the result straight into a pattern.',
      howToHeading: 'Escape text for literal matching',
      howToSteps: [
        'Paste the literal text into Input text.',
        'Select Regex Escape to prefix every metacharacter with a backslash.',
        'Copy the escaped output and paste it into your pattern.',
      ],
      features: [
        {
          icon: 'shield',
          title: 'Full metacharacter coverage',
          body: 'Dots, stars, plus signs, brackets, braces, pipes, carets, dollar signs, and backslashes each gain one prefix backslash.',
        },
        {
          icon: 'file-text',
          title: 'Letters and spaces untouched',
          body: 'Ordinary characters pass through unchanged, so escaped output stays readable and only risky symbols change.',
        },
      ],
      faqsHeading: 'Regex Escape questions',
      faqs: [
        {
          question: 'Which characters get a backslash?',
          answer: 'The set . * + ? ^ $ { } ( ) | [ ] and the backslash itself. Everything else, including letters, digits, spaces, and hyphens, passes through unchanged.',
        },
        {
          question: 'What if my text already contains backslashes?',
          answer: 'Each backslash is escaped again, so escaping already-escaped output a second time doubles them. Escape the original text once, then build the pattern around it.',
        },
        {
          question: 'Can I keep wildcards while escaping the rest?',
          answer: 'Escape the literal segments first, then type your own tokens such as a digit class beside them. The tool cannot tell which symbols you meant as wildcards.',
        },
      ],
      relatedSlugs: ['regex-tester', 'regex-match-extractor', 'find-replace'],
    },
  },
};

export default editorial;
