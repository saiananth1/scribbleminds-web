import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'XML Validator — Check Tags Are Balanced',
      description:
        'Paste markup into Input text and press XML Validator to confirm every tag closes, naming the mismatched closer or the element left open.',
    },
    marketing: {
      subtitle:
        'Paste XML into Input text and press XML Validator to confirm every tag closes and pinpoint the mismatch when something stays open.',
      howToHeading: 'Check that every XML tag closes',
      howToSteps: [
        'Paste markup into Input text.',
        'Press XML Validator to check that every element closes in the right order.',
        'Read the verdict, fix the named tag, then validate again.',
      ],
      features: [
        {
          icon: 'search',
          title: 'Mismatches name both tags',
          body: 'A wrong closer reports its line plus the tag that is actually open, so you know which of the two to fix.',
        },
        {
          icon: 'info',
          title: 'Unclosed tags report their origin',
          body: 'A tag left open reports the line where it started, which points at the element missing its closer further down.',
        },
        {
          icon: 'check',
          title: 'Clean markup gets a clear pass',
          body: 'Balanced input returns a well-formed verdict with a confirmation line, giving you a verdict to trust before reusing the markup.',
        },
      ],
      faqsHeading: 'XML Validator questions',
      faqs: [
        {
          question: 'How is this different from XML Formatter?',
          answer:
            'The validator only reports whether tags balance. The formatter prints the indented markup too, and still prints best-effort text when tags do not balance.',
        },
        {
          question: 'What does a well-formed verdict actually check?',
          answer:
            'Tag balance only: every opener has a matching closer in the right order. It never checks attribute values or what element names mean.',
        },
        {
          question: 'Why does it report only one problem at a time?',
          answer:
            'The check stops at the first mismatch or unclosed tag. Fix the named element and run again to surface the next issue.',
        },
        {
          question: 'What counts as self-closing?',
          answer:
            'Tags ending in a slash, plus processing instructions and declarations, never need a closer. Everything else must close in reverse order.',
        },
      ],
      relatedSlugs: ['xml-formatter', 'html-formatter', 'json-formatter'],
    },
  },
};

export default editorial;
