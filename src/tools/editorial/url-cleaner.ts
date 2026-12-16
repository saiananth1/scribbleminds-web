import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Remove Tracking Parameters from Links',
      description: 'Paste a messy shared link and get a shorter address with tracking stripped. Keeps the page and useful parameters while removing ad identifiers.',
    },
    marketing: {
      subtitle: 'Paste a link copied from an ad or newsletter and get a short address that still opens the same page.',
      howToHeading: 'Clean a shared link',
      howToSteps: [
        'Paste the full link, starting with https://, into Input text.',
        'Select URL Cleaner and read the summary naming each removed tracker.',
        'Copy the cleaned address and use it wherever the long link would go.',
      ],
      features: [
        {
          icon: 'eye',
          title: 'Tracker list stays visible',
          body: 'The summary names each removed parameter, so you can confirm only ad identifiers left the address.',
        },
        {
          icon: 'shield',
          title: 'Useful parameters stay put',
          body: 'Page numbers and search terms survive the pass. Only recognized tracking keys are deleted from the address.',
        },
        {
          icon: 'check',
          title: 'Incomplete addresses get flagged',
          body: 'Paste the complete address with its scheme. Bare domains and relative paths stop with a prompt to add it.',
        },
      ],
      faqsHeading: 'URL Cleaner questions',
      faqs: [
        {
          question: 'Which parameters does it remove?',
          answer: 'Any key starting with utm_ plus known ad identifiers such as fbclid, gclid, msclkid, dclid, mc_cid, mc_eid, igshid, and ref_src. Matching ignores capitalisation, so an uppercase variant is removed too.',
        },
        {
          question: 'What happens to my other parameters?',
          answer: 'They stay exactly as they were. A page number or search term passes through untouched, and a link with no trackers returns unchanged with a note saying so.',
        },
        {
          question: 'Why was my link refused?',
          answer: 'The cleaner needs a complete address beginning with a scheme such as https://. Add the missing scheme to a bare domain and run it again.',
        },
        {
          question: 'Does it change the page the link opens?',
          answer: 'No. The path stays the same, so the cleaned link opens the same page. Only the query tail gets lighter.',
        },
      ],
      relatedSlugs: ['utm-cleaner', 'query-string-parser', 'utm-builder'],
    },
  },
};

export default editorial;
