import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Chmod Calculator — Octal to Symbolic Modes',
      description: 'Convert Unix permission modes between 3-digit octal and symbolic strings, see the Owner, Group, and Other breakdown, and copy the chmod command.',
    },
    marketing: {
      subtitle: 'Turn a three-digit octal mode into its symbolic letters, or paste a symbolic string to read the matching digits and the ready-to-run chmod command.',
      howToHeading: 'Convert a permission mode',
      howToSteps: [
        'Type a three-digit octal mode or a nine-letter symbolic string into Octal (755) or symbolic (rwxr-xr-x).',
        'Select Calculate Chmod to see the matching form and the scope breakdown.',
        'Read the Owner, Group, and Other rows, then copy the chmod command from the summary line.',
      ],
      features: [
        {
          icon: 'convert',
          title: 'Both directions in one box',
          body: 'Enter digits to read letters, or paste letters to read digits. The summary line pairs both forms in one chmod command.',
        },
        {
          icon: 'sliders',
          title: 'Per-scope permission words',
          body: 'Each Owner, Group, and Other row spells out Read, Write, and Execute in plain words, so a bare digit stops being a guess.',
        },
        {
          icon: 'check',
          title: 'Symbolic assignments accepted',
          body: 'Clauses assigning each scope its letters also resolve, reporting the combined octal and symbolic result.',
        },
      ],
      faqsHeading: 'Chmod Calculator questions',
      faqs: [
        {
          question: 'What do the Owner, Group, and Other rows mean?',
          answer: 'They split the nine permission letters into three scopes of three. Owner covers the file owner, Group covers members of the file group, and Other covers everyone else.',
        },
        {
          question: 'What does each octal digit stand for?',
          answer: 'Each digit adds Read worth 4, Write worth 2, and Execute worth 1. A 7 therefore means Read plus Write plus Execute, while a 5 means Read plus Execute and a 4 means Read alone.',
        },
        {
          question: 'Can I paste letters instead of digits?',
          answer: 'Yes. A nine-letter string converts to its three digits, and the summary line shows the matching chmod command. Dashes mark the permissions that stay switched off.',
        },
        {
          question: 'Is 777 a safe default?',
          answer: 'Rarely. It grants Read, Write, and Execute to every scope, so any account on the machine can alter or run the file. Start from a mode like the worked 755 below, then open only the scope that needs it.',
        },
      ],
      relatedSlugs: ['cron-helper', 'number-base-converter', 'base64-codec'],
    },
  },
};

export default editorial;
