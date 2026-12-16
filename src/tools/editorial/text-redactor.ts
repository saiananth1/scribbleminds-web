import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Text Redactor — Mask Emails, Phones & IPs',
      description: 'Mask email addresses, phone numbers, IPv4 addresses, and custom keywords with a replacement mask before sharing logs or messages.',
    },
    marketing: {
      subtitle: 'Paste logs or messages, toggle which patterns to mask, add comma-separated terms, and copy the redacted text.',
      howToHeading: 'Redact sensitive text before sharing',
      howToSteps: [
        'Paste the message or log into Text to redact.',
        'Keep Redact email addresses, Redact phone numbers, and Redact IPv4 addresses checked, or clear a toggle to skip it.',
        'Type a Replacement mask such as [REDACTED], add Extra comma-separated terms to redact, then select Redact Text.',
      ],
      features: [
        {
          icon: 'shield',
          title: 'Three pattern toggles',
          body: 'Email, US-style phone, and IPv4 patterns run independently, and the status line reports how many matches were masked.',
        },
        {
          icon: 'pen',
          title: 'Custom terms stay literal',
          body: 'Comma-separated terms match case-insensitively as plain text because regex characters are escaped before matching.',
        },
        {
          icon: 'eye',
          title: 'Count every replacement',
          body: 'Each pattern and term replacement increments one counter, so the Redacted N match(es) line reflects the full pass.',
        },
      ],
      faqsHeading: 'Text Redactor questions',
      faqs: [
        {
          question: 'Which email formats are caught?',
          answer: 'Case-insensitive addresses of the shape name@example.org are matched. Addresses without a dotted ending, such as a@localhost, are left alone.',
        },
        {
          question: 'Which phone numbers are caught?',
          answer: 'The pattern targets digit groups in the US shape with an optional country code, such as +1 (415) 555-0132. Numbers in other national formats may be missed, so review the output.',
        },
        {
          question: 'Does the IPv4 check reject 999.999.999.999?',
          answer: 'No. Any four dot-separated groups of one to three digits match, without a 0–255 range check. Invalid-looking addresses are still masked, which errs on the safe side.',
        },
        {
          question: 'Do custom terms support wildcards or regex?',
          answer: 'No. Terms are escaped and matched literally and case-insensitively. Separate multiple names or IDs with commas.',
        },
      ],
      relatedSlugs: ['extract-from-text', 'extract-phone-numbers', 'find-replace'],
    },
  },
};

export default editorial;
