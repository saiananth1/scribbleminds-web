import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'IPv6 Calculator — Compress, Expand & Subnet',
      description: 'Expand and compress IPv6 addresses, check prefix length, network address, host bits, and total address counts in rows.',
    },
    marketing: {
      subtitle: 'Paste one IPv6 address with an optional prefix to see its expanded, compressed, network, and host-bit rows.',
      howToHeading: 'Expand and compress an IPv6 address',
      howToSteps: [
        'Paste one address into Input text, adding /prefix when needed, such as 2001:db8::1/64.',
        'Select IPv6 Calculator and read the compressed address and total count in the summary.',
        'Read the Property and Value rows for Expanded, Compressed, Network address, and Groups.',
      ],
      features: [
        {
          icon: 'convert',
          title: 'Compression picks the longest run',
          body: 'The longest zero run of two or more groups becomes :: with ties going to the first run, matching standard compressed form.',
        },
        {
          icon: 'grid',
          title: 'Prefix math without a host list',
          body: 'Host bits derive from the prefix and totals print exactly, such as 18446744073709551616 addresses for a /64.',
        },
      ],
      faqsHeading: 'IPv6 Calculator questions',
      faqs: [
        {
          question: 'What happens if I omit the prefix?',
          answer: 'The prefix defaults to /128, meaning a single address with zero host bits. Add /64 or another length to see network and host-bit rows for a range.',
        },
        {
          question: 'Why did a prefix above 128 not fail?',
          answer: 'Prefixes clamp into the 0 to 128 range instead of erroring, so /200 behaves as /128. Check the Prefix length row for the value actually used.',
        },
        {
          question: 'Which inputs are refused?',
          answer: 'An address without :: must have exactly eight groups, groups must stay within hex 0 to ffff, and embedded IPv4 tails or zone IDs are not converted.',
        },
      ],
      relatedSlugs: ['subnet-calculator', 'cidr-splitter', 'ip-range-to-cidr'],
    },
  },
};

export default editorial;
