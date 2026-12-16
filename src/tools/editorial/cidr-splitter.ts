import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Subnet Splitter — Divide a CIDR into Subnets',
      description: 'Split an IPv4 CIDR block into equal smaller subnets and read each network, broadcast, and usable host count in a table.',
    },
    marketing: {
      subtitle: 'Type a CIDR block, set a longer new prefix, and read every resulting subnet with its broadcast and usable hosts.',
      howToHeading: 'Split a CIDR block into subnets',
      howToSteps: [
        'Type a block such as 192.0.2.0/24 into Input text.',
        'Set New Prefix to a longer prefix, such as 26; values below the original prefix snap back to it.',
        'Select Subnet Splitter and read the Subnet, Network, Broadcast, and Hosts columns.',
      ],
      features: [
        {
          icon: 'grid',
          title: 'Equal subnets in one table',
          body: 'Each split lists network, broadcast, and usable hosts per row, so 192.0.2.0/24 into /26 shows four rows of 62 hosts.',
        },
        {
          icon: 'info',
          title: 'Oversized splits are refused',
          body: 'Requests above 64 subnets stop with a message naming the count, so narrowing the new prefix stays a deliberate choice.',
        },
      ],
      faqsHeading: 'Subnet Splitter questions',
      faqs: [
        {
          question: 'Why do usable hosts show two fewer?',
          answer: 'Each subnet reserves its network and broadcast addresses. A /26 holds 64 addresses, so the Hosts column reports 62; /31 and /32 subnets report 0.',
        },
        {
          question: 'What if the new prefix is shorter than the block?',
          answer: 'It snaps back to the original prefix, producing a single row for the block itself rather than an error.',
        },
        {
          question: 'Can I split an IPv6 block here?',
          answer: 'No. This tool parses dotted IPv4 CIDR only; anything else is refused as an invalid CIDR. Use IPv6 Calculator for colon-hex addresses.',
        },
      ],
      relatedSlugs: ['subnet-calculator', 'ip-range-to-cidr', 'ip-converter'],
    },
  },
};

export default editorial;
