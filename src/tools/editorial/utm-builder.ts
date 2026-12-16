import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Build Campaign URLs with UTM Tags',
      description: 'Tag a landing page with utm_source, utm_medium and campaign plus optional term and content, and copy a clean encoded campaign link.',
    },
    marketing: {
      subtitle: 'Paste a page address, fill the source and campaign fields, and copy a tracking-ready link for newsletters and ads.',
      howToHeading: 'Build a tagged campaign link',
      howToSteps: [
        'Paste the destination into URL, keeping the leading https://.',
        'Type the traffic origin into utm_source and utm_medium, then add utm_campaign plus utm_term or utm_content when needed.',
        'Select UTM Link Builder and copy the campaign URL from the output.',
      ],
      features: [
        {
          icon: 'share',
          title: 'Only filled tags are added',
          body: 'Blank utm_term or utm_content fields stay out of the address, so the final link carries exactly the tags you typed.',
        },
        {
          icon: 'sliders',
          title: 'Existing page queries are kept',
          body: 'If the destination already carries a query string, new campaign tags join it with the correct separator instead of replacing it.',
        },
        {
          icon: 'convert',
          title: 'Values encode automatically',
          body: 'Spaces and special marks in tag values encode into valid address characters, so the copied link opens and reports cleanly.',
        },
      ],
      faqsHeading: 'UTM Link Builder questions',
      faqs: [
        {
          question: 'Which three tags matter most for reports?',
          answer: 'Source, medium and campaign drive standard channel reports. Fill those three on every link. Add term for paid keywords and content when comparing creatives.',
        },
        {
          question: 'What happens to tags I leave blank?',
          answer: 'Blank fields are skipped and never appear in the final address. The output keeps only the tags with values plus anything already on the page.',
        },
        {
          question: 'Can I paste a page address that already has a query?',
          answer: 'Yes. Existing parameters stay in place and new campaign tags join them. A tag you retype replaces its earlier value on that page.',
        },
        {
          question: 'Does the address need the https part?',
          answer: 'Yes. Paste the complete page address exactly as visitors open it. A bare fragment or relative path cannot build into a campaign link.',
        },
      ],
      relatedSlugs: ['utm-cleaner', 'query-string-parser', 'query-string-builder'],
    },
  },
};

export default editorial;
