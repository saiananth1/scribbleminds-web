import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Inspect SVG Markup — ViewBox & Safety Report',
      description:
        'Paste SVG markup to read its frame, size attributes, element IDs, fills, title presence, and a link safety flag in one report.',
    },
    marketing: {
      subtitle:
        'Paste raw SVG markup and get a plain table of its frame, sizes, identifiers, fills, title, and link safety.',
      howToHeading: 'Inspect SVG markup before reuse',
      howToSteps: [
        'Paste the SVG markup to inspect into Input text.',
        'Select SVG Inspector to build the property report.',
        'Read the frame, fills, title, and link rows, then adjust the markup in your editor and inspect again.',
      ],
      features: [
        {
          icon: 'search',
          title: 'Every key property in one table',
          body: 'The viewBox, size attributes, namespace, identifiers, and distinct fills appear as labeled rows for quick review.',
        },
        {
          icon: 'eye',
          title: 'Missing pieces surface fast',
          body: 'A missing frame or title shows as a plain reading, flagging icons that may scale oddly or lack an accessible name.',
        },
        {
          icon: 'shield',
          title: 'Outward links get flagged',
          body: 'Markup pointing at remote addresses earns a review flag, so pasted artwork from unfamiliar sources gets a second look.',
        },
      ],
      faqsHeading: 'SVG Inspector questions',
      faqs: [
        {
          question: 'What does it mean when fills fall back to the surrounding color?',
          answer:
            'The markup sets no fill attributes of its own, so shapes inherit color from their surroundings. Icons like that can vanish on matching backgrounds until explicit fills are added.',
        },
        {
          question: 'Why is my file flagged for review?',
          answer:
            'A link inside the markup points at a remote address, which deserves a check before reuse. Local references never trigger the flag, so only outward-pointing artwork is held back.',
        },
        {
          question: 'What does a blank frame entry tell me?',
          answer:
            'The opening tag carries no viewBox, which the report shows as a dash. Icons without one may scale unevenly, so add the frame in your editor before reusing the artwork.',
        },
        {
          question: 'How are identifiers listed?',
          answer:
            'Every id attribute appears in one row, or as a note that none exist. Shared names across files can clash when artwork is combined, so rename repeats before merging icons.',
        },
      ],
      relatedSlugs: ['svg-tools', 'color', 'contrast-checker'],
    },
  },
};

export default editorial;
